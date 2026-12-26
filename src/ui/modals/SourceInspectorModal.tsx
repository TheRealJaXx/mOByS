import React from 'react';
import { RotateCcw, Upload, X } from 'lucide-react';
import {
  ColorRangeMode,
  ColorRangeModeMeta,
  DEFAULT_COLOR_CONTROLS,
  DEFAULT_TRANSFORM,
  FitMode,
  MediaDeviceEntry,
  SourceItem,
  SourceKind,
  SourceKindMeta,
} from '../../scene/models';

interface SourceInspectorModalProps {
  source: SourceItem;
  videoDevices: MediaDeviceEntry[];
  audioDevices: MediaDeviceEntry[];
  onChange: (updated: SourceItem) => void;
  onUploadImage: (sourceId: string) => void;
  onClose: () => void;
}

const SliderControl: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, display, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="font-semibold text-[#CBD5E1]">{label}</span>
      <span className="font-mono font-bold text-[#60A5FA]">{display}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="studio-slider"
    />
  </div>
);

export const SourceInspectorModal: React.FC<SourceInspectorModalProps> = ({
  source,
  videoDevices,
  audioDevices,
  onChange,
  onUploadImage,
  onClose,
}) => {
  const meta = SourceKindMeta[source.kind];
  const isVideo = source.kind === SourceKind.UVC_VIDEO;
  const isAudio = source.kind === SourceKind.AUDIO_IN;
  const isImage = source.kind === SourceKind.IMAGE_OVERLAY;
  const isText = source.kind === SourceKind.TEXT_LABEL;

  const updateColor = (patch: Partial<SourceItem['color']>) =>
    onChange({ ...source, color: { ...source.color, ...patch } });

  const updateTransform = (patch: Partial<SourceItem['transform']>) =>
    onChange({ ...source, transform: { ...source.transform, ...patch } });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#334155] bg-[#131724] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <div className="text-sm font-extrabold text-white">{source.name}</div>
            <div className="text-[11px]" style={{ color: meta.color }}>
              {meta.label} Inspector
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Source Name */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Source Label
            </label>
            <input
              value={source.name}
              onChange={(e) => onChange({ ...source, name: e.target.value })}
              className="w-full rounded-xl border border-[#334155] bg-[#0F111A] px-3 py-2 text-xs font-bold text-white outline-none focus:border-[#3B82F6]"
            />
          </div>

          {/* Device Picker for Video / Audio */}
          {(isVideo || isAudio) && (
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                Hardware Input Device
              </label>
              <select
                value={source.deviceId ?? ''}
                onChange={(e) => onChange({ ...source, deviceId: e.target.value || null })}
                className="w-full rounded-xl border border-[#334155] bg-[#0F111A] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
              >
                <option value="">Default System Input</option>
                {(isVideo ? videoDevices : audioDevices).map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label} {d.isLikelyCaptureCard ? '(Capture Card)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Image Upload */}
          {isImage && (
            <div className="space-y-2">
              <button
                onClick={() => onUploadImage(source.id)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-2.5 text-xs font-extrabold text-white hover:bg-[#3B82F6]"
              >
                <Upload className="h-4 w-4" />
                {source.imageDataUrl ? 'Replace PNG / Image' : 'Choose PNG / Image Overlay'}
              </button>
            </div>
          )}

          {/* Text Label Properties */}
          {isText && (
            <div className="space-y-3 rounded-xl border border-[#242A3B] bg-[#161A26] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#A78BFA]">
                Text Label
              </div>
              <textarea
                rows={2}
                value={source.textProps.text}
                onChange={(e) =>
                  onChange({ ...source, textProps: { ...source.textProps, text: e.target.value } })
                }
                className="w-full rounded-lg border border-[#334155] bg-[#0F111A] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
              />
              <SliderControl
                label="Font Size"
                value={source.textProps.fontSize}
                min={20}
                max={140}
                step={2}
                display={`${source.textProps.fontSize}px`}
                onChange={(v) =>
                  onChange({ ...source, textProps: { ...source.textProps, fontSize: v } })
                }
              />
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-between rounded-lg border border-[#334155] bg-[#0F111A] px-2.5 py-1.5 text-[11px]">
                  <span>Text Color</span>
                  <input
                    type="color"
                    value={source.textProps.color}
                    onChange={(e) =>
                      onChange({
                        ...source,
                        textProps: { ...source.textProps, color: e.target.value },
                      })
                    }
                    className="h-5 w-7 cursor-pointer border-0 bg-transparent"
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-[#334155] bg-[#0F111A] px-2.5 py-1.5 text-[11px]">
                  <span>Backdrop</span>
                  <input
                    type="color"
                    value={source.textProps.bgColor}
                    onChange={(e) =>
                      onChange({
                        ...source,
                        textProps: { ...source.textProps, bgColor: e.target.value },
                      })
                    }
                    className="h-5 w-7 cursor-pointer border-0 bg-transparent"
                  />
                </label>
              </div>
              <SliderControl
                label="Backdrop Opacity"
                value={source.textProps.bgOpacity}
                min={0}
                max={1}
                step={0.05}
                display={`${Math.round(source.textProps.bgOpacity * 100)}%`}
                onChange={(v) =>
                  onChange({ ...source, textProps: { ...source.textProps, bgOpacity: v } })
                }
              />
            </div>
          )}

          {/* OpenGL ES Shader Color Controls (UVC Video) */}
          {isVideo && (
            <div className="space-y-3 rounded-xl border border-[#242A3B] bg-[#161A26] p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#3B82F6]">
                    Shader Color Controls
                  </div>
                  <div className="text-[10px] text-[#94A3B8]">
                    Zero-AI OpenGL ES / WebGL fragment shader
                  </div>
                </div>
                <button
                  onClick={() => updateColor({ ...DEFAULT_COLOR_CONTROLS })}
                  className="flex items-center gap-1 rounded-lg border border-[#334155] px-2 py-1 text-[10.5px] font-bold text-[#94A3B8] hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>

              {/* Range Toggle */}
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-[#CBD5E1]">Color Range</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {Object.values(ColorRangeMode).map((mode) => {
                    const m = ColorRangeModeMeta[mode];
                    const selected = source.color.rangeMode === mode;
                    return (
                      <button
                        key={mode}
                        onClick={() => updateColor({ rangeMode: mode })}
                        title={m.hint}
                        className={`rounded-lg border px-2 py-2 text-[10.5px] font-bold transition ${
                          selected
                            ? 'border-[#3B82F6] bg-[#2563EB] text-white'
                            : 'border-[#334155] bg-[#0F111A] text-[#CBD5E1] hover:border-[#475569]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1 text-[10px] text-[#64748B]">
                  {ColorRangeModeMeta[source.color.rangeMode].hint}
                </div>
              </div>

              <SliderControl
                label="Brightness"
                value={source.color.brightness}
                min={-0.5}
                max={0.5}
                step={0.01}
                display={source.color.brightness.toFixed(2)}
                onChange={(v) => updateColor({ brightness: v })}
              />
              <SliderControl
                label="Contrast"
                value={source.color.contrast}
                min={0.5}
                max={2.0}
                step={0.02}
                display={source.color.contrast.toFixed(2)}
                onChange={(v) => updateColor({ contrast: v })}
              />
              <SliderControl
                label="Saturation"
                value={source.color.saturation}
                min={0}
                max={2.0}
                step={0.02}
                display={source.color.saturation.toFixed(2)}
                onChange={(v) => updateColor({ saturation: v })}
              />
              <SliderControl
                label="Gamma"
                value={source.color.gamma}
                min={0.4}
                max={2.5}
                step={0.02}
                display={source.color.gamma.toFixed(2)}
                onChange={(v) => updateColor({ gamma: v })}
              />
            </div>
          )}

          {/* Scene Transforms (for visual sources) */}
          {!isAudio && (
            <div className="space-y-3 rounded-xl border border-[#242A3B] bg-[#161A26] p-3.5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
                  Scene Transform & Crop
                </div>
                <button
                  onClick={() => updateTransform({ ...DEFAULT_TRANSFORM })}
                  className="flex items-center gap-1 rounded-lg border border-[#334155] px-2 py-1 text-[10.5px] font-bold text-[#94A3B8] hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>

              {isVideo && (
                <div className="grid grid-cols-3 gap-1.5">
                  {Object.values(FitMode).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => updateTransform({ fitMode: mode })}
                      className={`rounded-lg border py-1.5 text-[11px] font-bold ${
                        source.transform.fitMode === mode
                          ? 'border-[#10B981] bg-[#065F46] text-white'
                          : 'border-[#334155] bg-[#0F111A] text-[#CBD5E1]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              )}

              <SliderControl
                label="Opacity"
                value={source.opacity}
                min={0}
                max={1}
                step={0.02}
                display={`${Math.round(source.opacity * 100)}%`}
                onChange={(v) => onChange({ ...source, opacity: v })}
              />
              <SliderControl
                label="Scale"
                value={source.transform.scale}
                min={0.2}
                max={3.0}
                step={0.02}
                display={`${source.transform.scale.toFixed(2)}×`}
                onChange={(v) => updateTransform({ scale: v })}
              />
              <div className="grid grid-cols-2 gap-3">
                <SliderControl
                  label="Position X"
                  value={source.transform.posX}
                  min={-1}
                  max={1}
                  step={0.02}
                  display={source.transform.posX.toFixed(2)}
                  onChange={(v) => updateTransform({ posX: v })}
                />
                <SliderControl
                  label="Position Y"
                  value={source.transform.posY}
                  min={-1}
                  max={1}
                  step={0.02}
                  display={source.transform.posY.toFixed(2)}
                  onChange={(v) => updateTransform({ posY: v })}
                />
              </div>

              {(source.transform.fitMode === FitMode.CROP || isVideo || isImage) && (
                <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
                  <SliderControl
                    label="Crop Left"
                    value={source.transform.cropLeft}
                    min={0}
                    max={0.45}
                    step={0.01}
                    display={`${Math.round(source.transform.cropLeft * 100)}%`}
                    onChange={(v) => updateTransform({ cropLeft: v })}
                  />
                  <SliderControl
                    label="Crop Right"
                    value={source.transform.cropRight}
                    min={0}
                    max={0.45}
                    step={0.01}
                    display={`${Math.round(source.transform.cropRight * 100)}%`}
                    onChange={(v) => updateTransform({ cropRight: v })}
                  />
                  <SliderControl
                    label="Crop Top"
                    value={source.transform.cropTop}
                    min={0}
                    max={0.45}
                    step={0.01}
                    display={`${Math.round(source.transform.cropTop * 100)}%`}
                    onChange={(v) => updateTransform({ cropTop: v })}
                  />
                  <SliderControl
                    label="Crop Bottom"
                    value={source.transform.cropBottom}
                    min={0}
                    max={0.45}
                    step={0.01}
                    display={`${Math.round(source.transform.cropBottom * 100)}%`}
                    onChange={(v) => updateTransform({ cropBottom: v })}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
