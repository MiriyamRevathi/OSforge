import React, { useState } from 'react';
import {
  ArrowRight,
  Cpu,
  FolderTree,
  GraduationCap,
  HardDrive,
  Layers,
  MemoryStick,
  Network,
  Sliders,
  Terminal,
  TerminalSquare,
  Workflow,
} from 'lucide-react';
import { WorkspaceId } from '../engine/types';
import { AuthUser } from '../storage/localAuth';

interface LandingPageProps {
  user: AuthUser | null;
  onEnterApp: (targetWorkspace?: WorkspaceId) => void;
  onOpenLogin: (mode?: 'login' | 'signup') => void;
  onLogout: () => void;
}

const HERO_IMAGE = '/src/assets/images/hero_osforge_workstation_1795674396448.jpg';
const KERNEL_IMAGE = '/src/assets/images/lab_kernel_architecture_1795674398442.jpg';

const WORKSPACE_SHOWCASE: {
  id: WorkspaceId;
  index: string;
  title: string;
  summary: string;
  metric: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'designer',
    index: '01',
    title: 'OS Project Designer',
    summary: 'Configure CPU architecture, word size, RAM, page size, devices, and kernel layout with real-time validation.',
    metric: '4 Kernel Models · 4 ISA Profiles',
    icon: Sliders,
  },
  {
    id: 'kernel',
    index: '02',
    title: 'Kernel Architecture Lab',
    summary: 'Inspect Ring 0 and Ring 3 boundaries, toggle kernel subsystems, and trace dependency failures live.',
    metric: '10 Subsystems · Dependency Graph',
    icon: Layers,
  },
  {
    id: 'processes',
    index: '03',
    title: 'Process Management Lab',
    summary: 'Spawn, clone, suspend, resume, and inspect Process Control Blocks across a live finite-state machine.',
    metric: '6 Process States · Live Process Tree',
    icon: Workflow,
  },
  {
    id: 'scheduler',
    index: '04',
    title: 'CPU Scheduling Simulator',
    summary: 'Compare FCFS, SJF, SRTF, Round Robin, Priority, MLQ, and MLFQ with interactive Gantt timelines.',
    metric: '8 Algorithms · Web Worker Benchmark',
    icon: Cpu,
  },
  {
    id: 'memory',
    index: '05',
    title: 'Memory Management & MMU',
    summary: 'Walk virtual-to-physical address translation through 2-level page tables, TLB caches, and segmentation.',
    metric: 'FIFO · LRU · LFU · Optimal Paging',
    icon: MemoryStick,
  },
  {
    id: 'filesystem',
    index: '06',
    title: 'Virtual Filesystem & Disk',
    summary: 'Inspect contiguous, linked, and indexed block allocation alongside six disk head scheduling algorithms.',
    metric: 'POSIX rwx · 6 Disk Schedulers',
    icon: FolderTree,
  },
  {
    id: 'ipc',
    index: '07',
    title: 'IPC, Mutexes & Deadlocks',
    summary: 'Simulate pipes, shared memory, race conditions, cycle detection graphs, and Banker’s safe-state checks.',
    metric: 'RAG Cycles · Banker’s Algorithm',
    icon: Network,
  },
  {
    id: 'terminal',
    index: '08',
    title: 'Virtual OS Terminal & Syscalls',
    summary: 'Execute shell commands directly against the virtual filesystem and trace Ring 3 to Ring 0 trap transitions.',
    metric: 'Live VFS Shell · 6 Syscall Groups',
    icon: Terminal,
  },
];

