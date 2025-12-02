# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

WebGPU ASR is a real-time automatic speech recognition (ASR) application that runs entirely in the browser using WebGPU acceleration. It uses the Whisper model from Hugging Face Transformers.js to perform on-device speech-to-text transcription without sending audio to a server.

## Development Commands

```bash
# Start development server with hot reload
npm run dev

# Build for production
npm run build

# Lint code
npm run lint

# Preview production build
npm run preview
```

## Architecture

### Core Components

**Web Worker Architecture**: The application uses a dedicated Web Worker ([src/worker.js](src/worker.js)) to run the Whisper model off the main thread, preventing UI blocking during transcription. Communication between the main thread and worker happens via message passing:
- Main thread → Worker: `load`, `transcribe` messages
- Worker → Main thread: `ready`, `result`, `download`, `log`, `error` messages

**Audio Processing Pipeline**: Real-time audio capture uses the Web Audio API with a three-stage pipeline:
1. `MediaStreamSource` - Captures microphone input
2. `AnalyserNode` - Provides visualization data (used by AudioVisualizer component)
3. `ScriptProcessorNode` - Processes audio in 4096-sample chunks, downsamples to 16kHz (Whisper's required sample rate), and accumulates audio data

**Chunked Audio Buffering**: Audio is stored in chunks (`audioChunksRef`) rather than continuously reallocating large buffers. This improves memory efficiency during long recordings. Transcription occurs every 1000ms during recording.

### Key Technical Details

**Model Loading**: The worker uses a singleton pattern (`AutomaticSpeechRecognitionPipeline`) to ensure only one model instance is loaded at a time. The model is loaded with:
- Device: `webgpu` (requires WebGPU-enabled browser)
- Data type: `fp16` (with automatic fallback to `fp32` if not supported)
- Model: `onnx-community/whisper-small` (hardcoded in [src/App.jsx:26](src/App.jsx#L26))
- Browser caching: Enabled via `env.useBrowserCache = true` for faster subsequent loads

**Performance Optimizations**:
- FP16 precision is attempted first for better performance and lower memory usage
- Model instance is cached and reused across transcriptions (no reloading per request)
- Audio buffer concatenation pre-allocates the exact required size using tracked length
- Proper cleanup of AudioContext and Web Audio nodes to prevent memory leaks

**Audio Downsampling**: [src/utils.js](src/utils.js) contains the `downsampleBuffer` function that resamples audio from the browser's native sample rate to Whisper's required 16kHz using averaging-based downsampling.

**Transcription Parameters**:
- `chunk_length_s: 30` - Process audio in 30-second chunks
- `stride_length_s: 5` - 5-second overlap between chunks for continuity
- `return_timestamps: true` - Includes timing information in results

### File Structure

- [src/App.jsx](src/App.jsx) - Main application component with audio recording logic and state management
- [src/worker.js](src/worker.js) - Web Worker that loads and runs the Whisper model
- [src/components/AudioVisualizer.jsx](src/components/AudioVisualizer.jsx) - Canvas-based waveform visualization
- [src/utils.js](src/utils.js) - Audio processing utilities (downsampling)

## Important Constraints

**WebGPU Requirement**: This application requires a browser with WebGPU support. Without it, the model will fail to load. The worker explicitly sets `device: 'webgpu'`.

**Sample Rate**: All audio must be resampled to 16kHz before being sent to the Whisper model. The current implementation handles this automatically if the browser's AudioContext has a different sample rate.

**Memory Management**: Long recordings accumulate audio chunks in memory. The current implementation does not clear old chunks until recording stops, which could lead to memory issues with very long sessions.

## Known Issues

- Model selection UI exists but is unused (WHISPER_MODEL constant is hardcoded)
- ScriptProcessorNode is deprecated (should migrate to AudioWorklet for production use)
