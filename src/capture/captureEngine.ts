import { AudioMeterReading, CaptureSettings, MediaDeviceEntry } from '../scene/models';

const CAPTURE_CARD_KEYWORDS = [
  'hdmi',
  'capture',
  'cam link',
  'camlink',
  'genki',
  'ms2109',
  'ms2130',
  'elgato',
  'avermedia',
  'usb video',
  'uvc',
  'video capture',
  'ezcap',
  'magewell',
  'guermok',
  'hagibis',
  'shadowcast',
];

export function isLikelyCaptureCard(label: string): boolean {
  const lower = label.toLowerCase();
  return CAPTURE_CARD_KEYWORDS.some((kw) => lower.includes(kw));
}

export async function enumerateCaptureDevices(): Promise<{
  video: MediaDeviceEntry[];
  audio: MediaDeviceEntry[];
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return { video: [], audio: [] };
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  const video: MediaDeviceEntry[] = [];
  const audio: MediaDeviceEntry[] = [];
  let vCount = 1;
  let aCount = 1;

  for (const d of devices) {
    if (d.kind === 'videoinput') {
      const label = d.label || `USB Video / Camera ${vCount++}`;
      video.push({
        deviceId: d.deviceId,
        label,
        kind: 'videoinput',
        isLikelyCaptureCard: isLikelyCaptureCard(label),
      });
    } else if (d.kind === 'audioinput') {
      const label = d.label || `Audio Input ${aCount++}`;
      audio.push({
        deviceId: d.deviceId,
        label,
        kind: 'audioinput',
        isLikelyCaptureCard: isLikelyCaptureCard(label),
      });
    }
  }
  return { video, audio };
}

export async function requestMediaPermissions(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return false;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    let anyOk = false;
    try {
      const v = await navigator.mediaDevices.getUserMedia({ video: true });
      v.getTracks().forEach((t) => t.stop());
      anyOk = true;
    } catch {
      // denied
    }
    try {
      const a = await navigator.mediaDevices.getUserMedia({ audio: true });
      a.getTracks().forEach((t) => t.stop());
      anyOk = true;
    } catch {
      // denied
    }
    return anyOk;
  }
}

export async function openVideoStream(
  deviceId: string | null,
  settings: CaptureSettings
): Promise<MediaStream> {
  const constraints: MediaTrackConstraints = {
    width: { ideal: settings.width },
    height: { ideal: settings.height },
    frameRate: { ideal: settings.fps },
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
  };
  return navigator.mediaDevices.getUserMedia({
    video: constraints,
    audio: false,
  });
}

export async function openAudioStream(deviceId: string | null): Promise<MediaStream> {
  const constraints: MediaTrackConstraints = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
  };
  return navigator.mediaDevices.getUserMedia({
    video: false,
    audio: constraints,
  });
}

function linearToDb(value: number): number {
  if (value <= 0.0001) return -60;
  return Math.max(-60, Math.min(0, 20 * Math.log10(value)));
}

export function pickRecorderMime(preferMp4: boolean): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'webm' };
  }
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a',
    'video/mp4',
  ];
  const webmCandidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
  ];
  const list = preferMp4 ? [...mp4Candidates, ...webmCandidates] : [...webmCandidates, ...mp4Candidates];
  for (const mime of list) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { mimeType: mime, ext: mime.includes('mp4') ? 'mp4' : 'webm' };
    }
  }
  return { mimeType: '', ext: 'webm' };
}

interface AudioNodeBundle {
  source: MediaStreamAudioSourceNode;
  gainNode: GainNode;
  monitorGain: GainNode;
  analyser: AnalyserNode;
  buffer: Float32Array<ArrayBuffer>;
}

/**
 * Lightweight Web Audio mixer graph: one gain/analyser/monitor chain per audio source,
 * mixed into both a MediaStreamDestination (for local recording) and optional speaker monitor.
 */
export class AudioMixerEngine {
  private ctx: AudioContext | null = null;
  private mixDest: MediaStreamAudioDestinationNode | null = null;
  private bundles = new Map<string, AudioNodeBundle>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.mixDest = this.ctx.createMediaStreamDestination();
    }
    return this.ctx;
  }

  public getMixedAudioTrack(): MediaStreamTrack | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.mixDest) return null;
    return this.mixDest.stream.getAudioTracks()[0] ?? null;
  }

  public attachSource(sourceId: string, stream: MediaStream): void {
    this.detachSource(sourceId);
    const ctx = this.ensureContext();
    if (!ctx || !this.mixDest || stream.getAudioTracks().length === 0) return;

    const src = ctx.createMediaStreamSource(stream);
    const gainNode = ctx.createGain();
    const monitorGain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.35;

    src.connect(gainNode);
    gainNode.connect(analyser);
    gainNode.connect(this.mixDest);
    gainNode.connect(monitorGain);
    monitorGain.connect(ctx.destination);

    monitorGain.gain.value = 0;

    this.bundles.set(sourceId, {
      source: src,
      gainNode,
      monitorGain,
      analyser,
      buffer: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)),
    });
  }

  public detachSource(sourceId: string): void {
    const b = this.bundles.get(sourceId);
    if (!b) return;
    try {
      b.source.disconnect();
      b.gainNode.disconnect();
      b.monitorGain.disconnect();
      b.analyser.disconnect();
    } catch {
      // already disconnected
    }
    this.bundles.delete(sourceId);
  }

  public updateSourceParams(
    sourceId: string,
    volume: number,
    muted: boolean,
    monitorEnabled: boolean
  ): void {
    const b = this.bundles.get(sourceId);
    if (!b || !this.ctx) return;
    if (this.ctx.state === 'suspended' && (monitorEnabled || this.bundles.size > 0)) {
      this.ctx.resume().catch(() => {});
    }
    b.gainNode.gain.value = muted ? 0 : Math.max(0, Math.min(1.5, volume));
    b.monitorGain.gain.value = !muted && monitorEnabled ? 1 : 0;
  }

  public sampleMeters(): Record<string, AudioMeterReading> {
    const out: Record<string, AudioMeterReading> = {};
    this.bundles.forEach((b, id) => {
      b.analyser.getFloatTimeDomainData(b.buffer);
      let sumSq = 0;
      let peak = 0;
      for (let i = 0; i < b.buffer.length; i++) {
        const s = b.buffer[i];
        const a = Math.abs(s);
        if (a > peak) peak = a;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / b.buffer.length);
      out[id] = {
        rmsDb: linearToDb(rms),
        peakDb: linearToDb(peak),
      };
    });
    return out;
  }

  public dispose(): void {
    Array.from(this.bundles.keys()).forEach((id) => this.detachSource(id));
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.mixDest = null;
  }
}
