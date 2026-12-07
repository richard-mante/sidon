import * as http2 from "node:http2";
import { once } from "node:events";
import { lstat, mkdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { nvidiaFreeEndpoints } from "@sidon/contracts";
import {
  assertNvidiaSpecialistModel,
  NvidiaSpecialistProviderError,
  validateNvidiaApiKey
} from "./nvidia-specialist-provider.js";

const NVIDIA_GRPC_ENDPOINT = "https://grpc.nvcf.nvidia.com:443";
const NVIDIA_BNR_RPC_PATH = "/nvidia.ai4m.bnr.v1.BNR/EnhanceAudio";
// Wire fields mirror NVIDIA-Maxine/nim-clients bnr/protos/proto/nvidia/ai4m/bnr/v1/bnr.proto.
const MAX_INPUT_BYTES = 35_000_000;
const MAX_DURATION_SECONDS = 6 * 60;
const MAX_GRPC_MESSAGE_BYTES = 1024 * 1024;

export interface ParsedPcm16Wav {
  sampleRate: 16_000 | 48_000;
  pcm16: Buffer;
  sampleCount: number;
}

export function parsePcm16MonoWav(buffer: Buffer): ParsedPcm16Wav {
  if (buffer.length < 44 || buffer.length > MAX_INPUT_BYTES || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "Upload a valid PCM WAV file smaller than 35 MiB.");
  }

  let format: { audioFormat: number; channels: number; sampleRate: number; blockAlign: number; bitsPerSample: number } | undefined;
  let audio: Buffer | undefined;
  let offset = 12;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString("ascii", offset, offset + 4);
    const chunkLength = buffer.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkLength;
    if (chunkEnd > buffer.length) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "The WAV file contains a truncated chunk.");
    }

    if (chunkId === "fmt ") {
      if (chunkLength < 16) {
        throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "The WAV format chunk is incomplete.");
      }
      format = {
        audioFormat: buffer.readUInt16LE(chunkStart),
        channels: buffer.readUInt16LE(chunkStart + 2),
        sampleRate: buffer.readUInt32LE(chunkStart + 4),
        blockAlign: buffer.readUInt16LE(chunkStart + 12),
        bitsPerSample: buffer.readUInt16LE(chunkStart + 14)
      };
    } else if (chunkId === "data" && !audio) {
      audio = buffer.subarray(chunkStart, chunkEnd);
    }

    offset = chunkEnd + (chunkLength % 2);
  }

  if (!format || !audio) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "The WAV file must include format and audio-data chunks.");
  }
  if (
    format.audioFormat !== 1 ||
    format.channels !== 1 ||
    format.bitsPerSample !== 16 ||
    format.blockAlign !== 2 ||
    (format.sampleRate !== 16_000 && format.sampleRate !== 48_000) ||
    audio.length % 2 !== 0
  ) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "NVIDIA BNR accepts 16-bit PCM mono WAV audio at 16 kHz or 48 kHz.");
  }

  const sampleCount = audio.length / 2;
  if (sampleCount === 0 || sampleCount > format.sampleRate * MAX_DURATION_SECONDS) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "NVIDIA BNR accepts audio up to six minutes.");
  }

  return {
    sampleRate: format.sampleRate as 16_000 | 48_000,
    pcm16: audio,
    sampleCount
  };
}

export function encodeBnrConfigFrame(intensityRatio: number): Buffer {
  const floatValue = Buffer.allocUnsafe(4);
  floatValue.writeFloatLE(intensityRatio, 0);
  const configMessage = Buffer.concat([Buffer.from([0x0d]), floatValue]);
  return encodeGrpcFrame(encodeBytesField(2, configMessage));
}

export function encodeBnrAudioFrame(float32Audio: Buffer): Buffer {
  if (float32Audio.length % 4 !== 0 || float32Audio.length > MAX_GRPC_MESSAGE_BYTES) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "An NVIDIA BNR audio frame has an invalid size.");
  }
  return encodeGrpcFrame(encodeBytesField(1, float32Audio));
}

