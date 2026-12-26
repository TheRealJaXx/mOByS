import React, { useState } from 'react';
import { Copy, Edit3, Plus, Trash2, Check, X } from 'lucide-react';
import { Scene } from '../../scene/models';

interface ScenesPanelProps {
  scenes: Scene[];
  activeSceneId: string;
  onSelectScene: (id: string) => void;
  onCreateScene: (name: string) => void;
  onRenameScene: (id: string, name: string) => void;
  onDuplicateScene: (id: string) => void;
  onDeleteScene: (id: string) => void;
}

export const ScenesPanel: React.FC<ScenesPanelProps> = ({
  scenes,
  activeSceneId,
  onSelectScene,
  onCreateScene,
  onRenameScene,
  onDuplicateScene,
  onDeleteScene,
}) => {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
          Scenes ({scenes.length})
        </span>
        <button
          onClick={() => {
            setNewName('');
            setAdding((v) => !v);
          }}
          className="flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#3B82F6]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>

      {adding && (
        <div className="flex items-center gap-1.5 rounded-xl border border-[#3B82F6]/60 bg-[#1E3A8A]/25 p-2">
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onCreateScene(newName.trim() || `Scene ${scenes.length + 1}`);
                setAdding(false);
              }
            }}
            placeholder="Scene name..."
            className="min-w-0 flex-1 rounded-lg border border-[#334155] bg-[#0F111A] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
          />
          <button
            onClick={() => {
              onCreateScene(newName.trim() || `Scene ${scenes.length + 1}`);
              setAdding(false);
            }}
            className="rounded-lg bg-[#2563EB] p-1.5 text-white"
            aria-label="Create scene"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setAdding(false)}
            className="rounded-lg border border-[#334155] p-1.5 text-[#94A3B8]"
            aria-label="Cancel"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {scenes.map((scene) => {
          const active = scene.id === activeSceneId;
          const isRenaming = renamingId === scene.id;

          return (
            <div
              key={scene.id}
              className={`rounded-xl border transition ${
                active
                  ? 'border-[#3B82F6] bg-[#1E3A8A]/35'
                  : 'border-[#242A3B] bg-[#161A26] hover:border-[#334155]'
              }`}
            >
              {isRenaming ? (
                <div className="flex items-center gap-1.5 p-2">
                  <input
                    autoFocus
                    value={renameVal}
                    onChange={(e) => setRenameVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        onRenameScene(scene.id, renameVal.trim() || scene.name);
                        setRenamingId(null);
                      }
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-[#3B82F6] bg-[#0F111A] px-2 py-1 text-xs text-white outline-none"
                  />
                  <button
                    onClick={() => {
                      onRenameScene(scene.id, renameVal.trim() || scene.name);
                      setRenamingId(null);
                    }}
                    className="rounded-lg bg-[#2563EB] p-1 text-white"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <button
                    onClick={() => onSelectScene(scene.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        active ? 'bg-[#10B981]' : 'bg-[#475569]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-extrabold text-white">
                        {scene.name}
                      </div>
                      <div className="text-[10px] text-[#94A3B8]">
                        {scene.sources.length} source(s) • Instant cut
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5">
                    <button
                      onClick={() => {
                        setRenamingId(scene.id);
                        setRenameVal(scene.name);
                      }}
                      title="Rename"
                      className="rounded-md p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onDuplicateScene(scene.id)}
                      title="Duplicate"
                      className="rounded-md p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      disabled={scenes.length <= 1}
                      onClick={() => onDeleteScene(scene.id)}
                      title="Delete"
                      className="rounded-md p-1.5 text-[#F87171] hover:bg-[#7F1D1D]/40 disabled:cursor-not-allowed disabled:text-[#475569] disabled:hover:bg-transparent"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
