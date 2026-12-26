import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioMeterReading,
  CaptureSettings,
  MediaDeviceEntry,
  SourceItem,
  SourceKind,
} from '../scene/models';
import {
  AudioMixerEngine,
  enumerateCaptureDevices,
  openAudioStream,
  openVideoStream,
  pickRecorderMime,
  requestMediaPermissions,
} from './captureEngine';

export interface UseCaptureOptions {
  sources: SourceItem[];
  settings: CaptureSettings;
  onStatus?: (message: string) => void;
}

export interface CaptureHandle {
  videoDevices: MediaDeviceEntry[];
  audioDevices: MediaDeviceEntry[];
  videoStreams: Record<string, MediaStream>;
  meters: Record<string, AudioMeterReading>;
  hasVideoPermission: boolean;
  hasAudioPermission: boolean;
  isRecording: boolean;
  recordingSec: number;
  recordingFormatLabel: string;
  captureError: string | null;
  scanDevices: () => Promise<void>;
  grantPermissions: () => Promise<boolean>;
  startRecording: (canvas: HTMLCanvasElement) => boolean;
  stopRecording: () => void;
  takeSnapshot: (canvas: HTMLCanvasElement) => void;
}

function stopStream(stream: MediaStream | undefined): void {
  stream?.getTracks().forEach((t) => t.stop());
}

