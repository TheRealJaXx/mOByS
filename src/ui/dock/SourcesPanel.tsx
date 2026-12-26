import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Mic,
  Plus,
  Sliders,
  Trash2,
  Type,
  Usb,
} from 'lucide-react';
import { SourceItem, SourceKind, SourceKindMeta } from '../../scene/models';

interface SourcesPanelProps {
  sources: SourceItem[];
  onAddSource: (kind: SourceKind) => void;
  onToggleVisibility: (sourceId: string) => void;
  onMoveSource: (sourceId: string, direction: 'up' | 'down') => void;
  onInspectSource: (sourceId: string) => void;
  onDeleteSource: (sourceId: string) => void;
}

const SourceKindIcon: React.FC<{ kind: SourceKind; className?: string }> = ({ kind, className }) => {
  switch (kind) {
    case SourceKind.UVC_VIDEO:
      return <Usb className={className} />;
    case SourceKind.AUDIO_IN:
      return <Mic className={className} />;
    case SourceKind.IMAGE_OVERLAY:
      return <ImageIcon className={className} />;
    case SourceKind.TEXT_LABEL:
      return <Type className={className} />;
  }
};

export const SourcesPanel: React.FC<SourcesPanelProps> = ({
  sources,
  onAddSource,
  onToggleVisibility,
  onMoveSource,
  onInspectSource,
  onDeleteSource,
}) => {
  const [showAddMenu, setShowAddMenu] = useState(false);

  // Display top-most layer first (OBS convention) while array index 0 is bottom-most
  const orderedForDisplay = [...sources].map((src, idx) => ({ src, idx })).reverse();

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
          Sources (Top → Bottom)
        </span>
        <button
          onClick={() => setShowAddMenu((v) => !v)}
          className="flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#3B82F6]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>

      {showAddMenu && (
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#3B82F6]/50 bg-[#161A2B] p-2">
          {Object.values(SourceKind).map((kind) => {
            const meta = SourceKindMeta[kind];
            return (
              <button
                key={kind}
                onClick={() => {
                  onAddSource(kind);
                  setShowAddMenu(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-[#2A3248] bg-[#1E2232] px-2.5 py-2 text-left text-[11px] font-bold text-white hover:border-[#60A5FA]"
              >
                <span style={{ color: meta.color }}>
                  <SourceKindIcon kind={kind} className="h-3.5 w-3.5 shrink-0" />
                </span>
                <span className="truncate">{meta.label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {orderedForDisplay.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#334155] p-4 text-center text-xs text-[#94A3B8]">
            No sources in this scene. Click Add to layer UVC Video, Audio, PNG, or Text.
          </div>
        ) : (
          orderedForDisplay.map(({ src, idx }) => {
            const meta = SourceKindMeta[src.kind];
            const isTop = idx === sources.length - 1;
            const isBottom = idx === 0;
            return (
              <div
                key={src.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition ${
                  src.visible
                    ? 'border-[#242A3B] bg-[#161A26]'
                    : 'border-[#1E2232] bg-[#11141E] opacity-60'
                }`}
              >
                <button
                  onClick={() => onInspectSource(src.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
                  >
                    <SourceKindIcon kind={src.kind} className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">{src.name}</div>
                    <div className="font-mono text-[9.5px] text-[#94A3B8]">
                      {meta.shortLabel}
                      {src.kind === SourceKind.UVC_VIDEO ? ` • ${src.color.rangeMode}` : ''}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-0.5">
                  <button
                    disabled={isTop}
                    onClick={() => onMoveSource(src.id, 'up')}
                    title="Bring forward"
                    className="rounded-md p-1 text-[#94A3B8] hover:bg-white/10 hover:text-white disabled:opacity-25"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    disabled={isBottom}
                    onClick={() => onMoveSource(src.id, 'down')}
                    title="Send backward"
                    className="rounded-md p-1 text-[#94A3B8] hover:bg-white/10 hover:text-white disabled:opacity-25"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => onToggleVisibility(src.id)}
                    title={src.visible ? 'Hide source' : 'Show source'}
                    className={`rounded-md p-1 ${
                      src.visible
                        ? 'text-[#34D399] hover:bg-white/10'
                        : 'text-[#64748B] hover:bg-white/10'
                    }`}
                  >
                    {src.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    onClick={() => onInspectSource(src.id)}
                    title="Color & Transform settings"
                    className="rounded-md p-1 text-[#60A5FA] hover:bg-white/10"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => onDeleteSource(src.id)}
                    title="Remove source"
                    className="rounded-md p-1 text-[#F87171] hover:bg-[#7F1D1D]/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
