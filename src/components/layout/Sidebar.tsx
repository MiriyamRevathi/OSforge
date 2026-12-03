import React from 'react';
import {
  Activity,
  BookOpen,
  Cpu,
  FolderTree,
  GraduationCap,
  HardDrive,
  Home,
  Layers,
  MemoryStick,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  Sliders,
  Terminal,
  TerminalSquare,
  Workflow,
  X,
} from 'lucide-react';
import { WorkspaceId } from '../../engine/types';
import { useOSForgeStore } from '../../store/useOSForgeStore';

export interface NavItem {
  id: WorkspaceId;
  label: string;
  shortLabel: string;
  group: 'Core' | 'Execution & Memory' | 'Storage & I/O' | 'Kernel & IPC' | 'Resources';
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'OSForge Home', shortLabel: 'Home', group: 'Core', icon: Home },
  { id: 'designer', label: 'OS Project Designer', shortLabel: 'Designer', group: 'Core', icon: Sliders },
  { id: 'kernel', label: 'Kernel Architecture', shortLabel: 'Kernel', group: 'Core', icon: Layers },

  { id: 'processes', label: 'Process Management', shortLabel: 'Processes', group: 'Execution & Memory', icon: Workflow },
  { id: 'scheduler', label: 'CPU Scheduling', shortLabel: 'Scheduler', group: 'Execution & Memory', icon: Cpu },
  { id: 'memory', label: 'Memory Management', shortLabel: 'Memory', group: 'Execution & Memory', icon: MemoryStick },

  { id: 'filesystem', label: 'Virtual Filesystem', shortLabel: 'Filesystem', group: 'Storage & I/O', icon: FolderTree },
  { id: 'disk', label: 'Disk Scheduling', shortLabel: 'Disk', group: 'Storage & I/O', icon: HardDrive },
  { id: 'devices', label: 'Devices & I/O', shortLabel: 'Devices', group: 'Storage & I/O', icon: HardDrive },
  { id: 'terminal', label: 'OS Terminal', shortLabel: 'Terminal', group: 'Storage & I/O', icon: Terminal },

  { id: 'ipc', label: 'IPC & Deadlocks', shortLabel: 'IPC', group: 'Kernel & IPC', icon: Network },
  { id: 'syscalls', label: 'System Call Explorer', shortLabel: 'Syscalls', group: 'Kernel & IPC', icon: TerminalSquare },
  { id: 'security', label: 'Security & Rings', shortLabel: 'Security', group: 'Kernel & IPC', icon: Shield },
  { id: 'monitor', label: 'Performance Monitor', shortLabel: 'Monitor', group: 'Kernel & IPC', icon: Activity },

  { id: 'learning', label: 'Learning & Challenges', shortLabel: 'Learning', group: 'Resources', icon: GraduationCap },
  { id: 'library', label: 'Library & Docs', shortLabel: 'Library', group: 'Resources', icon: BookOpen },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', group: 'Resources', icon: Settings },
];

const GROUPS: NavItem['group'][] = [
  'Core',
  'Execution & Memory',
  'Storage & I/O',
  'Kernel & IPC',
  'Resources',
];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const activeWorkspace = useOSForgeStore((s) => s.activeWorkspace);
  const setActiveWorkspace = useOSForgeStore((s) => s.setActiveWorkspace);
  const collapsed = useOSForgeStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useOSForgeStore((s) => s.toggleSidebar);

  const handleSelect = (id: WorkspaceId) => {
    setActiveWorkspace(id);
    onCloseMobile();
  };

  const navContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-white dark:bg-[#221B18] border-r border-[#F2DFCE] dark:border-[#3D302A]">
      {/* Brand header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#F2DFCE] dark:border-[#3D302A] shrink-0">
        {(!collapsed || isMobile) && (
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-orange-600 rounded-md"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-500 to-rose-600 text-white flex items-center justify-center font-display font-bold text-sm shrink-0">
              OS
            </div>
            <span className="font-display font-bold text-[15px] tracking-tight text-[#1F1612] dark:text-[#FFF7ED] whitespace-nowrap">
              OSForge
            </span>