export function useCapture({ sources, settings, onStatus }: UseCaptureOptions): CaptureHandle {
  const [videoDevices, setVideoDevices] = useState<MediaDeviceEntry[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceEntry[]>([]);
  const [videoStreams, setVideoStreams] = useState<Record<string, MediaStream>>({});
  const [meters, setMeters] = useState<Record<string, AudioMeterReading>>({});
  const [hasVideoPermission, setHasVideoPermission] = useState(false);
  const [hasAudioPermission, setHasAudioPermission] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordingFormatLabel, setRecordingFormatLabel] = useState('MP4');
  const [captureError, setCaptureError] = useState<string | null>(null);

  const mixerRef = useRef<AudioMixerEngine | null>(null);
  const videoStreamsRef = useRef<Record<string, MediaStream>>({});
  const videoDeviceMapRef = useRef<Record<string, string | null>>({});
  const audioStreamsRef = useRef<Record<string, MediaStream>>({});
  const audioDeviceMapRef = useRef<Record<string, string | null>>({});
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recStartRef = useRef<number>(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;

  if (!mixerRef.current) {
    mixerRef.current = new AudioMixerEngine();
  }

  const scanDevices = useCallback(async () => {
    try {
      const { video, audio } = await enumerateCaptureDevices();
      setVideoDevices(video);
      setAudioDevices(audio);
      if (video.some((d) => !d.label.startsWith('USB Video / Camera '))) {
        setHasVideoPermission(true);
      }
      if (audio.some((d) => !d.label.startsWith('Audio Input '))) {
        setHasAudioPermission(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const grantPermissions = useCallback(async () => {
    const ok = await requestMediaPermissions();
    await scanDevices();
    if (!ok) {
      setCaptureError('Camera / microphone permission was denied.');
    } else {
      setCaptureError(null);
      onStatusRef.current?.('Media permissions granted.');
    }
    return ok;
  }, [scanDevices]);

  // Initial enumeration & USB hotplug listener
  useEffect(() => {
    scanDevices();
    const md = navigator.mediaDevices;
    if (md?.addEventListener) {
      const onChange = () => scanDevices();
      md.addEventListener('devicechange', onChange);
      return () => md.removeEventListener('devicechange', onChange);
    }
    return undefined;
  }, [scanDevices]);

  // Sync active UVC video source streams
  const activeVideoKey = sources
    .filter((s) => s.kind === SourceKind.UVC_VIDEO && s.visible)
    .map((s) => `${s.id}:${s.deviceId ?? ''}`)
    .join('|');

  useEffect(() => {
    let cancelled = false;
    const needed = sources.filter((s) => s.kind === SourceKind.UVC_VIDEO && s.visible);
    const neededIds = new Set(needed.map((s) => s.id));

    // Close removed/hidden streams
    Object.keys(videoStreamsRef.current).forEach((id) => {
      if (!neededIds.has(id)) {
        stopStream(videoStreamsRef.current[id]);
        delete videoStreamsRef.current[id];
        delete videoDeviceMapRef.current[id];
      }
    });

    const sync = async () => {
      for (const src of needed) {
        const prevDev = videoDeviceMapRef.current[src.id];
        if (videoStreamsRef.current[src.id] && prevDev === src.deviceId) continue;

        stopStream(videoStreamsRef.current[src.id]);
        try {
          const stream = await openVideoStream(src.deviceId, settingsRef.current);
          if (cancelled) {
            stopStream(stream);
            return;
          }
          videoStreamsRef.current[src.id] = stream;
          videoDeviceMapRef.current[src.id] = src.deviceId;
          setHasVideoPermission(true);
          setCaptureError(null);
        } catch {
          if (!cancelled) {
            setCaptureError(`Unable to open video source "${src.name}". Check USB connection or permissions.`);
          }
        }
      }
      if (!cancelled) {
        setVideoStreams({ ...videoStreamsRef.current });
      }
    };

    sync();

    return () => {
      cancelled = true;
    };
  }, [activeVideoKey, settings.width, settings.height, settings.fps]);

  // Sync active Audio In streams into mixer engine
  const activeAudioKey = sources
    .filter((s) => s.kind === SourceKind.AUDIO_IN)
    .map((s) => `${s.id}:${s.deviceId ?? ''}`)
    .join('|');

  useEffect(() => {
    let cancelled = false;
    const mixer = mixerRef.current;
    const needed = sources.filter((s) => s.kind === SourceKind.AUDIO_IN);
    const neededIds = new Set(needed.map((s) => s.id));

    Object.keys(audioStreamsRef.current).forEach((id) => {
      if (!neededIds.has(id)) {
        mixer?.detachSource(id);
        stopStream(audioStreamsRef.current[id]);
        delete audioStreamsRef.current[id];
        delete audioDeviceMapRef.current[id];
      }
    });

    const sync = async () => {
      for (const src of needed) {
        const prevDev = audioDeviceMapRef.current[src.id];
        if (audioStreamsRef.current[src.id] && prevDev === src.deviceId) continue;
        mixer?.detachSource(src.id);
        stopStream(audioStreamsRef.current[src.id]);
        try {
          const stream = await openAudioStream(src.deviceId);
          if (cancelled) {
            stopStream(stream);
            return;
          }
          audioStreamsRef.current[src.id] = stream;
          audioDeviceMapRef.current[src.id] = src.deviceId;
          mixer?.attachSource(src.id, stream);
          mixer?.updateSourceParams(src.id, src.volume, src.muted, src.monitorEnabled);
          setHasAudioPermission(true);
        } catch {
          // User may not have granted mic permission yet; keep UI usable
        }
      }
    };

    sync();

    return () => {
      cancelled = true;
    };
  }, [activeAudioKey]);

  // Push live gain / mute / monitor changes to Web Audio nodes
  useEffect(() => {
    const mixer = mixerRef.current;
    if (!mixer) return;
    sources.forEach((s) => {
      if (s.kind === SourceKind.AUDIO_IN || s.kind === SourceKind.UVC_VIDEO) {
        mixer.updateSourceParams(s.id, s.volume, s.muted, s.monitorEnabled);
      }
    });
  }, [sources]);

  // Lightweight 20Hz audio peak meter polling
  useEffect(() => {
    const id = window.setInterval(() => {
      const mixer = mixerRef.current;
      if (!mixer) return;
      const sampled = mixer.sampleMeters();
      if (Object.keys(sampled).length > 0) {
        setMeters(sampled);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, []);

  // Recording duration timer
  useEffect(() => {
    if (!isRecording) {
      setRecordingSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordingSec(Math.floor((Date.now() - recStartRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const startRecording = useCallback(
    (canvas: HTMLCanvasElement): boolean => {
      if (typeof MediaRecorder === 'undefined') {
        onStatusRef.current?.('MediaRecorder is unavailable in this browser.');
        return false;
      }
      try {
        const canvasStream = canvas.captureStream(settingsRef.current.fps);
        const mixedTrack = mixerRef.current?.getMixedAudioTrack();
        const combined = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...(mixedTrack ? [mixedTrack] : []),
        ]);

        const { mimeType, ext } = pickRecorderMime(settingsRef.current.preferredMime === 'mp4');
        setRecordingFormatLabel(ext.toUpperCase());
        const rec = mimeType
          ? new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 4_500_000 })
          : new MediaRecorder(combined);

        chunksRef.current = [];
        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        rec.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: mimeType || `video/${ext}` });
          const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
          const filename = `capture-studio-${stamp}.${ext}`;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1200);
          onStatusRef.current?.(
            `Saved ${filename} (${(blob.size / (1024 * 1024)).toFixed(2)} MB)`
          );
          setIsRecording(false);
        };

        rec.start(1000);
        recorderRef.current = rec;
        recStartRef.current = Date.now();
        setIsRecording(true);
        setRecordingSec(0);
        onStatusRef.current?.(`Recording started (${ext.toUpperCase()})`);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start recording.';
        onStatusRef.current?.(msg);
        return false;
      }
    },
    []
  );

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      setIsRecording(false);
    }
    recorderRef.current = null;
  }, []);

  const takeSnapshot = useCallback((canvas: HTMLCanvasElement) => {
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `snapshot-${stamp}.png`;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onStatusRef.current?.(`Snapshot saved: ${filename}`);
    } catch {
      onStatusRef.current?.('Unable to export snapshot.');
    }
  }, []);

  // Cleanup all streams & audio context on unmount
  useEffect(() => {
    return () => {
      Object.values(videoStreamsRef.current).forEach((s) => stopStream(s));
      Object.values(audioStreamsRef.current).forEach((s) => stopStream(s));
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      mixerRef.current?.dispose();
    };
  }, []);

  return {
    videoDevices,
    audioDevices,
    videoStreams,
    meters,
    hasVideoPermission,
    hasAudioPermission,
    isRecording,
    recordingSec,
    recordingFormatLabel,
    captureError,
    scanDevices,
    grantPermissions,
    startRecording,
    stopRecording,
    takeSnapshot,
  };
}
