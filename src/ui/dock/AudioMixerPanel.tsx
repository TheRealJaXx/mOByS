import React from 'react';
import { Headphones, Mic, MicOff, Usb, Volume2, VolumeX } from 'lucide-react';
import { AudioMeterReading, SourceItem, SourceKind } from '../../scene/models';
import { PeakMeter } from '../PeakMeter';

interface AudioMixerPanelProps {
  sources: SourceItem[];
  meters: Record<string, AudioMeterReading>;
  onChangeVolume: (sourceId: string, volume: number) => void;
  onToggleMute: (sourceId: string) => void;
  onToggleMonitor: (sourceId: string) => void;
}

export const AudioMixerPanel: React.FC<AudioMixerPanelProps> = ({
  sources,
  meters,
  onChangeVolume,
  onToggleMute,
  onToggleMonitor,
}) => {
  const audioSources = sources.filter(
    (s) => s.kind === SourceKind.AUDIO_IN || s.kind === SourceKind.UVC_VIDEO
  );

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
          Audio Mixer ({audioSources.length})
        </span>
        <span className="font-mono text-[10px] text-[#64748B]">Peak dBFS</span>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
        {audioSources.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#334155] p-4 text-center text-xs text-[#94A3B8]">
            Add an Audio In or USB UVC Video source to mix audio.
          </div>
        ) : (
          audioSources.map((src) => {
            const meter = meters[src.id] ?? { rmsDb: -60, peakDb: -60 };
            const isMic = src.kind === SourceKind.AUDIO_IN;
            const dbLabel = src.muted ? 'MUTE' : `${Math.round(src.volume * 100)}%`;

            return (
              <div
                key={src.id}
                className={`space-y-2 rounded-xl border p-3 transition ${
                  src.muted
                    ? 'border-[#EF4444]/60 bg-[#1B1218]'
                    : 'border-[#242A3B] bg-[#161A26]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {isMic ? (
                      <Mic className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                    ) : (
                      <Usb className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                    )}
                    <span className="truncate text-xs font-bold text-white">{src.name}</span>
                  </div>
                  <span
                    className={`font-mono text-[10.5px] font-bold ${
                      src.muted ? 'text-[#F87171]' : 'text-[#60A5FA]'
                    }`}
                  >
                    {dbLabel}
                  </span>
                </div>

                {/* Live Peak Meter */}
                <PeakMeter rmsDb={meter.rmsDb} peakDb={meter.peakDb} muted={src.muted} />

                {/* Fader + Mute + Monitor */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onToggleMute(src.id)}
                    title={src.muted ? 'Unmute' : 'Mute'}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                      src.muted
                        ? 'border-[#EF4444] bg-[#7F1D1D] text-white'
                        : 'border-[#334155] bg-[#1E2232] text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    {isMic ? (
                      src.muted ? (
                        <MicOff className="h-3.5 w-3.5" />
                      ) : (
                        <Mic className="h-3.5 w-3.5" />
                      )
                    ) : src.muted ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.01}
                    value={src.volume}
                    onChange={(e) => onChangeVolume(src.id, parseFloat(e.target.value))}
                    className="studio-slider flex-1"
                    aria-label={`${src.name} volume`}
                  />

                  <button
                    onClick={() => onToggleMonitor(src.id)}
                    title="Toggle local headphone monitoring"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                      src.monitorEnabled
                        ? 'border-[#3B82F6] bg-[#1E3A8A] text-white'
                        : 'border-[#334155] bg-[#1E2232] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <Headphones className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
