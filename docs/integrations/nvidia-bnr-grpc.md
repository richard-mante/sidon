# NVIDIA Background Noise Removal (BNR) gRPC integration

**Status:** Integrated as a native/runtime specialist capability; voice-capture UI wiring is still pending.

## Endpoint

- Host: `grpc.nvcf.nvidia.com:443`
- Transport: gRPC over TLS / HTTP/2
- Service method: `/nvidia.ai4m.bnr.v1.BNR/EnhanceAudio`
- NVCF function ID: `c95bfe76-c553-4975-bc18-8ef9d6e2666b`
- Authentication metadata: `authorization: Bearer <NVIDIA_API_KEY>`
- Routing metadata: `function-id: c95bfe76-c553-4975-bc18-8ef9d6e2666b`

The wire format follows NVIDIA's official [BNR proto definition](https://github.com/NVIDIA-Maxine/nim-clients/blob/master/bnr/protos/proto/nvidia/ai4m/bnr/v1/bnr.proto).

## Protobuf message mapping

The service is bidirectional streaming. SIDON sends a configuration message first, followed by 10 ms audio frames:

- `EnhanceAudioRequest.stream_input` field 1: `audio_stream_data` bytes containing little-endian float32 samples.
- `EnhanceAudioRequest.stream_input` field 2: `config`.
- `EnhanceAudioConfig.intensity_ratio` field 1: float32.
- `EnhanceAudioResponse.stream_output` field 1: `audio_stream_data` bytes containing little-endian float32 samples.
- `EnhanceAudioResponse.stream_output` field 2: output configuration.

SIDON uses Node's built-in HTTP/2 client and a small protobuf wire encoder/decoder for this narrowly scoped service. No generic gRPC client dependency is introduced.

## Supported audio

- WAV container with PCM16 integer samples.
- Mono channel only.
- 16 kHz or 48 kHz sample rate.
- Up to 35,000,000 input bytes and six minutes.
- Audio is converted to float32, split into 10 ms frames and padded only when the final frame is partial.
- Output float32 samples are checked for finiteness, clamped and converted back to PCM16 WAV.

Unsupported input (stereo, 44.1 kHz, float WAV, compressed WAV, other bit depths) is rejected rather than silently converted.

## Privacy and lifecycle

1. The native Tauri command requires the founder role and explicit cloud consent.
2. The NVIDIA key is read from Linux Secret Service by the native host; it is never supplied by renderer code or placed in the protobuf body.
3. The native host stages the input in a mode-0600 file under SIDON's app data directory.
4. The runtime validates real paths, rejects symlinks/path escapes and performs the gRPC call with a six-minute deadline.
5. Enhanced audio is written as a mode-0600 WAV under `artifacts/nvidia-bnr`; the temporary input is removed after the request.
6. The runtime request context releases the RuntimeManager mutex before waiting for long inference, so other SIDON operations can continue.

The API call is cloud processing. The consent acknowledgement must be shown at the point where the user chooses to enhance audio; it must not be inferred from general NVIDIA provider setup.

## Remaining work

- Wire the native command into the voice-recording/voice-command workflow.
- Add artifact listing, preview and retention controls to the shared media artifact system.
- Verify the live NVIDIA NVCF gRPC call on the founder machine with an approved short audio sample.
