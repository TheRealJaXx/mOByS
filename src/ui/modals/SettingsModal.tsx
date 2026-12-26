import React from 'react';
import { RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react';
import { CaptureSettings, MediaDeviceEntry } from '../../scene/models';

interface SettingsModalProps {
  settings: CaptureSettings;
  videoDevices: MediaDeviceEntry[];
  audioDevices: MediaDeviceEntry[];
  hasVideoPermission: boolean;
  hasAudioPermission: boolean;
  onChangeSettings: (next: CaptureSettings) => void;
  onScanDevices: () => void;
  onGrantPermissions: () => void;
  onResetProject: () => void;
  onClose: () => void;
}

const PRESETS: { label: string; width: number; height: number; fps: number }[] = [
  { label: '720p • 60 fps (Recommended)', width: 1280, height: 720, fps: 60 },
  { label: '720p • 30 fps (Low Power)', width: 1280, height: 720, fps: 30 },
  { label: '480p • 60 fps (Retro)', width: 854, height: 480, fps: 60 },
  { label: '1080p • 30 fps (High Res)', width: 1920, height: 1080, fps: 30 },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  videoDevices,
  audioDevices,
  hasVideoPermission,
  hasAudioPermission,
  onChangeSettings,
  onScanDevices,
  onGrantPermissions,
  onResetProject,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#334155] bg-[#131724] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h2 className="text-sm font-extrabold">Capture Studio Settings</h2>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Offline badge */}
          <div className="flex items-center gap-2 rounded-xl border border-[#10B981]/40 bg-[#064E3B]/20 px-3 py-2 text-[11px] font-semibold text-[#A7F3D0]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#34D399]" />
            100% Local & Offline — scenes, recordings, and snapshots never leave your device.
          </div>

          {/* Resolution / FPS */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Canvas & Capture Target
            </div>
            {PRESETS.map((p) => {
              const selected =
                settings.width === p.width && settings.height === p.height && settings.fps === p.fps;
              return (
                <button
                  key={p.label}
                  onClick={() =>
                    onChangeSettings({ ...settings, width: p.width, height: p.height, fps: p.fps })
                  }
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                    selected
                      ? 'border-[#3B82F6] bg-[#1E3A8A]/40 text-white'
                      : 'border-[#242A3B] bg-[#161A26] text-[#CBD5E1] hover:border-[#475569]'
                  }`}
                >
                  <span>{p.label}</span>
                  {selected && <span className="h-2 w-2 rounded-full bg-[#3B82F6]" />}
                </button>
              );
            })}
          </div>

          {/* Preferred Format */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
              Local Recording Container
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['mp4', 'webm'] as const).map((fmt) => (
                <button
                  key={fmt}
                  onClick={() => onChangeSettings({ ...settings, preferredMime: fmt })}
                  className={`rounded-xl border py-2 text-xs font-bold uppercase ${
                    settings.preferredMime === fmt
                      ? 'border-[#3B82F6] bg-[#2563EB] text-white'
                      : 'border-[#242A3B] bg-[#161A26] text-[#CBD5E1]'
                  }`}
                >
                  {fmt} {fmt === 'mp4' ? '(Auto fallback)' : ''}
                </button>
              ))}
            </div>
          </div>

          {/* Devices & Permissions */}
          <div className="space-y-2 rounded-xl border border-[#242A3B] bg-[#161A26] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Hardware Devices</span>
              <button
                onClick={onScanDevices}
                className="flex items-center gap-1 rounded-lg border border-[#334155] px-2 py-1 text-[10.5px] font-bold text-[#CBD5E1] hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
                Rescan
              </button>
            </div>
            <div className="text-[11px] text-[#94A3B8]">
              Video inputs: {videoDevices.length} • Audio inputs: {audioDevices.length}
            </div>
            {(!hasVideoPermission || !hasAudioPermission) && (
              <button
                onClick={onGrantPermissions}
                className="w-full rounded-lg bg-[#F59E0B] py-2 text-xs font-extrabold text-[#0F111A] hover:bg-[#FBBF24]"
              >
                Grant Camera & Mic Permissions
              </button>
            )}
          </div>

          {/* Reset */}
          <button
            onClick={() => {
              onResetProject();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#EF4444]/50 bg-[#7F1D1D]/20 py-2.5 text-xs font-bold text-[#FCA5A5] hover:bg-[#7F1D1D]/35"
          >
            <Trash2 className="h-4 w-4" />
            Reset All Local Scenes to Default
          </button>
        </div>
      </div>
    </div>
  );
};
