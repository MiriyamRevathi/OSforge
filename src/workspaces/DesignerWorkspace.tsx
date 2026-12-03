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
                  [{iss.severity.toUpperCase()}]
                </span>{' '}
                {iss.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Template Loader Strip */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-medium text-[#856B5E] dark:text-[#B89D8B] mr-1">Load preset:</span>
        {PROJECT_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => {
              setName(tpl.name);
              setDescription(tpl.description);
              setConfig({ ...tpl.config, devices: tpl.config.devices.map((d) => ({ ...d })) });
              setStatusMessage(`Loaded "${tpl.name}" preset into editor. Click Save & Apply to commit.`);
            }}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] hover:border-orange-400 text-[#1F1612] dark:text-[#FFF7ED] transition-colors whitespace-nowrap"
          >
            {tpl.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Identity & Architecture */}
        <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Identity &amp; Kernel Architecture
          </h2>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">OS Project Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Kernel Architecture</label>
              <select
                value={config.kernelArchitecture}
                onChange={(e) => updateField('kernelArchitecture', e.target.value as KernelArchitecture)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
              >
                <option value="monolithic">Monolithic</option>
                <option value="microkernel">Microkernel</option>
                <option value="hybrid">Hybrid</option>
                <option value="modular">Modular Monolithic</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">CPU ISA Profile</label>
              <select
                value={config.cpuArchitecture}
                onChange={(e) => updateField('cpuArchitecture', e.target.value as CpuArchitecture)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
              >
                <option value="x86">x86-inspired (CISC)</option>
                <option value="arm">ARM-inspired (RISC)</option>
                <option value="riscv">RISC-V-inspired (Open RISC)</option>
                <option value="generic">Generic Educational ISA</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Word Size</label>
              <select
                value={config.wordSize}
                onChange={(e) => updateField('wordSize', Number(e.target.value) as WordSize)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono"
              >
                <option value={16}>16-bit</option>
                <option value={32}>32-bit</option>
                <option value={64}>64-bit</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Endianness</label>
              <select
                value={config.endianness}
                onChange={(e) => updateField('endianness', e.target.value as Endianness)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
              >
                <option value="little">Little-Endian</option>
                <option value="big">Big-Endian</option>
              </select>
            </div>
          </div>
        </section>

        {/* Virtual Hardware Resources */}
        <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Virtual Hardware &amp; Memory Limits
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">
                CPU Cores ({config.cpuCores})
              </label>
              <input
                type="range"
                min={1}
                max={16}
                value={config.cpuCores}
                onChange={(e) => updateField('cpuCores', Number(e.target.value))}
                className="w-full accent-orange-600"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">RAM Size (MB)</label>
              <input
                type="number"
                min={4}
                max={65536}
                value={config.ramSizeMB}
                onChange={(e) => updateField('ramSizeMB', Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Virtual Disk (MB)</label>
              <input
                type="number"
                min={16}
                max={65536}
                value={config.diskCapacityMB}
                onChange={(e) => updateField('diskCapacityMB', Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Page Size</label>
              <select
                value={config.pageSizeKB}
                onChange={(e) => updateField('pageSizeKB', Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono"
              >
                {[1, 2, 4, 8, 16, 64].map((kb) => (
                  <option key={kb} value={kb}>
                    {kb} KB
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Max Processes</label>
              <input
                type="number"
                min={4}
                max={512}
                value={config.maxProcesses}
                onChange={(e) => updateField('maxProcesses', Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">TLB Capacity (Entries)</label>
              <input
                type="number"
                min={1}
                max={64}
                value={config.tlbEntries}
                onChange={(e) => updateField('tlbEntries', Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        </section>

        {/* Subsystems: Scheduler & Filesystem */}
        <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Scheduler, Paging &amp; Filesystem Policies
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 sm:col-span-1 space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Default CPU Scheduler</label>
              <select
                value={config.defaultScheduler}
                onChange={(e) => updateField('defaultScheduler', e.target.value as SchedulingAlgorithm)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
              >
                {(Object.keys(SCHEDULER_LABELS) as SchedulingAlgorithm[]).map((alg) => (
                  <option key={alg} value={alg}>
                    {SCHEDULER_LABELS[alg]}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1 space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Time Quantum (Ticks)</label>
              <input
                type="number"
                min={1}
                max={32}
                value={config.timeQuantum}
                onChange={(e) => updateField('timeQuantum', Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Filesystem Profile</label>
              <select
                value={config.filesystemType}
                onChange={(e) =>
                  updateField('filesystemType', e.target.value as OSProjectConfig['filesystemType'])
                }
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
              >
                <option value="ext-like">ext-like (Inode + Direct/Indirect)</option>
                <option value="fat-like">FAT-like (Allocation Table)</option>
                <option value="osfs-simple">OSFS Educational</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Block Allocation</label>
              <select
                value={config.allocationMethod}
                onChange={(e) => updateField('allocationMethod', e.target.value as FilesystemAllocationMethod)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
              >
                <option value="contiguous">Contiguous Allocation</option>
                <option value="linked">Linked Allocation</option>
                <option value="indexed">Indexed Allocation</option>
              </select>
            </div>

            <div className="col-span-2 space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Page Replacement Policy</label>
              <select
                value={config.pageReplacement}
                onChange={(e) => updateField('pageReplacement', e.target.value as PageReplacementAlgorithm)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
              >
                <option value="lru">Least Recently Used (LRU)</option>
                <option value="fifo">First In First Out (FIFO)</option>
                <option value="clock">Clock / Second Chance</option>
                <option value="optimal">Optimal (Belady Reference)</option>
              </select>
            </div>
          </div>
        </section>

        {/* Peripheral Hardware Configuration */}
        <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Virtual Device Bus Configuration
            </h2>
            {projects.length > 1 && (
              <button
                type="button"
                onClick={() => deleteProject(active.id)}
                className="flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Project
              </button>
            )}
          </div>

          <div className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
            {config.devices.map((dev, idx) => (
              <div key={dev.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[#1F1612] dark:text-[#FFF7ED]">{dev.name}</div>
                  <div className="text-[#856B5E] dark:text-[#B89D8B] font-mono">
                    IRQ #{dev.irq} · {dev.dmaSupported ? 'DMA capable' : 'Programmed I/O'}
                  </div>
                </div>
                <label className="flex items-center gap-2 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={dev.enabled}
                    onChange={(e) => {
                      const next = config.devices.map((d, i) =>
                        i === idx ? { ...d, enabled: e.target.checked } : d
                      );
                      updateField('devices', next);
                    }}
                    className="w-4 h-4 accent-orange-600"
                  />
                  <span className="text-[#5C473C] dark:text-[#E7D2C3]">
                    {dev.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </label>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
