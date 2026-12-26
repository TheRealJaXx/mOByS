import {
  CaptureSettings,
  ColorRangeMode,
  DEFAULT_COLOR_CONTROLS,
  DEFAULT_TEXT_PROPS,
  DEFAULT_TRANSFORM,
  FitMode,
  Scene,
  SourceItem,
  SourceKind,
  StudioProjectState,
  makeId,
} from './models';

const STORAGE_KEY = 'capture_studio_obs_project_v1';

export const DEFAULT_CAPTURE_SETTINGS: CaptureSettings = {
  width: 1280,
  height: 720,
  fps: 60,
  preferredMime: 'mp4',
};

export function createSource(
  kind: SourceKind,
  overrides: Partial<SourceItem> = {}
): SourceItem {
  const baseName: Record<SourceKind, string> = {
    [SourceKind.UVC_VIDEO]: 'USB UVC Video',
    [SourceKind.AUDIO_IN]: 'Audio In',
    [SourceKind.IMAGE_OVERLAY]: 'Overlay PNG',
    [SourceKind.TEXT_LABEL]: 'Text Label',
  };

  return {
    id: makeId(kind.toLowerCase()),
    kind,
    name: overrides.name ?? baseName[kind],
    visible: overrides.visible ?? true,
    opacity: overrides.opacity ?? 1,
    deviceId: overrides.deviceId ?? null,
    imageDataUrl: overrides.imageDataUrl ?? null,
    textProps: overrides.textProps ?? { ...DEFAULT_TEXT_PROPS },
    color: overrides.color ?? { ...DEFAULT_COLOR_CONTROLS },
    transform: overrides.transform ?? { ...DEFAULT_TRANSFORM },
    volume: overrides.volume ?? 0.9,
    muted: overrides.muted ?? false,
    monitorEnabled: overrides.monitorEnabled ?? false,
  };
}

export function createDefaultScenes(): Scene[] {
  return [
    {
      id: 'scene_gameplay',
      name: 'Gameplay',
      sources: [
        createSource(SourceKind.UVC_VIDEO, {
          id: 'src_uvc_main',
          name: 'HDMI Capture (UVC)',
          color: { ...DEFAULT_COLOR_CONTROLS, rangeMode: ColorRangeMode.LIMITED },
          transform: { ...DEFAULT_TRANSFORM, fitMode: FitMode.FIT },
          volume: 0.9,
          muted: false,
          monitorEnabled: false,
        }),
        createSource(SourceKind.AUDIO_IN, {
          id: 'src_audio_mic',
          name: 'Mic / Aux In',
          volume: 0.85,
          muted: false,
        }),
        createSource(SourceKind.TEXT_LABEL, {
          id: 'src_txt_badge',
          name: 'Status Label',
          visible: false,
          textProps: {
            text: 'LIVE CAPTURE',
            fontSize: 38,
            color: '#F8FAFC',
            bgColor: '#0F111A',
            bgOpacity: 0.82,
            bold: true,
          },
          transform: { ...DEFAULT_TRANSFORM, posX: -0.68, posY: -0.78 },
        }),
      ],
    },
    {
      id: 'scene_retro',
      name: 'Retro 4:3',
      sources: [
        createSource(SourceKind.UVC_VIDEO, {
          id: 'src_uvc_retro',
          name: 'Retro Console (UVC)',
          color: {
            rangeMode: ColorRangeMode.LIMITED,
            brightness: 0.02,
            contrast: 1.12,
            saturation: 1.18,
            gamma: 1.0,
          },
          transform: {
            ...DEFAULT_TRANSFORM,
            fitMode: FitMode.CROP,
            cropLeft: 0.12,
            cropRight: 0.12,
            cropTop: 0,
            cropBottom: 0,
          },
          volume: 0.95,
        }),
        createSource(SourceKind.AUDIO_IN, {
          id: 'src_audio_retro_mic',
          name: 'Mic / Aux In',
          volume: 0.8,
        }),
      ],
    },
    {
      id: 'scene_brb',
      name: 'BRB',
      sources: [
        createSource(SourceKind.TEXT_LABEL, {
          id: 'src_txt_brb',
          name: 'Be Right Back',
          visible: true,
          textProps: {
            text: 'BE RIGHT BACK',
            fontSize: 82,
            color: '#F8FAFC',
            bgColor: '#1E293B',
            bgOpacity: 0.85,
            bold: true,
          },
          transform: { ...DEFAULT_TRANSFORM, posX: 0, posY: 0 },
        }),
        createSource(SourceKind.AUDIO_IN, {
          id: 'src_audio_brb',
          name: 'Mic (Muted)',
          volume: 0.8,
          muted: true,
        }),
      ],
    },
  ];
}

export function createDefaultProject(): StudioProjectState {
  const scenes = createDefaultScenes();
  return {
    scenes,
    activeSceneId: scenes[0].id,
    settings: { ...DEFAULT_CAPTURE_SETTINGS },
    eulaAccepted: true,
  };
}

export function loadProject(): StudioProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProject();
    const parsed = JSON.parse(raw) as Partial<StudioProjectState>;
    if (!parsed.scenes || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      return createDefaultProject();
    }
    const activeSceneId = parsed.scenes.some((s) => s.id === parsed.activeSceneId)
      ? (parsed.activeSceneId as string)
      : parsed.scenes[0].id;
    return {
      scenes: parsed.scenes,
      activeSceneId,
      settings: { ...DEFAULT_CAPTURE_SETTINGS, ...(parsed.settings ?? {}) },
      eulaAccepted: parsed.eulaAccepted ?? true,
    };
  } catch {
    return createDefaultProject();
  }
}

export function saveProject(state: StudioProjectState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Handle quota exceeded silently (e.g. very large PNG data URLs)
  }
}

export function resetProject(): StudioProjectState {
  const fresh = createDefaultProject();
  saveProject(fresh);
  return fresh;
}
