import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeBnrAudioResponse,
  encodeBnrAudioFrame,
  encodeBnrConfigFrame,
  enhanceNvidiaBnrAudio,
  float32ToPcm16,
  makePcm16Wav,
  parsePcm16MonoWav
} from "./nvidia-bnr-grpc-provider.js";

function makeWav(sampleRate: number, samples: number[], channels = 1): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((sample, index) => data.writeInt16LE(sample, index * 2));
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * 2, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

test("NVIDIA BNR WAV parser accepts 16-bit mono PCM at 16 kHz and 48 kHz", () => {
  for (const sampleRate of [16_000, 48_000]) {
    const parsed = parsePcm16MonoWav(makeWav(sampleRate, [0, 16384, -16384, 32767]));
    assert.equal(parsed.sampleRate, sampleRate);
    assert.equal(parsed.sampleCount, 4);
    assert.deepEqual(
      [0, 1, 2, 3].map(index => parsed.pcm16.readInt16LE(index * 2)),
      [0, 16384, -16384, 32767]
    );
  }
});

test("NVIDIA BNR rejects non-mono, non-PCM16 and unsupported sample rates", () => {
  assert.throws(() => parsePcm16MonoWav(makeWav(48_000, [0, 1, 2, 3], 2)));
  assert.throws(() => parsePcm16MonoWav(makeWav(44_100, [0, 1, 2, 3])));
  const invalidHeader = makeWav(48_000, [0, 1, 2, 3]);
  invalidHeader.writeUInt16LE(3, 20);
  assert.throws(() => parsePcm16MonoWav(invalidHeader));
});

test("NVIDIA BNR config and audio messages use uncompressed gRPC framing", () => {
  const configFrame = encodeBnrConfigFrame(0.75);
  assert.equal(configFrame[0], 0);
  assert.equal(configFrame.readUInt32BE(1), configFrame.length - 5);
  assert.equal(configFrame[5], 0x12);
  assert.equal(configFrame[6], 5);
  assert.equal(configFrame[7], 0x0d);
  assert.equal(configFrame.readFloatLE(8), 0.75);

  const floatAudio = Buffer.alloc(8);
  floatAudio.writeFloatLE(0.25, 0);
  floatAudio.writeFloatLE(-0.25, 4);
  const audioFrame = encodeBnrAudioFrame(floatAudio);
  assert.equal(audioFrame[0], 0);
  assert.equal(audioFrame.readUInt32BE(1), audioFrame.length - 5);
  assert.equal(audioFrame[5], 0x0a);
  assert.equal(audioFrame[6], 8);
  assert.deepEqual(audioFrame.subarray(7), floatAudio);
});

test("NVIDIA BNR response decoder extracts float32 audio and ignores config messages", () => {
  const floatAudio = Buffer.alloc(8);
  floatAudio.writeFloatLE(0.5, 0);
  floatAudio.writeFloatLE(-0.5, 4);
  const response = Buffer.concat([Buffer.from([0x0a, floatAudio.length]), floatAudio]);
  assert.deepEqual(decodeBnrAudioResponse(response), floatAudio);
  assert.equal(decodeBnrAudioResponse(Buffer.from([0x12, 0x00])), null);
});

test("NVIDIA BNR rejects paths outside the app data root before opening a network connection", async () => {
  await assert.rejects(
    () => enhanceNvidiaBnrAudio(
      "background-noise-removal",
      "/tmp/sidon-data",
      "/tmp/other-folder/input.wav",
      "/tmp/sidon-data/output.wav",
      1,
      "nvapi-abcdefghijklmnopqrstuvwxyz0123456789"
    ),
    (error: unknown) => error instanceof Error && error.message.includes("application data directory")
  );
});


test("NVIDIA BNR converts float32 output to a valid PCM16 WAV artifact", () => {
  const floats = Buffer.alloc(16);
  [0, 1, -1, 0.5].forEach((sample, index) => floats.writeFloatLE(sample, index * 4));
  const pcm16 = float32ToPcm16(floats, 4);
  assert.deepEqual(
    [0, 1, 2, 3].map(index => pcm16.readInt16LE(index * 2)),
    [0, 32767, -32768, 16384]
  );
  const wav = makePcm16Wav(16_000, pcm16);
  const parsed = parsePcm16MonoWav(wav);
  assert.equal(parsed.sampleRate, 16_000);
  assert.equal(parsed.sampleCount, 4);
  assert.deepEqual(parsed.pcm16, pcm16);
});

test("NVIDIA BNR rejects incomplete and non-finite float32 output", () => {
  assert.throws(() => float32ToPcm16(Buffer.alloc(4), 2));
  const invalid = Buffer.alloc(4);
  invalid.writeFloatLE(Number.NaN, 0);
  assert.throws(() => float32ToPcm16(invalid, 1));
});
