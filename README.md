# WebGPU ASR - Real-time Speech Recognition

A real-time speech recognition web application powered by OpenAI's Whisper model running entirely in your browser using WebGPU acceleration.

## Features

- **Real-time Transcription**: Live speech-to-text conversion with 2-second audio chunks
- **WebGPU Acceleration**: Hardware-accelerated inference using WebGPU (fp16 precision)
- **Multi-language Support**: Transcribe audio in 10+ languages including English, Spanish, French, German, Italian, Portuguese, Dutch, Japanese, Chinese, and Russian
- **Live Translation**: Optional real-time translation to English from any supported language
- **Audio Visualization**: Real-time waveform display during recording
- **Sliding Window Processing**: Maintains a 30-second context window to prevent memory overload
- **Browser-based**: No server required - all processing happens locally in your browser

## Technical Stack

- **React** - UI framework
- **Vite** - Build tool and dev server
- **Transformers.js** - Hugging Face transformers library for JavaScript
- **Whisper Tiny** - OpenAI's compact speech recognition model (ONNX format)
- **WebGPU** - Browser API for GPU-accelerated computing
- **Web Audio API** - Audio capture and processing
- **MediaRecorder API** - Audio recording

## How It Works

1. **Model Loading**: Downloads and caches the Whisper Tiny model (~150MB) from Hugging Face on first use
2. **Audio Capture**: Captures microphone audio using MediaRecorder in 2-second WebM chunks
3. **Real-time Processing**:
   - Maintains a sliding window of the last 15 chunks (30 seconds)
   - Converts audio to 16kHz mono PCM (Whisper's required format)
   - Runs inference on WebGPU for fast processing
4. **Transcription Display**: Shows live partial results that update every 2 seconds

## Requirements

- **WebGPU-enabled Browser**: Chrome 113+, Edge 113+, or other Chromium-based browsers with WebGPU support
- **HTTPS or localhost**: Required for microphone access
- **Modern Hardware**: GPU with WebGPU support for optimal performance

## Installation

```bash
npm install
```

## Development

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in a WebGPU-enabled browser.

## Build

```bash
npm run build
```

## Usage

1. Select your input language from the dropdown
2. (Optional) Enable "Translate to English" for real-time translation
3. Click "Start Recording" and allow microphone access
4. Speak - you'll see live transcription/translation appear
5. Click "Stop Recording" when finished

## Performance Notes

- First load downloads the model (~150MB) - subsequent loads use browser cache
- Processing speed depends on GPU capabilities
- Sliding window keeps only the last 30 seconds of audio to prevent GPU overload
- FP16 precision provides a good balance between speed and accuracy

## Known Limitations

- WebGPU support is currently limited to Chromium-based browsers
- Very long recordings (>30 seconds continuous) use a sliding window, so earlier content is not retained
- Translation quality depends on the Whisper Tiny model's capabilities
- Model hallucinations can occur with silence or poor audio quality (mitigated with `no_speech_threshold`)

## License

MIT
