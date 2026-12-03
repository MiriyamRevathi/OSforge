import React, { useRef, useState } from 'react';
import { AlertTriangle, Download, Trash2, Upload } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { UserPreferences } from '../engine/types';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const SettingsWorkspace: React.FC = () => {
  const preferences = useOSForgeStore((s) => s.preferences);
  const updatePreferences = useOSForgeStore((s) => s.updatePreferences);
  const projects = useOSForgeStore((s) => s.projects);
  const experiments = useOSForgeStore((s) => s.experiments);
  const snapshots = useOSForgeStore((s) => s.snapshots);
  const exportAllJson = useOSForgeStore((s) => s.exportAllJson);
  const importJsonPayload = useOSForgeStore((s) => s.importJsonPayload);
  const resetAllLocalData = useOSForgeStore((s) => s.resetAllLocalData);

  const [confirmReset, setConfirmReset] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const blob = new Blob([exportAllJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osforge-workspace-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Downloaded full OSForge backup archive.');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <WorkspaceHeader
        meta="Local Preferences · IndexedDB Storage Management · Offline Ready"
        title="Settings"
        description="Customize appearance theme, simulation clock speed, terminal readability, default hardware profiles, and manage local IndexedDB storage."
      />

      {status && (
        <div className="px-4 py-2.5 rounded-lg bg-[#FFEDD5] dark:bg-[#362922] text-xs font-medium text-orange-950 dark:text-rose-100">
          {status}
        </div>
      )}

      {/* Appearance & Theme */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-display font-semibold">Appearance &amp; Workstation Theme</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              { id: 'vibrant', label: 'Sunlit Citrus (Default)', desc: 'Bright ivory canvas with vibrant tangerine & rose accents' },
              { id: 'high-contrast', label: 'Crisp High Contrast', desc: 'Pure white surfaces with sharp warm-espresso contrast' },
              { id: 'dark', label: 'Warm Espresso Dark', desc: 'Low-glare charcoal dark surfaces with vibrant coral accents' },
            ] as { id: UserPreferences['theme']; label: string; desc: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => updatePreferences({ theme: t.id })}
              className={`p-3.5 rounded-xl border text-left transition-colors space-y-1 ${
                preferences.theme === t.id
                  ? 'bg-[#FFEDD5] dark:bg-rose-950/60 border-orange-500'
                  : 'bg-[#FFF8F0] dark:bg-[#2E241F] border-[#F7E6D4] dark:border-[#3D302A]'
              }`}
            >
              <div className="text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED]">{t.label}</div>
              <div className="text-[11px] text-[#856B5E] dark:text-[#B89D8B]">{t.desc}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Simulation & Editor Preferences */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-display font-semibold">Simulation Clock &amp; Editor Preferences</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-medium text-[#5C473C] dark:text-[#E7D2C3] block">
              Tick Interval: <span className="font-mono font-semibold">{preferences.simulationSpeedMs} ms</span>
            </label>
            <input
              type="range"
              min={200}
              max={2000}
              step={50}
              value={preferences.simulationSpeedMs}
              onChange={(e) => updatePreferences({ simulationSpeedMs: Number(e.target.value) })}
              className="w-full accent-orange-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-medium text-[#5C473C] dark:text-[#E7D2C3] block">Terminal Font Size</label>
            <select
              value={preferences.terminalFontSize}
              onChange={(e) =>
                updatePreferences({ terminalFontSize: e.target.value as UserPreferences['terminalFontSize'] })
              }
              className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs"
            >
              <option value="sm">Compact (12px)</option>
              <option value="md">Standard (14px)</option>
              <option value="lg">Large (16px)</option>
            </select>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.autoSave}
              onChange={(e) => updatePreferences({ autoSave: e.target.checked })}
              className="w-4 h-4 accent-orange-600"
            />
            <span>Auto-save project changes to IndexedDB</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.showInspectorByDefault}
              onChange={(e) => updatePreferences({ showInspectorByDefault: e.target.checked })}
              className="w-4 h-4 accent-orange-600"
            />
            <span>Show right live state inspector on desktop</span>
          </label>
        </div>
      </section>

      {/* Data Management & Reset */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-semibold">Local IndexedDB Data Management</h2>
            <p className="text-xs text-[#856B5E]">
              Stored locally: {projects.length} project(s) · {experiments.length} experiment(s) · {snapshots.length} snapshot(s)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              Export Backup
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0]"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const res = importJsonPayload(String(reader.result ?? ''));
                  setStatus(res.message);
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#F2DFCE] dark:border-[#3D302A] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#5C473C] dark:text-[#E7D2C3]">
            Reset all local IndexedDB projects, snapshots, experiments, and learning progress to initial defaults.
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Reset Application Data
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-red-700 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Confirm wipe?
              </span>
              <button
                type="button"
                onClick={async () => {
                  await resetAllLocalData();
                  setConfirmReset(false);
                  setStatus('IndexedDB cleared and default OSForge templates restored.');
                }}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Yes, Reset Everything
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 text-xs font-medium border border-[#F0CFB0] rounded-lg"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
