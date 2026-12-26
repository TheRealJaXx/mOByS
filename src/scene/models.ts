export enum SourceKind {
  UVC_VIDEO = 'UVC_VIDEO',
  AUDIO_IN = 'AUDIO_IN',
  IMAGE_OVERLAY = 'IMAGE_OVERLAY',
  TEXT_LABEL = 'TEXT_LABEL',
}

export const SourceKindMeta: Record<SourceKind, { label: string; shortLabel: string; color: string }> = {
  [SourceKind.UVC_VIDEO]: { label: 'USB UVC Video', shortLabel: 'UVC', color: '#3B82F6' },
  [SourceKind.AUDIO_IN]: { label: 'Audio In', shortLabel: 'AUD', color: '#F59E0B' },
  [SourceKind.IMAGE_OVERLAY]: { label: 'Image / Overlay PNG', shortLabel: 'PNG', color: '#10B981' },
  [SourceKind.TEXT_LABEL]: { label: 'Text Label', shortLabel: 'TXT', color: '#A78BFA' },
};

export enum ColorRangeMode {
  AUTO = 'AUTO',
  LIMITED = 'LIMITED', // 16–235 studio swing
  FULL = 'FULL', // 0–255 full swing
}

export const ColorRangeModeMeta: Record<ColorRangeMode, { label: string; hint: string; uniformValue: number }> = {
  [ColorRangeMode.AUTO]: { label: 'Auto', hint: 'Pass-through / driver default', uniformValue: 0 },
  [ColorRangeMode.LIMITED]: { label: 'Limited 16–235', hint: 'Expand TV/HDMI limited range to full', uniformValue: 1 },
  [ColorRangeMode.FULL]: { label: 'Full 0–255', hint: 'Compress/clamp full range safely', uniformValue: 2 },
};

export interface SourceColorControls {
  rangeMode: ColorRangeMode;
  brightness: number; // -0.5 to 0.5 (default 0)
  contrast: number; // 0.5 to 2.0 (default 1)
  saturation: number; // 0.0 to 2.0 (default 1)
  gamma: number; // 0.4 to 2.5 (default 1)
}

export const DEFAULT_COLOR_CONTROLS: SourceColorControls = {
  rangeMode: ColorRangeMode.AUTO,
  brightness: 0,
  contrast: 1,
  saturation: 1,
  gamma: 1,
};

export enum FitMode {
  FIT = 'FIT',
  FILL = 'FILL',
  CROP = 'CROP',
}

export interface SourceTransform {
  fitMode: FitMode;
  scale: number; // 0.2 to 3.0 (default 1.0)
  posX: number; // -1.0 to 1.0 normalized offset from center (default 0)
  posY: number; // -1.0 to 1.0 normalized offset from center (default 0)
  cropLeft: number; // 0.0 to 0.45
  cropRight: number; // 0.0 to 0.45
  cropTop: number; // 0.0 to 0.45
  cropBottom: number; // 0.0 to 0.45
}

export const DEFAULT_TRANSFORM: SourceTransform = {
  fitMode: FitMode.FIT,
  scale: 1,
  posX: 0,
  posY: 0,
  cropLeft: 0,
  cropRight: 0,
  cropTop: 0,
  cropBottom: 0,
};

export interface TextSourceProps {
  text: string;
  fontSize: number; // px relative to 1080p height (24 - 140)
  color: string;
  bgColor: string;
  bgOpacity: number; // 0 to 1
  bold: boolean;
}

export const DEFAULT_TEXT_PROPS: TextSourceProps = {
  text: 'LIVE',
  fontSize: 48,
  color: '#FFFFFF',
  bgColor: '#0F111A',
  bgOpacity: 0.78,
  bold: true,
};

export interface SourceItem {
  id: string;
  kind: SourceKind;
  name: string;
  visible: boolean;
  opacity: number; // 0 to 1
  deviceId: string | null; // For UVC_VIDEO or AUDIO_IN
  imageDataUrl: string | null; // For IMAGE_OVERLAY
  textProps: TextSourceProps;
  color: SourceColorControls;
  transform: SourceTransform;
  // Audio mixer fields (used by AUDIO_IN and UVC_VIDEO)
  volume: number; // 0 to 1.5
  muted: boolean;
  monitorEnabled: boolean;
}

export interface Scene {
  id: string;
  name: string;
  sources: SourceItem[]; // ordered bottom-to-top (index 0 = background layer, last = topmost)
}

export interface CaptureSettings {
  width: number;
  height: number;
  fps: number;
  preferredMime: 'mp4' | 'webm';
}

export interface AudioMeterReading {
  rmsDb: number; // -60 to 0
  peakDb: number; // -60 to 0
}

export interface MediaDeviceEntry {
  deviceId: string;
  label: string;
  kind: 'videoinput' | 'audioinput';
  isLikelyCaptureCard: boolean;
}

export interface StudioProjectState {
  scenes: Scene[];
  activeSceneId: string;
  settings: CaptureSettings;
  eulaAccepted: boolean;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function getActiveScene(state: { scenes: Scene[]; activeSceneId: string }): Scene {
  return state.scenes.find((s) => s.id === state.activeSceneId) ?? state.scenes[0];
}
