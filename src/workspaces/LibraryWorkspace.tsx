import React, { useRef, useState } from 'react';
import { Copy, Download, RotateCcw, Search, Trash2, Upload } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { KEYBOARD_SHORTCUTS, OS_GLOSSARY } from '../data/learningContent';
import { PROJECT_TEMPLATES } from '../engine/runtime/simulationRuntime';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const LibraryWorkspace: React.FC = () => {
  const projects = useOSForgeStore((s) => s.projects);
  const activeProjectId = useOSForgeStore((s) => s.activeProjectId);
  const selectProject = useOSForgeStore((s) => s.selectProject);
  const duplicateProject = useOSForgeStore((s) => s.duplicateProject);
  const deleteProject = useOSForgeStore((s) => s.deleteProject);
  const createFromTemplate = useOSForgeStore((s) => s.createFromTemplate);
  const experiments = useOSForgeStore((s) => s.experiments);
  const deleteExperiment = useOSForgeStore((s) => s.deleteExperiment);
  const snapshots = useOSForgeStore((s) => s.snapshots);
  const restoreSnapshot = useOSForgeStore((s) => s.restoreSnapshot);
  const deleteSnapshot = useOSForgeStore((s) => s.deleteSnapshot);
  const exportAllJson = useOSForgeStore((s) => s.exportAllJson);
  const importJsonPayload = useOSForgeStore((s) => s.importJsonPayload);
  const setActiveWorkspace = useOSForgeStore((s) => s.setActiveWorkspace);

  const [tab, setTab] = useState<'projects' | 'snapshots' | 'docs'>('projects');
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const filteredGlossary = OS_GLOSSARY.filter(
    (g) =>
      g.term.toLowerCase().includes(glossaryQuery.toLowerCase()) ||
      g.definition.toLowerCase().includes(glossaryQuery.toLowerCase()) ||
      g.category.toLowerCase().includes(glossaryQuery.toLowerCase())
  );

  const handleExportAll = () => {
    const json = exportAllJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osforge-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`${projects.length} Saved Projects · ${experiments.length} Experiments · ${snapshots.length} Snapshots`}
        title="Project Library & Documentation"
        description="Manage saved OS configurations, restore simulation snapshots, import or export portable JSON archives, and browse the OS engineering glossary and keyboard shortcuts."
        actions={
          <>
            <button
              type="button"
              onClick={handleExportAll}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export All JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#2E241F] border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0] whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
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
                  setImportStatus(res.message);
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
          </>
        }
      />

      {importStatus && (
        <div className="px-4 py-2.5 rounded-lg bg-[#FFEDD5] dark:bg-[#362922] text-xs font-medium text-orange-950 dark:text-rose-100">
          {importStatus}
        </div>
      )}

      <div className="flex items-center gap-1 p-1 bg-[#FFEDD5] dark:bg-[#2E241F] rounded-lg w-fit">
        {[
          { id: 'projects', label: 'Projects & Templates' },
          { id: 'snapshots', label: 'Snapshots & Experiments' },
          { id: 'docs', label: 'Architecture Docs & Glossary' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-white dark:bg-orange-600 text-orange-950 dark:text-white shadow-sm'
                : 'text-[#5C473C] dark:text-[#E7D2C3]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'projects' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#F2DFCE] dark:border-[#3D302A]">
              <h2 className="text-sm font-display font-semibold">Saved OS Projects (IndexedDB)</h2>
            </div>
            <div className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
              {projects.map((p) => (
                <div key={p.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                      {p.name} {p.id === activeProjectId ? '· Active' : ''}
                    </div>
                    <div className="text-xs text-[#856B5E]">
                      {p.config.kernelArchitecture} · {p.config.cpuArchitecture.toUpperCase()} {p.config.wordSize}-bit · {p.config.cpuCores} cores · {p.config.ramSizeMB} MB RAM
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        selectProject(p.id);
                        setActiveWorkspace('designer');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateProject(p.id)}
                      className="p-1.5 rounded-lg border border-[#F0CFB0] hover:bg-[#FFF8F0]"
                      title="Duplicate project"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteProject(p.id)}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                        title="Delete project"
