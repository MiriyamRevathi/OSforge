import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, Plus, Save, Trash2, Upload } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import {
  CpuArchitecture,
  Endianness,
  FilesystemAllocationMethod,
  KernelArchitecture,
  OSProjectConfig,
  PageReplacementAlgorithm,
  SchedulingAlgorithm,
  WordSize,
} from '../engine/types';
import { PROJECT_TEMPLATES, validateProjectConfig } from '../engine/runtime/simulationRuntime';
import { SCHEDULER_LABELS } from '../engine/scheduler/schedulerEngine';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const DesignerWorkspace: React.FC = () => {
  const projects = useOSForgeStore((s) => s.projects);
  const activeProjectId = useOSForgeStore((s) => s.activeProjectId);
  const updateActiveProject = useOSForgeStore((s) => s.updateActiveProject);
  const createProject = useOSForgeStore((s) => s.createProject);
  const duplicateProject = useOSForgeStore((s) => s.duplicateProject);
  const deleteProject = useOSForgeStore((s) => s.deleteProject);
  const exportProjectJson = useOSForgeStore((s) => s.exportProjectJson);
  const importJsonPayload = useOSForgeStore((s) => s.importJsonPayload);
  const pushNotification = useOSForgeStore((s) => s.pushNotification);

  const active = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const [name, setName] = useState(active.name);
  const [description, setDescription] = useState(active.description);
  const [config, setConfig] = useState<OSProjectConfig>(active.config);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(active.name);
    setDescription(active.description);
    setConfig(active.config);
  }, [active.id, active.updatedAt]);

  const issues = validateProjectConfig(name, config);
  const hasErrors = issues.some((i) => i.severity === 'error');

  const updateField = <K extends keyof OSProjectConfig>(key: K, value: OSProjectConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    if (hasErrors) return;
    updateActiveProject({ name: name.trim(), description: description.trim(), config });
    setStatusMessage('Saved project configuration to IndexedDB and refreshed simulation hardware.');
    pushNotification('Configuration Applied', `Saved "${name.trim()}" hardware profile.`, 'success');
  };

  const handleCreateNew = () => {
    if (hasErrors) return;
    createProject(`${name.trim()} v2`, description, config);
    setStatusMessage('Created new OS project from current designer settings.');
  };

  const handleExport = () => {
    const json = exportProjectJson(active.id);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${active.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.osforge.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importJsonPayload(String(reader.result ?? ''));
      setStatusMessage(res.message);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta="Hardware & Kernel Specification · IndexedDB Persistence"
        title="OS Project Designer"
        description="Configure virtual CPU architecture, memory paging, scheduler defaults, filesystem layout, and peripheral devices. Saving applies the profile across all simulator labs."
        actions={
          <>
            <button
              type="button"
              onClick={handleSave}
              disabled={hasErrors}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              Save &amp; Apply
            </button>
            <button
              type="button"
              onClick={handleCreateNew}
              disabled={hasErrors}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1F1612] dark:text-[#FFF7ED] bg-white dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] hover:bg-[#FFF8F0] rounded-lg whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Save as New
            </button>
            <button
              type="button"
              onClick={() => duplicateProject(active.id)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1F1612] dark:text-[#FFF7ED] bg-white dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] hover:bg-[#FFF8F0] rounded-lg whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1F1612] dark:text-[#FFF7ED] bg-white dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] hover:bg-[#FFF8F0] rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1F1612] dark:text-[#FFF7ED] bg-white dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] hover:bg-[#FFF8F0] rounded-lg whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </>
        }
      />

      {statusMessage && (
        <div className="px-4 py-3 rounded-lg bg-[#FFEDD5] dark:bg-[#362922] border border-[#F4C9A1] dark:border-[#57453C] text-xs text-orange-950 dark:text-rose-100 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {issues.length > 0 && (
        <div className="bg-white dark:bg-[#221B18] border border-amber-300 dark:border-amber-700 rounded-xl p-4 space-y-1.5">
          <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            Configuration Validation ({issues.length} item{issues.length === 1 ? '' : 's'})
          </div>
          <ul className="space-y-1 text-xs text-[#5C473C] dark:text-[#E7D2C3]">
            {issues.map((iss, idx) => (
              <li key={idx}>
                <span className={iss.severity === 'error' ? 'text-red-600 font-semibold' : 'text-amber-700 font-semibold'}>
