import { pipeline, env } from '@huggingface/transformers';

// Configure environment
env.allowLocalModels = false;
env.useBrowserCache = true;

// Global transcriber instance
let transcriber = null;

// Listen for messages from main thread
self.addEventListener('message', async (event) => {
    const { type, data } = event.data;

    if (type === 'load') {
        try {
            const modelName = data.model;
            self.postMessage({ type: 'log', data: `Loading model: ${modelName}` });

            // Create transcriber with WebGPU
            transcriber = await pipeline(
                'automatic-speech-recognition',
                modelName,
                {
                    device: 'webgpu',
                    dtype: 'fp16',
                    progress_callback: (progress) => {
                        self.postMessage({ type: 'download', data: progress });
                    }
                }
            );

            self.postMessage({ type: 'log', data: `Model loaded: ${modelName}` });
            self.postMessage({ type: 'ready' });

        } catch (error) {
            console.error('Model loading error:', error);
            self.postMessage({ type: 'error', data: error.message });
        }
    }

    if (type === 'transcribe') {
        try {
            if (!transcriber) {
                throw new Error('Model not loaded');
            }

            const { audio, language } = data;

            console.log(`Transcribing in language: ${language}`);
            self.postMessage({ type: 'log', data: `Transcribing in ${language}` });

            // Transcribe with parameters to prevent hallucination and handle long audio
            const output = await transcriber(audio, {
                language: language,
                task: 'transcribe',
                return_timestamps: false,
                suppress_tokens: [-1],
                chunk_length_s: 30,
                stride_length_s: 5,
            });

            console.log('Transcription complete:', output.text);
            self.postMessage({
                type: 'result',
                data: { text: output.text }
            });

        } catch (error) {
            console.error('Transcription error:', error);
            self.postMessage({ type: 'error', data: error.message });
        }
    }

    if (type === 'transcribe-partial') {
        try {
            if (!transcriber) {
                throw new Error('Model not loaded');
            }

            const { audio, language, task } = data;

            console.log(`Real-time ${task}ing chunk in language: ${language}`);

            // Transcribe chunk for partial result with chunking support
            const output = await transcriber(audio, {
                language: language,
                task: task || 'transcribe',  // 'transcribe' or 'translate'
                return_timestamps: false,
                suppress_tokens: [-1],
                chunk_length_s: 30,
                stride_length_s: 5,
                no_speech_threshold: 0.6,  // Higher threshold to avoid hallucinations
                logprob_threshold: -1.0,   // Filter low-confidence outputs
                condition_on_previous_text: false,  // Don't condition on previous text to avoid repetition
            });

            console.log('Partial transcription:', output.text);
            self.postMessage({
                type: 'partial',
                data: { text: output.text }
            });

        } catch (error) {
            console.error('Partial transcription error:', error);
            // Don't send error for partial transcriptions to avoid disrupting recording
            console.log('Skipping failed partial transcription');
        }
    }
});
