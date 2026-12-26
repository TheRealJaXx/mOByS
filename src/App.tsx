import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CaptureSettings,
  SourceItem,
  SourceKind,
  StudioProjectState,
  getActiveScene,
  makeId,
} from './scene/models';
import {
  createSource,
  loadProject,
  resetProject,
  saveProject,
} from './scene/sceneRepository';
import { useCapture } from './capture/useCapture';
import { StudioShell } from './ui/StudioShell';

export function App() {
  const [project, setProject] = useState<StudioProjectState>(() => loadProject());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pendingImageSourceIdRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Offline persistence in localStorage
  useEffect(() => {
    saveProject(project);
  }, [project]);

  const activeScene = getActiveScene(project);

  const capture = useCapture({
    sources: activeScene.sources,
    settings: project.settings,
    onStatus: showToast,
  });

  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement | null) => {
    canvasRef.current = canvas;
  }, []);

  // Scene CRUD (instant cuts)
  const handleSelectScene = (id: string) => {
    setProject((prev) => ({ ...prev, activeSceneId: id }));
  };

  const handleCreateScene = (name: string) => {
    const newId = makeId('scene');
    setProject((prev) => ({
      ...prev,
      activeSceneId: newId,
      scenes: [
        ...prev.scenes,
        {
          id: newId,
          name,
          sources: [createSource(SourceKind.UVC_VIDEO, { name: 'HDMI Capture (UVC)' })],
        },
      ],
    }));
    showToast(`Created scene "${name}"`);
  };

  const handleRenameScene = (id: string, name: string) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) => (s.id === id ? { ...s, name } : s)),
    }));
  };

  const handleDuplicateScene = (id: string) => {
    const src = project.scenes.find((s) => s.id === id);
    if (!src) return;
    const copyId = makeId('scene');
    setProject((prev) => ({
      ...prev,
      activeSceneId: copyId,
      scenes: [
        ...prev.scenes,
        {
          id: copyId,
          name: `${src.name} Copy`,
          sources: src.sources.map((item) => ({
            ...item,
            id: makeId(item.kind.toLowerCase()),
            textProps: { ...item.textProps },
            color: { ...item.color },
            transform: { ...item.transform },
          })),
        },
      ],
    }));
  };

  const handleDeleteScene = (id: string) => {
    if (project.scenes.length <= 1) return;
    setProject((prev) => {
      const remaining = prev.scenes.filter((s) => s.id !== id);
      return {
        ...prev,
        scenes: remaining,
        activeSceneId: prev.activeSceneId === id ? remaining[0].id : prev.activeSceneId,
      };
    });
  };

  // Source CRUD & z-order management
  const updateActiveSources = (updater: (sources: SourceItem[]) => SourceItem[]) => {
    setProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((s) =>
        s.id === prev.activeSceneId ? { ...s, sources: updater(s.sources) } : s
      ),
    }));
  };

  const handleAddSource = (kind: SourceKind) => {
    const item = createSource(kind);
    updateActiveSources((list) => [...list, item]);
    if (kind === SourceKind.IMAGE_OVERLAY) {
      pendingImageSourceIdRef.current = item.id;
      imageInputRef.current?.click();
    } else {
      showToast(`Added ${item.name}`);
    }
  };

  const handleToggleSourceVisibility = (sourceId: string) => {
    updateActiveSources((list) =>
      list.map((s) => (s.id === sourceId ? { ...s, visible: !s.visible } : s))
    );
  };

  const handleMoveSource = (sourceId: string, direction: 'up' | 'down') => {
    updateActiveSources((list) => {
      const idx = list.findIndex((s) => s.id === sourceId);
      if (idx < 0) return list;
      const target = direction === 'up' ? idx + 1 : idx - 1;
      if (target < 0 || target >= list.length) return list;
      const copy = [...list];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleUpdateSource = (updated: SourceItem) => {
    updateActiveSources((list) => list.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleDeleteSource = (sourceId: string) => {
    updateActiveSources((list) => list.filter((s) => s.id !== sourceId));
  };

  const handleUploadImage = (sourceId: string) => {
    pendingImageSourceIdRef.current = sourceId;
    imageInputRef.current?.click();
  };

  const handleImageFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = pendingImageSourceIdRef.current;
    pendingImageSourceIdRef.current = null;
    if (!file || !targetId) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      updateActiveSources((list) =>
        list.map((s) =>
          s.id === targetId
            ? { ...s, imageDataUrl: dataUrl, name: file.name.slice(0, 26), visible: true }
            : s
        )
      );
      showToast(`Loaded overlay "${file.name}"`);
    };
    reader.readAsDataURL(file);
  };

  const handleToggleRecord = () => {
    if (capture.isRecording) {
      capture.stopRecording();
    } else if (canvasRef.current) {
      capture.startRecording(canvasRef.current);
    }
  };

  const handleTakeSnapshot = () => {
    if (canvasRef.current) {
      capture.takeSnapshot(canvasRef.current);
    }
  };

  const handleChangeSettings = (next: CaptureSettings) => {
    setProject((prev) => ({ ...prev, settings: next }));
    showToast(`Target set to ${next.height}p${next.fps}`);
  };

  const handleResetProject = () => {
    const fresh = resetProject();
    setProject(fresh);
    showToast('Reset local scenes to defaults.');
  };

  return (
    <>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={handleImageFilePicked}
      />

      <StudioShell
        scenes={project.scenes}
        activeScene={activeScene}
        settings={project.settings}
        videoDevices={capture.videoDevices}
        audioDevices={capture.audioDevices}
        videoStreams={capture.videoStreams}
        meters={capture.meters}
        hasVideoPermission={capture.hasVideoPermission}
        hasAudioPermission={capture.hasAudioPermission}
        isRecording={capture.isRecording}
        recordingSec={capture.recordingSec}
        recordingFormatLabel={capture.recordingFormatLabel}
        captureError={capture.captureError}
        toast={toast}
        onCanvasReady={handleCanvasReady}
        onSelectScene={handleSelectScene}
        onCreateScene={handleCreateScene}
        onRenameScene={handleRenameScene}
        onDuplicateScene={handleDuplicateScene}
        onDeleteScene={handleDeleteScene}
        onAddSource={handleAddSource}
        onToggleSourceVisibility={handleToggleSourceVisibility}
        onMoveSource={handleMoveSource}
        onUpdateSource={handleUpdateSource}
        onDeleteSource={handleDeleteSource}
        onUploadImage={handleUploadImage}
        onToggleRecord={handleToggleRecord}
        onTakeSnapshot={handleTakeSnapshot}
        onChangeSettings={handleChangeSettings}
        onScanDevices={capture.scanDevices}
        onGrantPermissions={capture.grantPermissions}
        onResetProject={handleResetProject}
      />
    </>
  );
}

export default App;