const ARCHITECTURE_COMPARE = [
  {
    model: 'Monolithic Kernel',
    isolation: 'Shared Ring 0 address space',
    ipcCost: 'Low direct call overhead',
    faultDomain: 'Single driver fault impacts kernel',
    idealFor: 'High-throughput workstations & servers',
  },
  {
    model: 'Microkernel',
    isolation: 'Drivers & VFS isolated in Ring 3',
    ipcCost: 'Higher message-passing latency',
    faultDomain: 'Faulty driver restarts safely in user space',
    idealFor: 'Safety-critical & embedded systems',
  },
  {
    model: 'Hybrid Kernel',
    isolation: 'Core services in Ring 0, modular extensions',
    ipcCost: 'Balanced trap & dispatch latency',
    faultDomain: 'Selective subsystem isolation',
    idealFor: 'General-purpose desktop operating systems',
  },
  {
    model: 'Modular Kernel',
    isolation: 'Dynamically loadable kernel modules',
    ipcCost: 'Near-native function dispatch',
    faultDomain: 'Hot-swappable drivers with strict ABI checks',
    idealFor: 'Configurable Linux-inspired architectures',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  user,
  onEnterApp,
  onOpenLogin,
  onLogout,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [kernelImgFailed, setKernelImgFailed] = useState(false);
  const [previewAlgo, setPreviewAlgo] = useState<'rr' | 'srtf' | 'fcfs'>('rr');

  const previewTracks: Record<
    'rr' | 'srtf' | 'fcfs',
    { label: string; avgWait: string; ctxSwitches: string; segments: { pid: string; width: string; color: string }[] }
  > = {
    rr: {
      label: 'Round Robin (Quantum = 2)',
      avgWait: '4.50 ticks',
      ctxSwitches: '6 switches',
      segments: [
        { pid: 'P1', width: '16%', color: 'bg-orange-600' },
        { pid: 'P2', width: '16%', color: 'bg-rose-600' },
        { pid: 'P3', width: '14%', color: 'bg-amber-600' },
        { pid: 'P1', width: '16%', color: 'bg-orange-600' },
        { pid: 'P2', width: '14%', color: 'bg-rose-600' },
        { pid: 'P4', width: '24%', color: 'bg-emerald-600' },
      ],
    },
    srtf: {
      label: 'Shortest Remaining Time First',
      avgWait: '3.00 ticks',
      ctxSwitches: '4 switches',
      segments: [
        { pid: 'P1', width: '12%', color: 'bg-orange-600' },
        { pid: 'P3', width: '16%', color: 'bg-amber-600' },
        { pid: 'P2', width: '24%', color: 'bg-rose-600' },
        { pid: 'P1', width: '24%', color: 'bg-orange-600' },
        { pid: 'P4', width: '24%', color: 'bg-emerald-600' },
      ],
    },
    fcfs: {
      label: 'First Come First Served',
      avgWait: '5.75 ticks',
      ctxSwitches: '3 switches',
      segments: [
        { pid: 'P1', width: '34%', color: 'bg-orange-600' },
        { pid: 'P2', width: '26%', color: 'bg-rose-600' },
        { pid: 'P3', width: '16%', color: 'bg-amber-600' },
        { pid: 'P4', width: '24%', color: 'bg-emerald-600' },
      ],
    },
  };

  const activePreview = previewTracks[previewAlgo];

  return (
    <div className="min-h-screen bg-[#FFFBF5] dark:bg-[#171210] text-[#1F1612] dark:text-[#FFF7ED]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#FFFBF5]/95 dark:bg-[#171210]/95 backdrop-blur-sm border-b border-[#F2DFCE] dark:border-[#3D302A]">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#1F1612] dark:text-[#FFF7ED] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-orange-600 rounded"
          >
            OSForge
          </a>

          {/* Zone 2: 4 single-line navigation links */}
          <nav
            aria-label="Primary landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C473C] dark:text-[#E7D2C3]"
          >
            <a
              href="#capabilities"
              className="hover:text-[#1F1612] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#architecture"
              className="hover:text-[#1F1612] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#workspaces"
              className="hover:text-[#1F1612] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Workspaces
            </a>
            <a
              href="#curriculum"
              className="hover:text-[#1F1612] dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Curriculum
            </a>
          </nav>

          {/* Zone 3: Single primary CTA button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onEnterApp('home')}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              {user ? 'Open Workstation' : 'Open Simulator'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Section 1: Hero Proposition */}
        <section className="max-w-[1200px] mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Left Copy Column */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#856B5E] dark:text-[#B89D8B] mb-4">
                <span>Interactive Operating System Laboratory</span>
                <span aria-hidden="true">·</span>
                <span>17 Engineering Workspaces</span>
                <span aria-hidden="true">·</span>
                <span>Runs Locally in Your Browser</span>
              </div>

              <h1
                className="font-display font-bold tracking-tight text-[#1F1612] dark:text-[#FFF7ED] leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
              >
                Design, simulate, and inspect operating systems from silicon to shell.
              </h1>

              <p className="mt-5 text-base sm:text-[17px] leading-relaxed text-[#5C473C] dark:text-[#E7D2C3] max-w-[58ch]">
                Configure virtual hardware profiles, step through CPU scheduling algorithms, trace
                virtual-to-physical memory translations, and test kernel isolation rules in a
                deterministic browser simulator built for students, educators, and systems engineers.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onEnterApp('home')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                >
                  <span>{user ? 'Continue to Workstation' : 'Start Building an OS'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                {user ? (
                  <div className="flex items-center gap-3 text-sm text-[#5C473C] dark:text-[#E7D2C3]">
                    <span>
                      Signed in as <strong className="font-semibold text-[#1F1612] dark:text-white">{user.name}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="text-rose-600 dark:text-rose-400 hover:underline font-medium whitespace-nowrap"
                    >
                      Sign out
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenLogin('signup')}
                    className="px-4 py-3 text-sm font-semibold text-[#1F1612] dark:text-[#FFF7ED] hover:text-orange-700 dark:hover:text-orange-300 underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
                  >
                    Create local account
                  </button>
                )}
              </div>

              {!user && (
                <p className="mt-4 text-xs text-[#856B5E] dark:text-[#B89D8B]">
                  Sign in is required before opening the workstation so your OS projects, simulation
                  snapshots, and lab progress persist to your profile.
                </p>
              )}
            </div>

            {/* Right Dominant Visual Anchor */}
            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] sm:min-h-[340px] rounded-2xl overflow-hidden border border-[#F2DFCE] dark:border-[#3D302A] bg-[#FFF3E6] dark:bg-[#221B18] relative">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Isometric hardware diagram of a silicon microprocessor core surrounded by modular hardware rings and copper traces"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover lg:h-full"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#FFF3E6] to-[#FFE4CC] dark:from-[#2E241F] dark:to-[#221B18]">
                    <Cpu className="w-12 h-12 text-orange-600 mb-3" />
                    <div className="font-display font-bold text-lg text-[#1F1612] dark:text-[#FFF7ED]">
                      OSForge Virtual Hardware Core
                    </div>
                    <p className="text-sm text-[#5C473C] dark:text-[#E7D2C3] mt-1">
                      Multi-core CPU, MMU, Interrupt Controller & Virtual Bus
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width 4-column quantitative proof strip below hero split */}
          <div className="mt-12 pt-8 border-t border-[#F2DFCE] dark:border-[#3D302A] grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="font-display text-3xl font-bold tabular-nums text-[#1F1612] dark:text-[#FFF7ED]">
                17
              </div>
              <div className="mt-1 text-sm font-medium text-[#5C473C] dark:text-[#E7D2C3]">
                Integrated OS Labs
              </div>
              <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
                Kernel, scheduler, MMU, VFS, IPC & shell
              </div>
            </div>
            <div>
              <div className="font-display text-3xl font-bold tabular-nums text-orange-600 dark:text-orange-400">
                8
              </div>
              <div className="mt-1 text-sm font-medium text-[#5C473C] dark:text-[#E7D2C3]">
                CPU Scheduling Engines
              </div>
              <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
                FCFS, SJF, SRTF, RR, Priority, MLQ & MLFQ
              </div>
            </div>
            <div>
              <div className="font-display text-3xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                6
              </div>
              <div className="mt-1 text-sm font-medium text-[#5C473C] dark:text-[#E7D2C3]">
                Disk & Syscall Suites
              </div>
              <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
                SCAN/C-SCAN/LOOK head traces & POSIX traps
              </div>
            </div>
            <div>
              <div className="font-display text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                100%
              </div>
              <div className="mt-1 text-sm font-medium text-[#5C473C] dark:text-[#E7D2C3]">
                Offline Browser Execution
              </div>
              <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
                Deterministic local simulation & IndexedDB
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Core Capabilities Asymmetric Bento Grid */}
        <section
          id="capabilities"
          className="border-t border-[#F2DFCE] dark:border-[#3D302A] bg-white dark:bg-[#1D1714] py-20"
        >
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="max-w-2xl">
              <div className="text-xs font-medium text-orange-700 dark:text-orange-400 mb-2">
                Core Capabilities
              </div>
              <h2
                className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#1F1612] dark:text-[#FFF7ED]"
                style={{ textWrap: 'balance' }}
              >
                Real operating-system mechanics you can step through tick by tick.
              </h2>
              <p className="mt-3 text-base text-[#5C473C] dark:text-[#E7D2C3] leading-relaxed">
                Every chart, register dump, and page fault table is calculated directly from live
                deterministic engine state rather than static mock animations.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Large Asymmetric Card 1 (7 cols): Kernel Privilege Rings Visual */}
              <div className="lg:col-span-7 rounded-2xl border border-[#F2DFCE] dark:border-[#3D302A] bg-[#FFFBF5] dark:bg-[#221B18] overflow-hidden flex flex-col">
                <div className="p-7 pb-5">
                  <div className="text-xs font-medium text-[#856B5E] dark:text-[#B89D8B]">
                    01. Kernel & Privilege Isolation
                  </div>
                  <h3 className="mt-1.5 font-display text-xl font-bold text-[#1F1612] dark:text-[#FFF7ED]">
                    Inspect Ring 0 kernel traps and subsystem dependencies
                  </h3>
                  <p className="mt-2 text-sm text-[#5C473C] dark:text-[#E7D2C3] leading-relaxed max-w-[60ch]">
                    Switch between monolithic, microkernel, hybrid, and modular layouts. Disable
                    individual managers—such as the virtual filesystem or IPC broker—and observe
                    cascading impact across running user-space processes.
                  </p>
                  <button
                    type="button"
                    onClick={() => onEnterApp('kernel')}
                    className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-orange-700 dark:text-orange-400 hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    <span>Explore Kernel Architecture Lab</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="mt-auto h-64 sm:h-72 border-t border-[#F2DFCE] dark:border-[#3D302A] bg-[#FFF3E6] dark:bg-[#171210] overflow-hidden">
                  {!kernelImgFailed ? (
                    <img
                      src={KERNEL_IMAGE}
                      alt="Concentric hardware privilege rings showing Ring 0 kernel, Ring 1 drivers, Ring 2 I/O services, and Ring 3 application layers"
                      referrerPolicy="no-referrer"
                      onError={() => setKernelImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-sm text-[#5C473C]">
                      Ring 0 Kernel · Ring 1 Drivers · Ring 2 Services · Ring 3 Applications
                    </div>
                  )}
                </div>
              </div>

              {/* Asymmetric Card 2 (5 cols): Interactive Live Scheduler Preview */}
              <div className="lg:col-span-5 rounded-2xl border border-[#F2DFCE] dark:border-[#3D302A] bg-[#FFFBF5] dark:bg-[#221B18] p-7 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-medium text-[#856B5E] dark:text-[#B89D8B]">
                    02. Deterministic CPU Scheduling
                  </div>
                  <h3 className="mt-1.5 font-display text-xl font-bold text-[#1F1612] dark:text-[#FFF7ED]">
                    Benchmark algorithms side by side
                  </h3>
                  <p className="mt-2 text-sm text-[#5C473C] dark:text-[#E7D2C3] leading-relaxed">
                    Test how quantum sizes and preemption change average waiting time, turnaround
                    time, and context-switch overhead.
                  </p>

                  {/* Interactive algorithm switcher preview */}
                  <div className="mt-6">
                    <div
                      role="tablist"
                      aria-label="Preview scheduling algorithm"
                      className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#FFF3E6] dark:bg-[#2E241F]"
                    >
                      {(
                        [
                          { id: 'rr', label: 'Round Robin' },
                          { id: 'srtf', label: 'SRTF' },
                          { id: 'fcfs', label: 'FCFS' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={previewAlgo === tab.id}
                          onClick={() => setPreviewAlgo(tab.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                            previewAlgo === tab.id
                              ? 'bg-white dark:bg-[#171210] text-orange-700 dark:text-orange-300 shadow-xs'
                              : 'text-[#5C473C] dark:text-[#E7D2C3] hover:text-[#1F1612]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="mt-5 pt-4 border-t border-[#F2DFCE] dark:border-[#3D302A]">
                      <div className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3] mb-2">
                        {activePreview.label}
                      </div>
                      <div className="flex w-full h-9 rounded-lg overflow-hidden gap-0.5">
                        {activePreview.segments.map((seg, idx) => (
                          <div
                            key={`${seg.pid}-${idx}`}
                            style={{ width: seg.width }}
                            className={`${seg.color} text-white text-xs font-mono font-semibold flex items-center justify-center`}
                          >
                            {seg.pid}
                          </div>
                        ))}
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <div className="text-[#856B5E] dark:text-[#B89D8B]">Avg Waiting Time</div>
                          <div className="font-mono font-semibold text-sm tabular-nums text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
                            {activePreview.avgWait}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#856B5E] dark:text-[#B89D8B]">Context Switches</div>
                          <div className="font-mono font-semibold text-sm tabular-nums text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
                            {activePreview.ctxSwitches}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#F2DFCE] dark:border-[#3D302A]">
                  <button
                    type="button"
                    onClick={() => onEnterApp('scheduler')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-orange-700 dark:text-orange-400 hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    <span>Open CPU Scheduling Simulator</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Asymmetric Row 2: Card 3 (5 cols) — Virtual Memory & MMU */}
              <div className="lg:col-span-5 rounded-2xl border border-[#F2DFCE] dark:border-[#3D302A] bg-[#FFFBF5] dark:bg-[#221B18] p-7 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-medium text-[#856B5E] dark:text-[#B89D8B]">
                    03. Virtual Memory & Address Translation
                  </div>
                  <h3 className="mt-1.5 font-display text-xl font-bold text-[#1F1612] dark:text-[#FFF7ED]">
                    Walk 2-level page tables and TLB lookups
                  </h3>
                  <p className="mt-2 text-sm text-[#5C473C] dark:text-[#E7D2C3] leading-relaxed">
                    Enter any virtual address to trace outer directory index, inner page table
                    entry, physical frame mapping, and page fault replacement across FIFO, LRU, LFU,
                    and Optimal strategies.
                  </p>
                  <div className="mt-5 font-mono text-xs bg-[#FFF3E6] dark:bg-[#171210] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 space-y-1.5 tabular-nums text-[#5C473C] dark:text-[#E7D2C3]">
                    <div className="flex justify-between">
                      <span>Virtual Address</span>
                      <span className="font-semibold text-[#1F1612] dark:text-[#FFF7ED]">0x004A_102C</span>
                    </div>
