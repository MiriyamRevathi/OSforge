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
