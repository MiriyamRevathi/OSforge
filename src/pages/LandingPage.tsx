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
