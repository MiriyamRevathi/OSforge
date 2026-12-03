import React, { useCallback, useEffect, useState } from 'react';
import { useOSForgeStore } from './store/useOSForgeStore';
import { WorkspaceId } from './engine/types';
import { AuthUser, getCurrentSession, logoutUser } from './storage/localAuth';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { Sidebar } from './components/layout/Sidebar';
import { TopToolbar } from './components/layout/TopToolbar';
import { RightInspector } from './components/layout/RightInspector';
import { CommandPalette } from './components/layout/CommandPalette';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';

import { HomeWorkspace } from './workspaces/HomeWorkspace';
import { DesignerWorkspace } from './workspaces/DesignerWorkspace';
import { KernelLabWorkspace } from './workspaces/KernelLabWorkspace';
import { ProcessLabWorkspace } from './workspaces/ProcessLabWorkspace';
import { SchedulerWorkspace } from './workspaces/SchedulerWorkspace';
import { MemoryLabWorkspace } from './workspaces/MemoryLabWorkspace';
import { FilesystemWorkspace } from './workspaces/FilesystemWorkspace';
import { DiskLabWorkspace } from './workspaces/DiskLabWorkspace';
import { IpcLabWorkspace } from './workspaces/IpcLabWorkspace';
import { SyscallWorkspace } from './workspaces/SyscallWorkspace';
import { DevicesWorkspace } from './workspaces/DevicesWorkspace';
import { TerminalWorkspace } from './workspaces/TerminalWorkspace';
import { SecurityWorkspace } from './workspaces/SecurityWorkspace';
import { MonitorWorkspace } from './workspaces/MonitorWorkspace';
import { LearningWorkspace } from './workspaces/LearningWorkspace';
import { LibraryWorkspace } from './workspaces/LibraryWorkspace';
import { SettingsWorkspace } from './workspaces/SettingsWorkspace';

type RouteView = 'landing' | 'login' | 'app';

const WORKSPACE_TITLES: Record<WorkspaceId, string> = {
  home: 'the OSForge Workstation',
  designer: 'the OS Project Designer',
  kernel: 'the Kernel Architecture Lab',
  processes: 'the Process Management Lab',
  scheduler: 'the CPU Scheduling Simulator',
  memory: 'the Memory Management Lab',
  filesystem: 'the Virtual Filesystem Lab',
  disk: 'the Disk Scheduling Lab',
  ipc: 'the IPC & Deadlocks Lab',
  syscalls: 'the System Call Explorer',
  devices: 'the Devices & I/O Simulator',
  terminal: 'the Virtual OS Terminal',
  security: 'the Security & Rings Lab',
  monitor: 'the Performance Monitor',
  learning: 'the Learning & Challenges Curriculum',
  library: 'the Documentation Library',
  settings: 'Workstation Settings',
};

