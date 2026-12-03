import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { useOSForgeStore } from '../../store/useOSForgeStore';
import { NAV_ITEMS } from './Sidebar';

interface PaletteAction {
  id: string;
  label: string;
  category: string;
  run: () => void;
}

export const CommandPalette: React.FC = () => {
  const open = useOSForgeStore((s) => s.commandPaletteOpen);
  const setOpen = useOSForgeStore((s) => s.setCommandPaletteOpen);
  const setActiveWorkspace = useOSForgeStore((s) => s.setActiveWorkspace);
  const projects = useOSForgeStore((s) => s.projects);
  const selectProject = useOSForgeStore((s) => s.selectProject);
  const sim = useOSForgeStore((s) => s.simulation);
  const startSimulation = useOSForgeStore((s) => s.startSimulation);
  const pauseSimulation = useOSForgeStore((s) => s.pauseSimulation);
  const stepSimulation = useOSForgeStore((s) => s.stepSimulation);
  const resetSimulation = useOSForgeStore((s) => s.resetSimulation);
  const captureSnapshot = useOSForgeStore((s) => s.captureSnapshot);

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const workspaceActions: PaletteAction[] = NAV_ITEMS.map((item) => ({
      id: `ws-${item.id}`,
      label: `Open ${item.label}`,
      category: item.group,
      run: () => setActiveWorkspace(item.id),
    }));

    const simActions: PaletteAction[] = [
      {
        id: 'sim-toggle',
        label: sim.running ? 'Pause Simulation Clock' : 'Start Simulation Clock',
        category: 'Simulation',
        run: () => (sim.running ? pauseSimulation() : startSimulation()),
      },
      {
        id: 'sim-step',
        label: 'Step Simulation Clock (+1 Tick)',
        category: 'Simulation',
        run: () => stepSimulation(),
      },
      {
        id: 'sim-reset',
        label: 'Reset Simulation Clock to Tick 0',
        category: 'Simulation',
        run: () => resetSimulation(),
      },
      {
        id: 'sim-snap',
        label: 'Capture Simulation Snapshot',
        category: 'Simulation',
        run: () => captureSnapshot(),
      },
    ];

    const projectActions: PaletteAction[] = projects.map((p) => ({
      id: `proj-${p.id}`,
      label: `Switch Project: ${p.name}`,
      category: 'Projects',
      run: () => selectProject(p.id),
    }));

    return [...workspaceActions, ...simActions, ...projectActions];
  }, [
    sim.running,
    projects,
    setActiveWorkspace,
    pauseSimulation,
    startSimulation,
    stepSimulation,
    resetSimulation,
    captureSnapshot,
    selectProject,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 14);
    return actions
      .filter((a) => a.label.toLowerCase().includes(q) || a.category.toLowerCase().includes(q))
      .slice(0, 14);
  }, [actions, query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[selectedIdx]) {
      e.preventDefault();
      filtered[selectedIdx].run();
      setOpen(false);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-orange-950/35 backdrop-blur-[2px]"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="OSForge Command Palette"
        className="w-full max-w-xl bg-white dark:bg-[#221B18] border border-[#F4C9A1] dark:border-[#57453C] rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#F2DFCE] dark:border-[#3D302A]">
          <Search className="w-4 h-4 text-[#856B5E]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Jump to workspace, switch OS project, or run simulation action..."
            className="w-full bg-transparent text-sm text-[#1F1612] dark:text-[#FFF7ED] placeholder:text-[#856B5E] focus:outline-none"
          />
          <kbd className="text-[11px] font-mono text-[#856B5E] whitespace-nowrap">Esc</kbd>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[#856B5E]">
              No matching workspaces or commands found.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.run();
                  setOpen(false);
                }}
                onMouseEnter={() => setSelectedIdx(idx)}
                className={`w-full px-4 py-2.5 flex items-center justify-between text-left text-sm transition-colors ${
                  idx === selectedIdx
                    ? 'bg-[#FFEDD5] dark:bg-rose-950/80 text-orange-950 dark:text-rose-100'
                    : 'text-[#1F1612] dark:text-[#F2DFCE]'
                }`}
              >
                <span className="font-medium truncate">{item.label}</span>
                <span className="text-xs text-[#856B5E] dark:text-[#B89D8B] shrink-0 ml-4">
                  {item.category}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
