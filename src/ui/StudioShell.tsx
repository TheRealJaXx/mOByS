import React, { useState } from 'react';
import {
  Camera,
  Circle,
  Layers,
  LayoutPanelLeft,
  ListVideo,
  PanelRightClose,
  Settings,
  Square,
  Volume2,
} from 'lucide-react';
import {
  AudioMeterReading,
  CaptureSettings,
  MediaDeviceEntry,
  Scene,
  SourceItem,
  SourceKind,
} from '../scene/models';
import { LiveCanvas } from '../render/LiveCanvas';
import { ScenesPanel } from './dock/ScenesPanel';
import { SourcesPanel } from './dock/SourcesPanel';
import { AudioMixerPanel } from './dock/AudioMixerPanel';
import { SourceInspectorModal } from './modals/SourceInspectorModal';
import { SettingsModal } from './modals/SettingsModal';

type DockTab = 'scenes' | 'sources' | 'mixer';

interface StudioShellProps {
  scenes: Scene[];
  activeScene: Scene;
  settings: CaptureSettings;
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
  toast: string | null;
  onCanvasReady: (canvas: HTMLCanvasElement | null) => void;
  onSelectScene: (id: string) => void;
  onCreateScene: (name: string) => void;
  onRenameScene: (id: string, name: string) => void;
  onDuplicateScene: (id: string) => void;
  onDeleteScene: (id: string) => void;
  onAddSource: (kind: SourceKind) => void;
  onToggleSourceVisibility: (sourceId: string) => void;
  onMoveSource: (sourceId: string, direction: 'up' | 'down') => void;
  onUpdateSource: (updated: SourceItem) => void;
  onDeleteSource: (sourceId: string) => void;
  onUploadImage: (sourceId: string) => void;
  onToggleRecord: () => void;
  onTakeSnapshot: () => void;
  onChangeSettings: (next: CaptureSettings) => void;
  onScanDevices: () => void;
  onGrantPermissions: () => void;
  onResetProject: () => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StudioShell: React.FC<StudioShellProps> = (props) => {
  const [dockOpen, setDockOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<DockTab>('scenes');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [inspectorSourceId, setInspectorSourceId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const inspectedSource = props.activeScene.sources.find((s) => s.id === inspectorSourceId) ?? null;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0F111A] text-[#F8FAFC]">
      {/* Top Action Bar (hidden during fullscreen preview) */}
      {!isFullscreen && (
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#131620] px-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/25 text-[#60A5FA]">
              <ListVideo className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold tracking-tight text-white">
                Capture Studio
              </div>
              <div className="truncate font-mono text-[9.5px] text-[#94A3B8]">
                {props.activeScene.name} • {props.settings.height}p{props.settings.fps}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Record (local MP4) */}
            <button
              onClick={props.onToggleRecord}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-extrabold text-white transition ${
                props.isRecording
                  ? 'bg-[#EF4444] hover:bg-[#DC2626]'
                  : 'border border-white/15 bg-[#1E2232] hover:border-[#EF4444]'
              }`}
            >
              {props.isRecording ? (
                <Square className="h-3 w-3 fill-white" />
              ) : (
                <Circle className="h-3 w-3 fill-[#EF4444] text-[#EF4444]" />
              )}
              <span>
                {props.isRecording
                  ? `STOP ${formatTimer(props.recordingSec)}`
                  : `REC ${props.recordingFormatLabel}`}
              </span>
            </button>

            {/* Snapshot */}
            <button
              onClick={props.onTakeSnapshot}
              title="Take PNG snapshot"
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#1E2232] px-2.5 py-1.5 text-[11px] font-bold text-[#CBD5E1] transition hover:border-[#60A5FA] hover:text-white"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Snapshot</span>
            </button>

            {/* Collapse/Expand Dock */}
            <button
              onClick={() => setDockOpen((v) => !v)}
              title={dockOpen ? 'Collapse dock' : 'Open dock'}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#1E2232] text-[#CBD5E1] transition hover:border-[#60A5FA] hover:text-white"
            >
              {dockOpen ? (
                <PanelRightClose className="h-4 w-4" />
              ) : (
                <LayoutPanelLeft className="h-4 w-4" />
              )}
            </button>

            {/* Settings */}
            <button
              onClick={() => setShowSettings(true)}
              title="Settings"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#1E2232] text-[#CBD5E1] transition hover:border-[#60A5FA] hover:text-white"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* Main Landscape-first Workspace: Canvas + Collapsible Side/Bottom Dock */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Top / Center: Live OpenGL ES / WebGL Preview Canvas */}
        <main className="relative min-h-[240px] flex-1 bg-black">
          <LiveCanvas
            sources={props.activeScene.sources}
            videoStreams={props.videoStreams}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((v) => !v)}
            onCanvasReady={props.onCanvasReady}
            onRequestConnect={() => setShowSettings(true)}
            targetWidth={props.settings.width}
            targetHeight={props.settings.height}
            captureError={props.captureError}
          />
        </main>

        {/* Collapsible Dock: Side panel on landscape wide screens, bottom dock on narrow screens */}
        {!isFullscreen && dockOpen && (
          <aside className="flex h-[44vh] shrink-0 flex-col border-t border-white/10 bg-[#11141E] lg:h-full lg:w-[320px] lg:border-l lg:border-t-0">
            {/* Three-Tab Switcher */}
            <div className="grid grid-cols-3 border-b border-white/10 bg-[#131620]">
              {(
                [
                  { id: 'scenes', label: 'Scenes', icon: ListVideo },
                  { id: 'sources', label: 'Sources', icon: Layers },
                  { id: 'mixer', label: 'Audio Mixer', icon: Volume2 },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-[11px] font-extrabold transition ${
                      active
                        ? 'border-[#3B82F6] bg-[#1E3A8A]/20 text-white'
                        : 'border-transparent text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Panel Body */}
            <div className="min-h-0 flex-1 overflow-hidden p-3">
              {activeTab === 'scenes' && (
                <ScenesPanel
                  scenes={props.scenes}
                  activeSceneId={props.activeScene.id}
                  onSelectScene={props.onSelectScene}
                  onCreateScene={props.onCreateScene}
                  onRenameScene={props.onRenameScene}
                  onDuplicateScene={props.onDuplicateScene}
                  onDeleteScene={props.onDeleteScene}
                />
              )}

              {activeTab === 'sources' && (
                <SourcesPanel
                  sources={props.activeScene.sources}
                  onAddSource={props.onAddSource}
                  onToggleVisibility={props.onToggleSourceVisibility}
                  onMoveSource={props.onMoveSource}
                  onInspectSource={(id) => setInspectorSourceId(id)}
                  onDeleteSource={props.onDeleteSource}
                />
              )}

              {activeTab === 'mixer' && (
                <AudioMixerPanel
                  sources={props.activeScene.sources}
                  meters={props.meters}
                  onChangeVolume={(id, volume) => {
                    const src = props.activeScene.sources.find((s) => s.id === id);
                    if (src) props.onUpdateSource({ ...src, volume });
                  }}
                  onToggleMute={(id) => {
                    const src = props.activeScene.sources.find((s) => s.id === id);
                    if (src) props.onUpdateSource({ ...src, muted: !src.muted });
                  }}
                  onToggleMonitor={(id) => {
                    const src = props.activeScene.sources.find((s) => s.id === id);
                    if (src) props.onUpdateSource({ ...src, monitorEnabled: !src.monitorEnabled });
                  }}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Modals */}
      {inspectedSource && (
        <SourceInspectorModal
          source={inspectedSource}
          videoDevices={props.videoDevices}
          audioDevices={props.audioDevices}
          onChange={props.onUpdateSource}
          onUploadImage={props.onUploadImage}
          onClose={() => setInspectorSourceId(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={props.settings}
          videoDevices={props.videoDevices}
          audioDevices={props.audioDevices}
          hasVideoPermission={props.hasVideoPermission}
          hasAudioPermission={props.hasAudioPermission}
          onChangeSettings={props.onChangeSettings}
          onScanDevices={props.onScanDevices}
          onGrantPermissions={props.onGrantPermissions}
          onResetProject={props.onResetProject}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Ephemeral Toast */}
      {props.toast && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#3B82F6]/60 bg-[#131724]/95 px-4 py-2 text-xs font-bold text-white shadow-2xl backdrop-blur">
          {props.toast}
        </div>
      )}
    </div>
  );
};