function encodeGrpcFrame(message: Buffer): Buffer {
  if (message.length > MAX_GRPC_MESSAGE_BYTES) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "An NVIDIA BNR gRPC message exceeded the allowed size.");
  }
  const header = Buffer.allocUnsafe(5);
  header[0] = 0;
  header.writeUInt32BE(message.length, 1);
  return Buffer.concat([header, message]);
}

function encodeBytesField(fieldNumber: number, value: Buffer): Buffer {
  return Buffer.concat([encodeVarint((fieldNumber << 3) | 2), encodeVarint(value.length), value]);
}

function encodeVarint(value: number): Buffer {
  const bytes: number[] = [];
  let remaining = value;
  while (remaining > 0x7f) {
    bytes.push((remaining & 0x7f) | 0x80);
    remaining = Math.floor(remaining / 128);
  }
  bytes.push(remaining);
  return Buffer.from(bytes);
}

function readVarint(buffer: Buffer, start: number): { value: number; next: number } {
  let value = 0;
  let shift = 0;
  let offset = start;
  while (offset < buffer.length && shift <= 49) {
    const byte = buffer[offset]!;
    value += (byte & 0x7f) * 2 ** shift;
    offset += 1;
    if ((byte & 0x80) === 0) return { value, next: offset };
    shift += 7;
  }
  throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned malformed protobuf data.");
}

export function decodeBnrAudioResponse(message: Buffer): Buffer | null {
  let offset = 0;
  while (offset < message.length) {
    const key = readVarint(message, offset);
    offset = key.next;
    const fieldNumber = Math.floor(key.value / 8);
    const wireType = key.value & 7;

    if (wireType === 2) {
      const length = readVarint(message, offset);
      offset = length.next;
      const end = offset + length.value;
      if (end > message.length) {
        throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned a truncated audio response.");
      }
      const value = message.subarray(offset, end);
      offset = end;
      if (fieldNumber === 1) return Buffer.from(value);
      continue;
    }

    if (wireType === 0) {
      offset = readVarint(message, offset).next;
    } else if (wireType === 1) {
      offset += 8;
    } else if (wireType === 5) {
      offset += 4;
    } else {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an unsupported protobuf field.");
    }
    if (offset > message.length) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned a truncated protobuf message.");
    }
  }
  return null;
}

function* createFloat32AudioFrames(pcm16: Buffer, sampleRate: number): Generator<Buffer> {
  const samplesPerFrame = sampleRate / 100;
  for (let offset = 0; offset < pcm16.length / 2; offset += samplesPerFrame) {
    const sampleCount = Math.min(samplesPerFrame, pcm16.length / 2 - offset);
    const frame = Buffer.alloc(samplesPerFrame * 4);
    for (let index = 0; index < sampleCount; index += 1) {
      frame.writeFloatLE(pcm16.readInt16LE((offset + index) * 2) / 32768, index * 4);
    }
    yield frame;
  }
}

function isPathInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

export function makePcm16Wav(sampleRate: number, pcm16: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + pcm16.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcm16.length, 40);
  return Buffer.concat([header, pcm16]);
}

export function float32ToPcm16(float32Audio: Buffer, expectedSampleCount: number): Buffer {
  if (float32Audio.length % 4 !== 0 || float32Audio.length / 4 < expectedSampleCount) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an incomplete enhanced audio stream.");
  }
  const pcm16 = Buffer.allocUnsafe(expectedSampleCount * 2);
  for (let index = 0; index < expectedSampleCount; index += 1) {
    const sample = float32Audio.readFloatLE(index * 4);
    if (!Number.isFinite(sample)) {
      throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned a non-finite audio sample.");
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    const pcm = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    pcm16.writeInt16LE(pcm, index * 2);
  }
  return pcm16;
}

function bnrGrpcFailure(status: string | undefined): NvidiaSpecialistProviderError {
  if (status === "16" || status === "7") {
    return new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_AUTHENTICATION_FAILED", "NVIDIA rejected the BNR credentials or function access.");
  }
  if (status === "8") {
    return new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_QUOTA_OR_ACCESS", "NVIDIA BNR quota or account access is unavailable.");
  }
  if (status === "4") {
    return new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_TIMEOUT", "NVIDIA BNR exceeded its request deadline.");
  }
  if (status === "14") {
    return new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "NVIDIA BNR is temporarily unavailable.");
  }
  return new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "NVIDIA BNR did not complete the gRPC stream successfully.");
}

