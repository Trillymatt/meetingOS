// ============================================================
// MeetingOS — Audio Capture Service
// ============================================================
// Captures microphone audio via the Web MediaRecorder API.
// Provides an AnalyserNode for real-time waveform visualization.
// When running outside Electron or when forceMock is true,
// generates silence buffers for development.
// ============================================================

export type AudioCaptureState = 'idle' | 'recording' | 'paused' | 'error';

export type AudioCaptureEventType = 'data' | 'error' | 'stateChange';

export interface AudioDataEvent {
  buffer: ArrayBuffer;
  timestamp: number;
}

export interface AudioStateChangeEvent {
  previous: AudioCaptureState;
  current: AudioCaptureState;
}

type AudioCaptureEventMap = {
  data: AudioDataEvent;
  error: Error;
  stateChange: AudioStateChangeEvent;
};

type Listener<T> = (payload: T) => void;

const PREFERRED_MIME = 'audio/webm;codecs=opus';
const CHUNK_INTERVAL_MS = 250;
const MOCK_BUFFER_SIZE = 16_000 * 2 * (CHUNK_INTERVAL_MS / 1000);
const MOCK_INTERVAL_MS = CHUNK_INTERVAL_MS;

export class AudioCapture {
  private state: AudioCaptureState = 'idle';
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private analyserNode: AnalyserNode | null = null;
  private recordedChunks: ArrayBuffer[] = [];
  private mockTimerId: ReturnType<typeof setInterval> | null = null;
  private mockMode: boolean;
  private rawBuffers: ArrayBuffer[] = [];

  private listeners: {
    [K in AudioCaptureEventType]: Set<Listener<AudioCaptureEventMap[K]>>;
  } = {
    data: new Set(),
    error: new Set(),
    stateChange: new Set(),
  };

  constructor(mockMode = false) {
    this.mockMode = mockMode;
  }

  getState(): AudioCaptureState {
    return this.state;
  }

  /** Get the AnalyserNode for real-time waveform/level visualization. */
  getAnalyser(): AnalyserNode | null {
    return this.analyserNode;
  }

