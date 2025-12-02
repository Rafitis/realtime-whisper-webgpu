
import React, { useEffect, useState, useRef } from 'react';
import './App.css';
import AudioVisualizer from './components/AudioVisualizer';

const MODELS = {
  'onnx-community/whisper-tiny.en': 'Tiny (English)',
  'onnx-community/whisper-tiny': 'Tiny (Multilingual)',
  'onnx-community/whisper-base': 'Base (Multilingual)',
};

const LANGUAGES = {
  english: 'English',
  spanish: 'Spanish',
  french: 'French',
  german: 'German',
  italian: 'Italian',
  portuguese: 'Portuguese',
  dutch: 'Dutch',
  japanese: 'Japanese',
  chinese: 'Chinese',
  russian: 'Russian',
};

const WHISPER_MODEL = 'onnx-community/whisper-tiny';

function App() {
  const [status, setStatus] = useState('loading'); // loading, ready, recording, processing
  const [transcript, setTranscript] = useState('');
  const [partial, setPartial] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('english');
  const [translateToEnglish, setTranslateToEnglish] = useState(false);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [progress, setProgress] = useState(null); // { status: 'initiate' | 'download' | 'done', file: string, progress: number }

  const worker = useRef(null);
  const audioContext = useRef(null);
  const mediaStream = useRef(null);
  const mediaRecorder = useRef(null);
  const audioChunksBuffer = useRef([]);
  const lastPartialText = useRef('');
  const analyser = useRef(null);
  const isRecording = useRef(false); // Track recording state
  const maxChunks = 15; // Max 15 chunks = 30 seconds at 2s per chunk

  useEffect(() => {
    worker.current = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

    worker.current.onmessage = (event) => {
      const { type, data } = event.data;
      if (type === 'ready') {
        setStatus('ready');
        setIsModelLoading(false);
        setProgress(null);
      } else if (type === 'partial') {
        // Real-time partial result during recording
        // Only update if we're still recording (use ref to avoid stale closure)
        if (isRecording.current) {
          const currentText = data.text.trim();
          setPartial(currentText);
          lastPartialText.current = currentText;
        }
      } else if (type === 'download') {
        setProgress(data);
        console.log('Downloading:', data);
      } else if (type === 'error') {
        console.error('Worker error:', data);
        setStatus('error');
        setIsModelLoading(false);
        alert(`Error: ${data}`);
      }
    };

    // Initial load
    loadModel(WHISPER_MODEL);

    return () => {
      // Cleanup on unmount
      if (mediaRecorder.current && mediaRecorder.current.state !== 'inactive') {
        mediaRecorder.current.stop();
      }
      if (mediaStream.current) {
        mediaStream.current.getTracks().forEach(track => track.stop());
      }
      if (audioContext.current && audioContext.current.state !== 'closed') {
        audioContext.current.close();
      }
      worker.current.terminate();
    };
  }, []);

  const loadModel = (model) => {
    setIsModelLoading(true);
    setStatus('loading');
    worker.current.postMessage({ type: 'load', data: { model } });
  };

  const handleLanguageChange = (e) => {
    setSelectedLanguage(e.target.value);
  };

  const handleLoadModelClick = () => {
    loadModel(WHISPER_MODEL);
  };

  const startRecording = async () => {
    try {
      // Get microphone stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStream.current = stream;

      // Create AudioContext for visualization
      audioContext.current = new (window.AudioContext || window.webkitAudioContext)();

      // Reset buffers and state
      audioChunksBuffer.current = [];
      lastPartialText.current = '';
      setPartial('');
      setTranscript('');

      // Create audio analyser for visualization
      analyser.current = audioContext.current.createAnalyser();
      const source = audioContext.current.createMediaStreamSource(stream);
      source.connect(analyser.current);

      // Create MediaRecorder to capture audio
      mediaRecorder.current = new MediaRecorder(stream);

      mediaRecorder.current.ondataavailable = async (event) => {
        if (event.data.size > 0) {
          // Store chunk
          audioChunksBuffer.current.push(event.data);

          // Process accumulated audio for partial transcription
          try {
            // Use sliding window: keep first chunk (headers) + last (maxChunks-1) chunks
            let chunksToTranscribe;
            if (audioChunksBuffer.current.length <= maxChunks) {
              // Not enough chunks yet, use all
              chunksToTranscribe = audioChunksBuffer.current;
            } else {
              // Keep first chunk (WebM headers) + last (maxChunks-1) chunks
              chunksToTranscribe = [
                audioChunksBuffer.current[0],
                ...audioChunksBuffer.current.slice(-(maxChunks - 1))
              ];
            }

            const accumulatedBlob = new Blob(chunksToTranscribe, { type: 'audio/webm' });
            console.log(`Transcribing: ${chunksToTranscribe.length}/${audioChunksBuffer.current.length} chunks (sliding window), ${accumulatedBlob.size} bytes`);

            const arrayBuffer = await accumulatedBlob.arrayBuffer();
            const tempAudioContext = new AudioContext({ sampleRate: 16000 });
            const audioBuffer = await tempAudioContext.decodeAudioData(arrayBuffer);
            const audioData = audioBuffer.getChannelData(0);

            console.log(`Real-time partial: ${audioBuffer.duration.toFixed(2)}s, ${audioData.length} samples`);

            // Send to worker for partial transcription
            worker.current.postMessage({
              type: 'transcribe-partial',
              data: {
                audio: audioData,
                language: selectedLanguage,
                task: translateToEnglish ? 'translate' : 'transcribe'
              }
            });

            await tempAudioContext.close();
          } catch (err) {
            console.error('Error processing audio chunk:', err);
          }
        }
      };

      mediaRecorder.current.onstop = async () => {
        console.log(`Recording stopped. Total audio chunks: ${audioChunksBuffer.current.length}`);

        // Mark as no longer recording
        isRecording.current = false;

        // Move final partial to transcript
        if (lastPartialText.current) {
          setTranscript(lastPartialText.current);
          setPartial('');
          lastPartialText.current = '';
        }

        // Clear analyser
        analyser.current = null;

        setStatus('ready');
      };

      // Start recording with 2-second chunks for real-time processing
      mediaRecorder.current.start(2000);
      isRecording.current = true;
      setStatus('recording');
    } catch (err) {
      console.error('Error accessing microphone:', err);
      alert('Could not access microphone: ' + err.message);
    }
  };

  const stopRecording = () => {
    if (mediaRecorder.current && mediaRecorder.current.state !== 'inactive') {
      mediaRecorder.current.stop();
    }
    if (mediaStream.current) {
      mediaStream.current.getTracks().forEach(track => track.stop());
    }
    // Don't change status yet - let onstop handler do it
    // This allows any pending partial transcriptions to complete
  };

  return (
    <div className="app-container">
      <header>
        <h1>WebGPU ASR</h1>
        <p>Real-time Speech Recognition in your browser</p>
      </header>

      <main>
        <div className="settings-container">
          <div className="setting-group">
            <label>Language</label>
            <select value={selectedLanguage} onChange={handleLanguageChange} disabled={status === 'recording'}>
              {Object.entries(LANGUAGES).map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </div>

          <div className="setting-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={translateToEnglish}
                onChange={(e) => setTranslateToEnglish(e.target.checked)}
                disabled={status === 'recording'}
              />
              <span>Translate to English</span>
            </label>
          </div>

          <button
            className="btn-secondary"
            onClick={handleLoadModelClick}
            disabled={status === 'recording' || isModelLoading}
          >
            {isModelLoading ? 'Loading...' : 'Reload Model'}
          </button>
        </div>

        {progress && (
          <div className="progress-container">
            <div className="progress-text">
              Downloading {progress.file} ... {Math.round(progress.progress || 0)}%
            </div>
            <div className="progress-bar">
              <div
                className="progress-fill"
                style={{ width: `${progress.progress || 0}%` }}
              ></div>
            </div>
          </div>
        )}

        <div className="visualizer-container">
          {analyser.current ? (
            <AudioVisualizer analyser={analyser.current} />
          ) : (
            <div className="visualizer-placeholder">
              {status === 'recording' ? '🎤 Recording...' : '🎧 Ready to record'}
            </div>
          )}
        </div>

        <div className="controls">
          {status === 'loading' && !progress && <div className="loader">Loading Model...</div>}
          {status === 'processing' && <div className="loader">Transcribing...</div>}
          {status === 'ready' && (
            <button className="btn-primary" onClick={startRecording}>
              Start Recording
            </button>
          )}
          {status === 'recording' && (
            <button className="btn-danger" onClick={stopRecording}>
              Stop Recording
            </button>
          )}
        </div>

        <div className="transcript-container">
          <h2>{translateToEnglish ? 'Translation (English)' : `Transcription (${LANGUAGES[selectedLanguage]})`}</h2>
          <div className="transcript-box">
            {transcript}
            <span className="partial">{partial}</span>
          </div>
        </div>
      </main>
    </div>
  );
}


export default App;