async function callNvidiaBnr(
  apiKey: string,
  functionId: string,
  sampleRate: number,
  pcm16: Buffer,
  sampleCount: number,
  intensityRatio: number
): Promise<Buffer> {
  const session = http2.connect(NVIDIA_GRPC_ENDPOINT);
  const audioChunks: Buffer[] = [];
  const maxOutputBytes = (sampleCount + sampleRate / 100) * 4;
  let responseBuffer = Buffer.alloc(0);
  let responseStatus = 0;
  let grpcStatus: string | undefined;
  let totalAudioBytes = 0;
  let settled = false;
  let stream: http2.ClientHttp2Stream | undefined;

  return await new Promise<Buffer>((resolvePromise, rejectPromise) => {
    const fail = (error: NvidiaSpecialistProviderError) => {
      if (settled) return;
      settled = true;
      stream?.close(http2.constants.NGHTTP2_CANCEL);
      session.destroy();
      rejectPromise(error);
    };

    session.on("error", () => fail(new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "SIDON could not establish a secure NVIDIA gRPC connection.")));
    session.setTimeout(360_000, () => fail(new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_TIMEOUT", "NVIDIA BNR exceeded its six-minute request deadline.")));

    try {
      stream = session.request({
        ":method": "POST",
        ":path": NVIDIA_BNR_RPC_PATH,
        "content-type": "application/grpc",
        te: "trailers",
        "grpc-encoding": "identity",
        "grpc-accept-encoding": "identity",
        "grpc-timeout": "360S",
        authorization: `Bearer ${apiKey}`,
        "function-id": functionId
      });
    } catch {
      fail(new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "SIDON could not start the NVIDIA BNR gRPC request."));
      return;
    }

    stream.on("response", headers => {
      if (settled) return;
      responseStatus = Number(headers[":status"] ?? 0);
      const initialGrpcStatus = headers["grpc-status"];
      if (initialGrpcStatus !== undefined) grpcStatus = String(initialGrpcStatus);
      if (responseStatus !== 200) {
        if (responseStatus === 401 || responseStatus === 403) fail(new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_AUTHENTICATION_FAILED", "NVIDIA rejected the BNR credentials or function access."));
        else if (responseStatus === 429) fail(new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_RATE_LIMITED", "NVIDIA rate-limited BNR audio enhancement."));
        else fail(new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", `NVIDIA BNR returned HTTP ${responseStatus}.`));
      }
    });

    stream.on("trailers", trailers => {
      if (settled) return;
      const status = trailers["grpc-status"];
      if (status !== undefined) grpcStatus = String(status);
    });

    stream.on("data", (chunk: Buffer) => {
      if (settled) return;
      try {
        responseBuffer = Buffer.concat([responseBuffer, Buffer.from(chunk)]);
        while (responseBuffer.length >= 5) {
          const compressed = responseBuffer[0]!;
          const length = responseBuffer.readUInt32BE(1);
          if (compressed !== 0 || length > MAX_GRPC_MESSAGE_BYTES) {
            throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an unsupported or oversized gRPC frame.");
          }
          if (responseBuffer.length < length + 5) break;
          const message = responseBuffer.subarray(5, length + 5);
          responseBuffer = responseBuffer.subarray(length + 5);
          const audio = decodeBnrAudioResponse(message);
          if (audio) {
            if (audio.length % 4 !== 0) {
              throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned an invalid float32 audio frame.");
            }
            totalAudioBytes += audio.length;
            if (totalAudioBytes > maxOutputBytes) {
              throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "NVIDIA returned more audio than the requested duration allows.");
            }
            audioChunks.push(audio);
          }
        }
      } catch (error) {
        fail(error instanceof NvidiaSpecialistProviderError
          ? error
          : new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_INVALID_RESPONSE", "SIDON could not decode NVIDIA's gRPC audio response."));
      }
    });

    stream.on("error", () => fail(new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "NVIDIA BNR audio streaming failed.")));
    stream.on("end", () => {
      if (settled) return;
      if (responseStatus !== 200 || grpcStatus !== "0" || responseBuffer.length !== 0) {
        fail(bnrGrpcFailure(grpcStatus));
        return;
      }
      settled = true;
      session.close();
      resolvePromise(Buffer.concat(audioChunks));
    });
    stream.on("close", () => {
      if (!settled) {
        fail(new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "NVIDIA closed the BNR gRPC stream before completing the response."));
      }
    });

    void (async () => {
      const config = encodeBnrConfigFrame(intensityRatio);
      if (!stream!.write(config)) await once(stream!, "drain");
      for (const floatFrame of createFloat32AudioFrames(pcm16, sampleRate)) {
        if (!stream!.write(encodeBnrAudioFrame(floatFrame))) await once(stream!, "drain");
      }
      stream!.end();
    })().catch(() => fail(new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "SIDON could not send the audio stream to NVIDIA BNR.")));
  });
}