  /**
   * Start capturing audio from the microphone.
   * The sourceId parameter is ignored for mic capture —
   * we always use getUserMedia({ audio: true }).
   */
  async start(_sourceId?: string): Promise<void> {
    if (this.state === 'recording' || this.state === 'paused') {
      throw new Error(`Cannot start: already in "${this.state}" state`);
    }

    if (this.mockMode) {
      this.startMock();
      return;
    }

    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      this.mediaStream = stream;
      this.recordedChunks = [];
      this.rawBuffers = [];

      // Set up Web Audio API for real-time analysis
      this.audioContext = new AudioContext();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyserNode = this.audioContext.createAnalyser();
      this.analyserNode.fftSize = 256;
      this.analyserNode.smoothingTimeConstant = 0.8;
      source.connect(this.analyserNode);

      // Set up MediaRecorder for capturing audio data
      const mimeType = MediaRecorder.isTypeSupported(PREFERRED_MIME)
        ? PREFERRED_MIME
        : '';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});

      recorder.ondataavailable = async (event: BlobEvent) => {
        if (event.data.size > 0) {
          const buffer = await event.data.arrayBuffer();
          this.recordedChunks.push(buffer);
          this.rawBuffers.push(buffer);
          this.emit('data', { buffer, timestamp: performance.now() });
        }
      };

      recorder.onerror = () => {
        const err = new Error('MediaRecorder error');
        this.emit('error', err);
        this.setState('error');
      };

      recorder.onstop = () => {
        this.mediaStream?.getTracks().forEach((t) => t.stop());
        this.mediaStream = null;
      };

      this.mediaRecorder = recorder;
      recorder.start(CHUNK_INTERVAL_MS);
      this.setState('recording');
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      this.emit('error', error);
      this.setState('error');
      throw error;
    }
  }

  async stop(): Promise<void> {
    if (this.state === 'idle') return;

    if (this.mockMode) {
      this.stopMock();
      return;
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    this.mediaRecorder = null;

    if (this.audioContext) {
      await this.audioContext.close();
      this.audioContext = null;
      this.analyserNode = null;
    }

    this.setState('idle');
  }

  pause(): void {
    if (this.state !== 'recording') {
      throw new Error(`Cannot pause: state is "${this.state}"`);
    }
    if (this.mockMode) { this.pauseMock(); return; }
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.pause();
    }
    this.setState('paused');
  }

  resume(): void {
    if (this.state !== 'paused') {
      throw new Error(`Cannot resume: state is "${this.state}"`);
    }
    if (this.mockMode) { this.resumeMock(); return; }
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      this.mediaRecorder.resume();
    }
    this.setState('recording');
  }

  getRawBuffers(): ArrayBuffer[] {
    return [...this.rawBuffers];
  }

  getRawBlob(mimeType = 'audio/webm'): Blob {
    return new Blob(this.rawBuffers, { type: mimeType });
  }

  /**
   * Get current audio level (0-1) from the analyser.
   * Returns 0 in mock mode or when not recording.
   */
  getAudioLevel(): number {
    if (!this.analyserNode) return 0;
    const data = new Uint8Array(this.analyserNode.frequencyBinCount);
    this.analyserNode.getByteFrequencyData(data);
    const sum = data.reduce((a, b) => a + b, 0);
    return sum / (data.length * 255);
  }

  /**
   * Get frequency data array for waveform visualization.
   * Returns array of values 0-255.
   */
  getFrequencyData(): Uint8Array {
    if (!this.analyserNode) return new Uint8Array(0);
    const data = new Uint8Array(this.analyserNode.frequencyBinCount);
    this.analyserNode.getByteFrequencyData(data);
    return data;
  }

  /**
   * Get time-domain waveform data for oscilloscope-style visualization.
   * Returns array of values 0-255 centered around 128.
   */
  getTimeDomainData(): Uint8Array {
    if (!this.analyserNode) return new Uint8Array(0);
    const data = new Uint8Array(this.analyserNode.frequencyBinCount);
    this.analyserNode.getByteTimeDomainData(data);
    return data;
  }

  // ---- EventEmitter pattern ----

  on<K extends AudioCaptureEventType>(
    event: K,
    listener: Listener<AudioCaptureEventMap[K]>,
  ): this {
    (this.listeners[event] as Set<Listener<AudioCaptureEventMap[K]>>).add(listener);
    return this;
  }

  off<K extends AudioCaptureEventType>(
    event: K,
    listener: Listener<AudioCaptureEventMap[K]>,
  ): this {
    (this.listeners[event] as Set<Listener<AudioCaptureEventMap[K]>>).delete(listener);
    return this;
  }

  private emit<K extends AudioCaptureEventType>(
    event: K,
    payload: AudioCaptureEventMap[K],
  ): void {
    for (const listener of this.listeners[event]) {
      try {
        (listener as Listener<AudioCaptureEventMap[K]>)(payload);
      } catch (err) {
        console.error(`[AudioCapture] Listener error on "${event}":`, err);
      }
    }
  }

  private setState(next: AudioCaptureState): void {
    const previous = this.state;
    if (previous === next) return;
    this.state = next;
    this.emit('stateChange', { previous, current: next });
  }

  // ---- Mock mode helpers ----

  private startMock(): void {
    this.recordedChunks = [];
    this.rawBuffers = [];
    this.setState('recording');
    this.mockTimerId = setInterval(() => {
      const buffer = new ArrayBuffer(MOCK_BUFFER_SIZE);
      this.recordedChunks.push(buffer);
      this.rawBuffers.push(buffer);
      this.emit('data', { buffer, timestamp: performance.now() });
    }, MOCK_INTERVAL_MS);
  }

  private stopMock(): void {
    if (this.mockTimerId !== null) {
      clearInterval(this.mockTimerId);
      this.mockTimerId = null;
    }
    this.setState('idle');
  }

  private pauseMock(): void {
    if (this.mockTimerId !== null) {
      clearInterval(this.mockTimerId);
      this.mockTimerId = null;
    }
    this.setState('paused');
  }

  private resumeMock(): void {
    this.setState('recording');
    this.mockTimerId = setInterval(() => {
      const buffer = new ArrayBuffer(MOCK_BUFFER_SIZE);
      this.recordedChunks.push(buffer);
      this.rawBuffers.push(buffer);
      this.emit('data', { buffer, timestamp: performance.now() });
    }, MOCK_INTERVAL_MS);
  }
}

/**
 * Create an AudioCapture instance. Falls back to mock mode when
 * running outside Electron or when `forceMock` is true.
 */
export function createAudioCapture(forceMock = false): AudioCapture {
  const useMock = forceMock;

  if (useMock) {
    console.info('[AudioCapture] Running in mock mode (no real audio).');
  }

  return new AudioCapture(useMock);
}
