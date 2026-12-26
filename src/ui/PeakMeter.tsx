import React, { useEffect, useRef } from 'react';

interface PeakMeterProps {
  rmsDb: number;
  peakDb: number;
  muted?: boolean;
}

const SEGMENTS = 16;

export const PeakMeter: React.FC<PeakMeterProps> = ({ rmsDb, peakDb, muted = false }) => {
  const heldPeakRef = useRef(-60);
  const holdUntilRef = useRef(0);
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);
  const peakRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const now = performance.now();
    const effRms = muted ? -60 : rmsDb;
    const effPeak = muted ? -60 : peakDb;

    if (effPeak >= heldPeakRef.current) {
      heldPeakRef.current = effPeak;
      holdUntilRef.current = now + 700;
    } else if (now > holdUntilRef.current) {
      heldPeakRef.current = Math.max(effPeak, heldPeakRef.current - 3);
    }

    const normRms = Math.max(0, Math.min(1, (effRms + 60) / 60));
    const normPeak = Math.max(0, Math.min(1, (heldPeakRef.current + 60) / 60));

    for (let i = 0; i < SEGMENTS; i++) {
      const el = barRefs.current[i];
      if (!el) continue;
      const frac = i / (SEGMENTS - 1);
      const lit = frac <= normRms && effRms > -59;
      let color = '#1A2030';
      if (lit) {
        if (i >= 14) color = '#EF4444';
        else if (i >= 11) color = '#F59E0B';
        else color = '#10B981';
      }
      el.style.backgroundColor = color;
    }

    if (peakRef.current) {
      const show = heldPeakRef.current > -58 && !muted;
      peakRef.current.style.opacity = show ? '1' : '0';
      peakRef.current.style.left = `${Math.round(normPeak * 98)}%`;
      peakRef.current.style.backgroundColor =
        heldPeakRef.current >= -3 ? '#EF4444' : heldPeakRef.current >= -12 ? '#F59E0B' : '#E2E8F0';
    }
  }, [rmsDb, peakDb, muted]);

  return (
    <div className="relative flex h-2.5 w-full items-center gap-[2px] rounded bg-[#0A0C12] px-0.5 py-0.5">
      {Array.from({ length: SEGMENTS }).map((_, i) => (
        <div
          key={i}
          ref={(el) => {
            barRefs.current[i] = el;
          }}
          className="h-full flex-1 rounded-[1px] bg-[#1A2030]"
        />
      ))}
      <div
        ref={peakRef}
        className="pointer-events-none absolute top-0 bottom-0 w-[2px] rounded-full opacity-0"
      />
    </div>
  );
};
