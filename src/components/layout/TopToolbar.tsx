import React, { useState } from 'react';
import {
  Bell,
  Camera,
  Globe,
  LogOut,
  Menu,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  StepForward,
} from 'lucide-react';
import { useOSForgeStore } from '../../store/useOSForgeStore';
import { AuthUser } from '../../storage/localAuth';

interface TopToolbarProps {
  onOpenMobileMenu: () => void;
  user?: AuthUser | null;
  onNavigateLanding?: () => void;
  onLogout?: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  onOpenMobileMenu,
  user,
  onNavigateLanding,
  onLogout,
}) => {
  const projects = useOSForgeStore((s) => s.projects);
  const activeProjectId = useOSForgeStore((s) => s.activeProjectId);
  const selectProject = useOSForgeStore((s) => s.selectProject);
  const sim = useOSForgeStore((s) => s.simulation);
  const startSimulation = useOSForgeStore((s) => s.startSimulation);
  const pauseSimulation = useOSForgeStore((s) => s.pauseSimulation);
  const stepSimulation = useOSForgeStore((s) => s.stepSimulation);
  const resetSimulation = useOSForgeStore((s) => s.resetSimulation);
  const captureSnapshot = useOSForgeStore((s) => s.captureSnapshot);
  const setCommandPaletteOpen = useOSForgeStore((s) => s.setCommandPaletteOpen);
  const inspectorOpen = useOSForgeStore((s) => s.inspectorOpen);
  const toggleInspector = useOSForgeStore((s) => s.toggleInspector);
  const setActiveWorkspace = useOSForgeStore((s) => s.setActiveWorkspace);
  const notifications = useOSForgeStore((s) => s.notifications);
  const markAllNotificationsRead = useOSForgeStore((s) => s.markAllNotificationsRead);

  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const userInitials = user
    ? user.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'OS';

  return (
    <header className="h-14 bg-white dark:bg-[#221B18] border-b border-[#F2DFCE] dark:border-[#3D302A] px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0 z-30">
      {/* Left: Mobile drawer + Active Project Selector */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
          className="lg:hidden p-2 rounded-lg text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFEDD5] dark:hover:bg-[#2E241F]"
        >
          <Menu className="w-5 h-5" />
        </button>

        <label htmlFor="project-selector" className="sr-only">
          Active OS Project
        </label>
        <select
          id="project-selector"
          value={activeProjectId}
          onChange={(e) => selectProject(e.target.value)}
          className="max-w-[200px] sm:max-w-[240px] h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-medium text-[#1F1612] dark:text-[#FFF7ED] focus:outline-none focus:ring-2 focus:ring-orange-500 truncate"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Center: Simulation Clock Controls */}
      <div className="flex items-center gap-1.5 bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F2DFCE] dark:border-[#3D302A] rounded-lg px-2 py-1 shrink-0">
        <button
          type="button"
          onClick={sim.running ? pauseSimulation : startSimulation}
          title={sim.running ? 'Pause simulation clock (Space)' : 'Run simulation clock (Space)'}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            sim.running
              ? 'bg-amber-600 text-white hover:bg-amber-700'
              : 'bg-orange-600 text-white hover:bg-orange-700'
          }`}
        >
          {sim.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{sim.running ? 'Pause' : 'Run'}</span>
        </button>

        <button
          type="button"
          onClick={stepSimulation}
          title="Advance 1 tick (Shift+S)"
          className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[#1F1612] dark:text-[#FFF7ED] hover:bg-[#FFEDD5] dark:hover:bg-[#3B2E27] transition-colors whitespace-nowrap"
        >
          <StepForward className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Step</span>
        </button>

        <button
          type="button"
          onClick={resetSimulation}
          title="Reset simulation clock"
          className="p-1.5 rounded-md text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFEDD5] dark:hover:bg-[#3B2E27] transition-colors"
          aria-label="Reset simulation"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => captureSnapshot()}
          title="Capture state snapshot"
          className="hidden sm:flex p-1.5 rounded-md text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFEDD5] dark:hover:bg-[#3B2E27] transition-colors"
          aria-label="Save snapshot"
        >
          <Camera className="w-3.5 h-3.5" />
        </button>

        <div className="pl-2 pr-1.5 border-l border-[#F2DFCE] dark:border-[#57453C] text-xs font-mono tabular-nums text-[#5C473C] dark:text-[#E7D2C3] whitespace-nowrap">
          Tick {sim.tick}
        </div>
      </div>

      {/* Right: Command Search, Notifications, Inspector Toggle, Settings */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="hidden md:flex items-center gap-2 h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F2DFCE] dark:border-[#3D302A] text-xs text-[#856B5E] dark:text-[#B89D8B] hover:border-orange-400 transition-colors whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5" />
          <span>Search labs...</span>
          <kbd className="font-mono text-[11px] text-[#5C473C] dark:text-[#E7D2C3]">Ctrl K</kbd>
        </button>

