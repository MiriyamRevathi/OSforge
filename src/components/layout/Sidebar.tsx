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
          </button>
        )}
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="p-2 rounded-lg text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFEDD5] dark:hover:bg-[#2E241F]"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleSidebar}
            title={collapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFEDD5] dark:hover:bg-[#2E241F] transition-colors mx-auto"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation groups */}
      <nav aria-label="Primary workspaces" className="flex-1 overflow-y-auto py-3 px-2.5 space-y-5">
        {GROUPS.map((group) => {
          const items = NAV_ITEMS.filter((i) => i.group === group);
          return (
            <div key={group} className="space-y-0.5">
              {(!collapsed || isMobile) && (
                <div className="px-2.5 pb-1 text-[11px] font-medium text-[#856B5E] dark:text-[#B89D8B] tracking-normal">
                  {group}
                </div>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                const active = activeWorkspace === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#FFEDD5] dark:bg-rose-950/70 text-orange-900 dark:text-orange-200'
                        : 'text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFF8F0] dark:hover:bg-[#2E241F] hover:text-[#1F1612] dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-rose-600 dark:text-orange-300' : 'text-[#856B5E] dark:text-[#B89D8B]'
                      }`}
                    />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Subtle footer note clarifying virtual local simulation */}
      {(!collapsed || isMobile) && (
        <div className="px-4 py-3 border-t border-[#F2DFCE] dark:border-[#3D302A] text-[11px] text-[#856B5E] dark:text-[#B89D8B]">
          Local virtual OS lab · Browser IndexedDB
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-[60px]' : 'w-[244px]'
        }`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-orange-950/35 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full">{navContent(true)}</div>
        </div>
      )}
    </>
  );
};
