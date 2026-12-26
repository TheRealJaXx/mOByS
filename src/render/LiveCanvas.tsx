import React, { useEffect, useRef, useState } from 'react';
import { Minimize, Usb, Video } from 'lucide-react';
import { SourceItem, SourceKind } from '../scene/models';
import { GlCompositor } from './glCompositor';

interface LiveCanvasProps {
  sources: SourceItem[];
  videoStreams: Record<string, MediaStream>;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onCanvasReady: (canvas: HTMLCanvasElement | null) => void;
  onRequestConnect: () => void;
  targetWidth: number;
  targetHeight: number;
  captureError: string | null;
}

const LONG_PRESS_MS = 500;

export const LiveCanvas: React.FC<LiveCanvasProps> = ({
  sources,
  videoStreams,
  isFullscreen,
  onToggleFullscreen,
  onCanvasReady,
  onRequestConnect,
  targetWidth,
  targetHeight,
  captureError,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const compositorRef = useRef<GlCompositor | null>(null);
  const videoElsRef = useRef<Record<string, HTMLVideoElement>>({});
  const sourcesRef = useRef<SourceItem[]>(sources);
  sourcesRef.current = sources;

  const [backendLabel, setBackendLabel] = useState('WebGL ES 2.0');
  const [fps, setFps] = useState(0);
  const [hasLiveVideo, setHasLiveVideo] = useState(false);

  const pressTimerRef = useRef<number | null>(null);
  const [pressHint, setPressHint] = useState(false);

  // Create WebGL compositor once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onCanvasReady(canvas);

    const compositor = new GlCompositor(canvas);
    compositorRef.current = compositor;
    setBackendLabel(compositor.backendName);

    let rafId = 0;
    let frames = 0;
    let lastFpsTs = performance.now();

    const loop = (now: number) => {
      const rendered = compositor.render(sourcesRef.current, videoElsRef.current);
      frames++;
      if (now - lastFpsTs >= 1000) {
        setFps(frames);
        frames = 0;
        lastFpsTs = now;
        setHasLiveVideo(
          sourcesRef.current.some((s) => {
            if (s.kind !== SourceKind.UVC_VIDEO || !s.visible) return false;
            const v = videoElsRef.current[s.id];
            return Boolean(v && v.readyState >= 2 && v.videoWidth > 0);
          }) || rendered > 0
        );
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      compositor.dispose();
      compositorRef.current = null;
      onCanvasReady(null);
    };
  }, [onCanvasReady]);

  // Bind offscreen <video> elements to active MediaStreams
  useEffect(() => {
    const els = videoElsRef.current;
    const activeIds = new Set(Object.keys(videoStreams));

    // Remove stale
    Object.keys(els).forEach((id) => {
      if (!activeIds.has(id)) {
        els[id].srcObject = null;
        delete els[id];
      }
    });

    // Attach / update active streams
    Object.entries(videoStreams).forEach(([id, stream]) => {
      let v = els[id];
      if (!v) {
        v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.autoplay = true;
        els[id] = v;
      }
      if (v.srcObject !== stream) {
        v.srcObject = stream;
        v.play().catch(() => {});
      }
    });
  }, [videoStreams]);

  const startLongPress = () => {
    if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
    setPressHint(true);
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      setPressHint(false);
      onToggleFullscreen();
    }, LONG_PRESS_MS);
  };

  const cancelLongPress = () => {
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    setPressHint(false);
  };

  const hasVisibleUvc = sources.some((s) => s.kind === SourceKind.UVC_VIDEO && s.visible);

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#07090F] select-none"
      onPointerDown={startLongPress}
      onPointerUp={cancelLongPress}
      onPointerLeave={cancelLongPress}
      onPointerCancel={cancelLongPress}
      onDoubleClick={onToggleFullscreen}
      title="Long-press canvas to toggle fullscreen"
    >
      <canvas
        ref={canvasRef}
        width={targetWidth}
        height={targetHeight}
        className="max-h-full max-w-full object-contain bg-[#090B12] shadow-2xl"
        style={{ aspectRatio: `${targetWidth} / ${targetHeight}` }}
      />

      {/* Empty / Standby prompt when no layers are rendering */}
      {!hasLiveVideo && (
        <div
          className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#090B12]/70 p-6 text-center backdrop-blur-[2px]"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#3B82F6]/40 bg-[#161A2B] text-[#60A5FA]">
            {hasVisibleUvc ? <Usb className="h-7 w-7" /> : <Video className="h-7 w-7" />}
          </div>
          <div className="text-sm font-extrabold text-white">
            {captureError || 'No Live USB UVC Signal Detected'}
          </div>
          <p className="max-w-sm text-xs text-[#94A3B8]">
            Connect a USB HDMI capture device or allow camera access to start the low-latency
            preview. Long-press anywhere on this canvas for fullscreen.
          </p>
          <button
            onClick={onRequestConnect}
            className="mt-1 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#3B82F6]"
          >
            Connect Video Input
          </button>
        </div>
      )}

      {/* Subtle top-left shader badge (hidden in fullscreen) */}
      {!isFullscreen && (
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-2 rounded-lg border border-white/10 bg-black/60 px-2 py-1 font-mono text-[10px] font-bold text-[#94A3B8] backdrop-blur-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
          <span>{backendLabel}</span>
          <span className="text-[#CBD5E1]">{fps} fps</span>
          <span className="hidden text-[#64748B] sm:inline">• Hold to fullscreen</span>
        </div>
      )}

      {/* Visual ring while holding for long press */}
      {pressHint && (
        <div className="pointer-events-none absolute inset-0 border-2 border-[#3B82F6]/70 bg-[#3B82F6]/5 transition-all" />
      )}

      {/* Fullscreen Exit Pill */}
      {isFullscreen && (
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onToggleFullscreen}
          className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-full border border-white/20 bg-black/70 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur hover:bg-black"
        >
          <Minimize className="h-3.5 w-3.5" />
          Exit Fullscreen
        </button>
      )}
    </div>
  );
};