export default function App() {
  const initStore = useOSForgeStore((s) => s.initStore);
  const activeWorkspace = useOSForgeStore((s) => s.activeWorkspace);
  const setActiveWorkspace = useOSForgeStore((s) => s.setActiveWorkspace);
  const running = useOSForgeStore((s) => s.simulation.running);
  const stepSimulation = useOSForgeStore((s) => s.stepSimulation);
  const startSimulation = useOSForgeStore((s) => s.startSimulation);
  const pauseSimulation = useOSForgeStore((s) => s.pauseSimulation);
  const setCommandPaletteOpen = useOSForgeStore((s) => s.setCommandPaletteOpen);
  const toggleSidebar = useOSForgeStore((s) => s.toggleSidebar);
  const toggleInspector = useOSForgeStore((s) => s.toggleInspector);
  const preferences = useOSForgeStore((s) => s.preferences);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentSession());
  const [routeView, setRouteView] = useState<RouteView>('landing');
  const [loginMode, setLoginMode] = useState<'login' | 'signup'>('login');
  const [pendingWorkspace, setPendingWorkspace] = useState<WorkspaceId | null>(null);
  const [loginRedirectMessage, setLoginRedirectMessage] = useState<string | null>(null);

  // Hydrate projects, experiments, snapshots, progress & preferences from IndexedDB
  useEffect(() => {
    initStore().catch(() => {});
  }, [initStore]);

  // Synchronize theme class on document root
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.theme]);

  // Deterministic global simulation clock timer (active only inside workstation)
  useEffect(() => {
    if (!running || routeView !== 'app' || !user) return;
    const timer = window.setInterval(() => {
      stepSimulation();
    }, preferences.simulationSpeedMs);
    return () => window.clearInterval(timer);
  }, [running, routeView, user, preferences.simulationSpeedMs, stepSimulation]);

  // Global keyboard shortcuts (active only inside workstation)
  useEffect(() => {
    if (routeView !== 'app' || !user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        toggleInspector();
        return;
      }
      if (!isTyping && e.code === 'Space') {
        e.preventDefault();
        if (useOSForgeStore.getState().simulation.running) {
          pauseSimulation();
        } else {
          startSimulation();
        }
      }
      if (!isTyping && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        stepSimulation();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    routeView,
    user,
    setCommandPaletteOpen,
    toggleSidebar,
    toggleInspector,
    startSimulation,
    pauseSimulation,
    stepSimulation,
  ]);

  // Auth-gated navigation from Landing Page into OSForge Workstation
  const handleEnterApp = useCallback(
    (targetWorkspace?: WorkspaceId) => {
      const desired = targetWorkspace ?? 'home';
      if (!user) {
        setPendingWorkspace(desired);
        setLoginMode('login');
        setLoginRedirectMessage(
          `Please sign in or create a local account to open ${WORKSPACE_TITLES[desired]}.`
        );
        setRouteView('login');
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }
      if (targetWorkspace) {
        setActiveWorkspace(targetWorkspace);
      }
      setRouteView('app');
    },
    [user, setActiveWorkspace]
  );

  const handleOpenLogin = useCallback((mode: 'login' | 'signup' = 'login') => {
    setLoginMode(mode);
    setLoginRedirectMessage(null);
    setRouteView('login');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleAuthSuccess = useCallback(
    (authedUser: AuthUser) => {
      setUser(authedUser);
      setLoginRedirectMessage(null);
      if (pendingWorkspace) {
        setActiveWorkspace(pendingWorkspace);
        setPendingWorkspace(null);
      }
      setRouteView('app');
    },
    [pendingWorkspace, setActiveWorkspace]
  );

  const handleLogout = useCallback(() => {
    pauseSimulation();
    logoutUser();
    setUser(null);
    setPendingWorkspace(null);
    setLoginRedirectMessage(null);
    setRouteView('landing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pauseSimulation]);

  const handleNavigateLanding = useCallback(() => {
    pauseSimulation();
    setRouteView('landing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pauseSimulation]);

  const renderWorkspace = () => {
    switch (activeWorkspace) {
      case 'home':
        return <HomeWorkspace />;
      case 'designer':
        return <DesignerWorkspace />;
      case 'kernel':
        return <KernelLabWorkspace />;
      case 'processes':
        return <ProcessLabWorkspace />;
      case 'scheduler':
        return <SchedulerWorkspace />;
      case 'memory':
        return <MemoryLabWorkspace />;
      case 'filesystem':
        return <FilesystemWorkspace />;
      case 'disk':
        return <DiskLabWorkspace />;
      case 'ipc':
        return <IpcLabWorkspace />;
      case 'syscalls':
        return <SyscallWorkspace />;
      case 'devices':
        return <DevicesWorkspace />;
      case 'terminal':
        return <TerminalWorkspace />;
      case 'security':
        return <SecurityWorkspace />;
      case 'monitor':
        return <MonitorWorkspace />;
      case 'learning':
        return <LearningWorkspace />;
      case 'library':
        return <LibraryWorkspace />;
      case 'settings':
        return <SettingsWorkspace />;
      default:
        return <HomeWorkspace />;
    }
  };

  const canvasBg =
    preferences.theme === 'high-contrast'
      ? 'bg-white text-[#1A120E]'
      : 'bg-[#FFFBF5] dark:bg-[#171210] text-[#1F1612] dark:text-[#FFF7ED]';

  if (routeView === 'landing') {
    return (
      <ErrorBoundary>
        <LandingPage
          user={user}
          onEnterApp={handleEnterApp}
          onOpenLogin={handleOpenLogin}
          onLogout={handleLogout}
        />
      </ErrorBoundary>
    );
  }

  if (routeView === 'login' || !user) {
    return (
      <ErrorBoundary>
        <LoginPage
          initialMode={loginMode}
          redirectMessage={loginRedirectMessage}
          onAuthSuccess={handleAuthSuccess}
          onBackToLanding={() => {
            setLoginRedirectMessage(null);
            setRouteView('landing');
          }}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className={`h-screen w-screen overflow-hidden flex ${canvasBg}`}>
        <Sidebar mobileOpen={mobileMenuOpen} onCloseMobile={() => setMobileMenuOpen(false)} />

        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
          <TopToolbar
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            user={user}
            onNavigateLanding={handleNavigateLanding}
            onLogout={handleLogout}
          />

          <div className="flex-1 flex min-h-0 overflow-hidden">
            <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
              <div className="max-w-[1360px] mx-auto pb-10">{renderWorkspace()}</div>
            </main>

            <RightInspector />
          </div>
        </div>

        <CommandPalette />
      </div>
    </ErrorBoundary>
  );
}