export async function enhanceNvidiaBnrAudio(
  modelId: string,
  dataRoot: string,
  inputPath: string,
  outputPath: string,
  intensityRatio: number,
  apiKey: string
): Promise<{
  provider: "nvidia-nim";
  model: string;
  artifactId: string;
  artifactPath: string;
  mimeType: "audio/wav";
  sampleRate: number;
  durationMs: number;
  intensityRatio: number;
  completedAt: string;
}> {
  assertNvidiaSpecialistModel(modelId, "audio");
  validateNvidiaApiKey(apiKey);
  if (!Number.isFinite(intensityRatio) || intensityRatio < 0 || intensityRatio > 1) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "BNR intensity ratio must be between zero and one.");
  }

  const root = resolve(dataRoot);
  const input = resolve(inputPath);
  const output = resolve(outputPath);
  if (!isPathInside(root, input) || !isPathInside(root, output) || input === output) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "BNR input and output paths must remain inside SIDON's application data directory.");
  }

  await mkdir(dirname(output), { recursive: true, mode: 0o700 });
  const [rootReal, inputInfo, inputReal, outputDirReal] = await Promise.all([
    realpath(root),
    lstat(input),
    realpath(input),
    realpath(dirname(output))
  ]);
  if (
    inputInfo.isSymbolicLink() ||
    !inputInfo.isFile() ||
    inputInfo.size < 44 ||
    inputInfo.size > MAX_INPUT_BYTES ||
    !isPathInside(rootReal, inputReal) ||
    !isPathInside(rootReal, outputDirReal)
  ) {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "SIDON rejected an unsafe BNR file path.");
  }
  try {
    await lstat(output);
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "The BNR output artifact already exists.");
  } catch (error) {
    if (error instanceof NvidiaSpecialistProviderError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const inputBuffer = await readFile(input);
  const wav = parsePcm16MonoWav(inputBuffer);
  const model = nvidiaFreeEndpoints.find(entry => entry.id === modelId && entry.integrationStatus === "specialist_api_integrated");
  const functionId = model?.apiFunctionId;
  if (!functionId || model?.apiTransport !== "grpc") {
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED", "The BNR gRPC function is not integrated in SIDON's model catalogue.");
  }

  const enhancedFloat32 = await callNvidiaBnr(apiKey, functionId, wav.sampleRate, wav.pcm16, wav.sampleCount, intensityRatio);
  const outputPcm16 = float32ToPcm16(enhancedFloat32, wav.sampleCount);
  const outputWav = makePcm16Wav(wav.sampleRate, outputPcm16);
  const partialPath = `${output}.partial`;
  try {
    await writeFile(partialPath, outputWav, { flag: "wx", mode: 0o600 });
    await rename(partialPath, output);
  } catch (error) {
    await rm(partialPath, { force: true });
    throw new NvidiaSpecialistProviderError("NVIDIA_SPECIALIST_REQUEST_FAILED", "SIDON could not safely persist the enhanced audio artifact.");
  }

  return {
    provider: "nvidia-nim",
    model: modelId,
    artifactId: basename(output, ".wav"),
    artifactPath: output,
    mimeType: "audio/wav",
    sampleRate: wav.sampleRate,
    durationMs: Math.round((wav.sampleCount / wav.sampleRate) * 1000),
    intensityRatio,
    completedAt: new Date().toISOString()
  };
}
