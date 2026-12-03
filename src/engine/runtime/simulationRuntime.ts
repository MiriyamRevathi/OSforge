import {
  DeviceHardwareConfig,
  OSProject,
  OSProjectConfig,
  SimulationEvent,
  SimulationState,
  ValidationIssue,
} from '../types';
import { createInitialProcesses, transitionProcessState } from '../process/processEngine';
import { allocateProcessMemory, createInitialMemoryState, deallocateProcessMemory } from '../memory/memoryEngine';
import { createInitialVfsState } from '../filesystem/vfsEngine';
import { createInitialIpcState } from '../ipc/ipcEngine';
import { createInitialDevices } from '../devices/deviceEngine';
import { createInitialSecurityState } from '../security/securityEngine';
import { computeMetricsSample } from '../metrics/metricsEngine';

export const DEFAULT_DEVICES: DeviceHardwareConfig[] = [
  { id: 'dev-timer', name: 'Programmable Interval Timer', type: 'timer', enabled: true, irq: 0, dmaSupported: false },
  { id: 'dev-kbd', name: 'Virtual PS/2 Keyboard', type: 'keyboard', enabled: true, irq: 1, dmaSupported: false },
  { id: 'dev-disk', name: 'NVMe Virtual Block Disk', type: 'disk', enabled: true, irq: 14, dmaSupported: true },
  { id: 'dev-display', name: 'Framebuffer Display Controller', type: 'display', enabled: true, irq: 9, dmaSupported: true },
  { id: 'dev-net', name: 'VirtIO Network Adapter', type: 'network', enabled: true, irq: 11, dmaSupported: true },
  { id: 'dev-gpio', name: 'Generic Serial I/O Port', type: 'generic', enabled: true, irq: 4, dmaSupported: false },
];

export interface ProjectTemplate {
  id: string;
  name: string;
  tagline: string;
  description: string;
  config: OSProjectConfig;
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'unix-workstation',
    name: 'AetherIX Workstation',
    tagline: '64-bit Monolithic · Round Robin · Indexed VFS',
    description:
      'Balanced 64-bit x86-inspired monolithic OS designed for general-purpose multitasking, paging with LRU replacement, and indexed disk allocation.',
    config: {
      kernelArchitecture: 'monolithic',
      cpuArchitecture: 'x86',
      wordSize: 64,
      endianness: 'little',
      cpuCores: 4,
      ramSizeMB: 256,
      diskCapacityMB: 1024,
      pageSizeKB: 4,
      maxProcesses: 64,
      defaultScheduler: 'rr',
      timeQuantum: 2,
      filesystemType: 'ext-like',
      allocationMethod: 'indexed',
      pageReplacement: 'lru',
      tlbEntries: 4,
      devices: DEFAULT_DEVICES,
    },
  },
  {
    id: 'microkernel-rtos',
    name: 'Helios Microkernel',
    tagline: '32-bit Microkernel · Preemptive Priority · RISC-V',
    description:
      'High-isolation microkernel running filesystem and device drivers in user space, tuned for predictable real-time priority preemption.',
    config: {
      kernelArchitecture: 'microkernel',
      cpuArchitecture: 'riscv',
      wordSize: 32,
      endianness: 'little',
      cpuCores: 2,
      ramSizeMB: 64,
      diskCapacityMB: 256,
      pageSizeKB: 4,
      maxProcesses: 32,
      defaultScheduler: 'priority_p',
      timeQuantum: 2,
      filesystemType: 'osfs-simple',
      allocationMethod: 'linked',
      pageReplacement: 'clock',
      tlbEntries: 4,
      devices: DEFAULT_DEVICES,
    },
  },
  {
    id: 'hybrid-desktop',
    name: 'Vespera Hybrid OS',
    tagline: '64-bit Hybrid · MLFQ · ARM-Inspired',
    description:
      'Modern ARM-inspired hybrid kernel combining low-latency in-kernel scheduling with isolated user-space device servers and MLFQ scheduling.',
    config: {
      kernelArchitecture: 'hybrid',
      cpuArchitecture: 'arm',
      wordSize: 64,
      endianness: 'little',
      cpuCores: 8,
      ramSizeMB: 512,
      diskCapacityMB: 2048,
      pageSizeKB: 4,
      maxProcesses: 128,
      defaultScheduler: 'mlfq',
      timeQuantum: 2,
      filesystemType: 'ext-like',
      allocationMethod: 'indexed',
      pageReplacement: 'lru',
      tlbEntries: 8,
      devices: DEFAULT_DEVICES,
    },
  },
  {
    id: 'embedded-16',
    name: 'NanoCore 16',
    tagline: '16-bit Modular · FCFS · Contiguous VFS',
    description:
      'Minimal resource-constrained 16-bit educational architecture for observing FIFO replacement and contiguous disk fragmentation.',
    config: {
      kernelArchitecture: 'modular',
      cpuArchitecture: 'generic',
      wordSize: 16,
      endianness: 'big',
      cpuCores: 1,
      ramSizeMB: 16,
      diskCapacityMB: 64,
      pageSizeKB: 2,
      maxProcesses: 16,
      defaultScheduler: 'fcfs',
      timeQuantum: 4,
      filesystemType: 'fat-like',
      allocationMethod: 'contiguous',
      pageReplacement: 'fifo',
      tlbEntries: 2,
      devices: DEFAULT_DEVICES.map((d) => ({ ...d, enabled: d.type !== 'network' })),
    },
  },
];

export function createProjectFromTemplate(template: ProjectTemplate, customName?: string): OSProject {
  const now = Date.now();
  return {
    id: `proj-${now}-${Math.floor(Math.random() * 10000)}`,
    name: customName?.trim() || template.name,
    description: template.description,
    createdAt: now,
    updatedAt: now,
    templateId: template.id,
    config: {
      ...template.config,
      devices: template.config.devices.map((d) => ({ ...d })),
    },
    disabledKernelComponents: [],
  };
}

export function validateProjectConfig(name: string, config: OSProjectConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!name.trim()) {
    issues.push({ field: 'name', severity: 'error', message: 'OS project name cannot be empty.' });
  }
  if (config.cpuCores < 1 || config.cpuCores > 16) {
    issues.push({ field: 'cpuCores', severity: 'error', message: 'CPU cores must be between 1 and 16.' });
  }
  if (config.ramSizeMB < 4 || config.ramSizeMB > 65536) {
    issues.push({ field: 'ramSizeMB', severity: 'error', message: 'RAM size must be between 4 MB and 65,536 MB.' });
  }
  if (config.wordSize === 16 && config.ramSizeMB > 64) {
    issues.push({
      field: 'ramSizeMB',
      severity: 'warning',
      message: '16-bit architectures normally address limited memory; segmented banking is assumed above 64 MB.',
    });
  }
  if (config.diskCapacityMB < 16) {
    issues.push({ field: 'diskCapacityMB', severity: 'error', message: 'Virtual disk capacity must be at least 16 MB.' });
  }
  if (![1, 2, 4, 8, 16, 64].includes(config.pageSizeKB)) {
    issues.push({ field: 'pageSizeKB', severity: 'error', message: 'Page size must be a power of two (1, 2, 4, 8, 16, or 64 KB).' });
  }
  if (config.maxProcesses < 4 || config.maxProcesses > 512) {
    issues.push({ field: 'maxProcesses', severity: 'error', message: 'Process limit must be between 4 and 512.' });
  }
  if (config.timeQuantum < 1 || config.timeQuantum > 32) {
    issues.push({ field: 'timeQuantum', severity: 'error', message: 'Time quantum must be between 1 and 32 ticks.' });
  }
  if (config.tlbEntries < 1 || config.tlbEntries > 64) {
    issues.push({ field: 'tlbEntries', severity: 'error', message: 'TLB capacity must be between 1 and 64 entries.' });
  }
  if (config.devices.every((d) => !d.enabled)) {
    issues.push({ field: 'devices', severity: 'warning', message: 'All virtual devices are disabled; no hardware IRQs will fire.' });
  }
  return issues;
}

export function createInitialSimulationState(project: OSProject): SimulationState {
  const cfg = project.config;
  const totalFrames = Math.min(64, Math.max(16, Math.round(cfg.ramSizeMB / 8)));
  let memory = createInitialMemoryState(totalFrames, cfg.pageSizeKB, cfg.tlbEntries, cfg.pageReplacement);
  const processes = createInitialProcesses();

  // Map initial Ready/New processes into physical RAM frames
  for (const p of processes) {
    const alloc = allocateProcessMemory(memory, p.pid, p.name, p.memoryKB, 0);
    memory = alloc.state;
  }

  const vfs = createInitialVfsState(cfg.allocationMethod, 64, 512);
  const ipc = createInitialIpcState();
  const devices = createInitialDevices(cfg.devices);
  const security = createInitialSecurityState();

  const initialState: SimulationState = {
    tick: 0,
    running: false,
    nextPid: processes.length + 1,
    processes,
    processHistory: [
      {
        id: 'ph-init-0',
        tick: 0,
        pid: 1,
        processName: 'init',
        fromState: null,
        toState: 'Ready',
        reason: 'Virtual kernel booted and queued initial processes.',
      },
    ],
    memory,
    vfs,
    ipc,
    devices,
    interrupts: [],
    syscalls: [],
    security,
    events: [
      {
        id: 'ev-boot-0',
        tick: 0,
        type: 'PROCESS_STATE',
        pid: 1,
        message: `Virtual OS "${project.name}" initialized (${cfg.kernelArchitecture}, ${cfg.cpuCores} core(s), ${totalFrames} RAM frames).`,
      },
    ],
    metricsHistory: [],
    totalContextSwitches: 0,
    totalIoOperations: 0,
    currentWorkingDir: '/home/engineer',
  };

  initialState.metricsHistory = [computeMetricsSample(initialState, cfg)];
  return initialState;
}

export function stepSimulationTick(
  sim: SimulationState,
  project: OSProject
): SimulationState {
  const nextTick = sim.tick + 1;
  const cfg = project.config;
  const cores = Math.max(1, cfg.cpuCores);
  const disabledSet = new Set(project.disabledKernelComponents);

  let processes = sim.processes.map((p) => ({ ...p, registers: { ...p.registers } }));
  const processHistory = [...sim.processHistory];
  const events: SimulationEvent[] = [...sim.events];
  let memory = sim.memory;
  let contextSwitches = sim.totalContextSwitches;
  let ioOps = sim.totalIoOperations;

  // 1. Admit New processes whose arrivalTime <= nextTick
  for (let i = 0; i < processes.length; i++) {
    const p = processes[i];
    if (p.state === 'New' && p.arrivalTime <= nextTick) {
      const tr = transitionProcessState(p, 'Ready', nextTick, 'Admitted to Ready queue');
      processes[i] = tr.process;
      if (tr.event) processHistory.unshift(tr.event);
      events.unshift({
        id: `ev-${nextTick}-admit-${p.pid}`,
        tick: nextTick,
        type: 'PROCESS_STATE',
        pid: p.pid,
        message: `PID ${p.pid} (${p.name}) admitted to Ready queue.`,
      });
    }
  }

  // 2. Advance Waiting processes (I/O completion)
  for (let i = 0; i < processes.length; i++) {
    const p = processes[i];
    if (p.state === 'Waiting') {
      if (p.ioRemaining <= 1) {
        const updated = { ...p, ioRemaining: 0 };
        const tr = transitionProcessState(updated, 'Ready', nextTick, 'I/O burst completed');
        processes[i] = tr.process;
        if (tr.event) processHistory.unshift(tr.event);
        ioOps++;
      } else {
        processes[i] = { ...p, ioRemaining: p.ioRemaining - 1 };
      }
    }
  }

  // 3. Advance currently Running processes
  if (!disabledSet.has('cpu_scheduler')) {
    for (let i = 0; i < processes.length; i++) {
      const p = processes[i];
      if (p.state === 'Running') {
        const nextRem = Math.max(0, p.remainingBurst - 1);
        const updated = {
          ...p,
          remainingBurst: nextRem,
          registers: {
            ...p.registers,
            pc: p.registers.pc + 4,
            acc: p.registers.acc + 1,
          },
        };

        if (nextRem === 0) {
          const tr = transitionProcessState(updated, 'Terminated', nextTick, 'CPU burst completed');
          processes[i] = tr.process;
          if (tr.event) processHistory.unshift(tr.event);
          memory = deallocateProcessMemory(memory, p.pid);
          events.unshift({
            id: `ev-${nextTick}-term-${p.pid}`,
            tick: nextTick,
            type: 'PROCESS_STATE',
            pid: p.pid,
            message: `PID ${p.pid} (${p.name}) completed execution and released memory frames.`,
          });
        } else if (p.ioBurst > 0 && p.ioRemaining > 0 && nextRem === Math.floor(p.cpuBurst / 2)) {
          const tr = transitionProcessState(updated, 'Waiting', nextTick, 'Blocked for virtual I/O burst');
          processes[i] = tr.process;
          if (tr.event) processHistory.unshift(tr.event);
          contextSwitches++;
        } else if (
          (cfg.defaultScheduler === 'rr' || cfg.defaultScheduler === 'mlfq' || cfg.defaultScheduler === 'mlq') &&
          nextTick % Math.max(1, cfg.timeQuantum) === 0
        ) {
          const tr = transitionProcessState(updated, 'Ready', nextTick, 'Time quantum expired (preempted)');
          processes[i] = tr.process;
          if (tr.event) processHistory.unshift(tr.event);
          contextSwitches++;
        } else {
          processes[i] = updated;
        }
      }
    }

    // 4. Dispatch Ready processes onto free CPU cores according to project scheduler policy
    const busyCores = new Set(
      processes.filter((p) => p.state === 'Running' && p.coreId !== null).map((p) => p.coreId as number)
    );

    const readyCandidates = processes
      .filter((p) => p.state === 'Ready')
      .sort((a, b) => {
        if (cfg.defaultScheduler === 'sjf' || cfg.defaultScheduler === 'srtf') {
          return a.remainingBurst - b.remainingBurst || a.arrivalTime - b.arrivalTime || a.pid - b.pid;
        }
        if (cfg.defaultScheduler === 'priority_np' || cfg.defaultScheduler === 'priority_p') {
          return a.priority - b.priority || a.arrivalTime - b.arrivalTime || a.pid - b.pid;
        }
        return a.arrivalTime - b.arrivalTime || a.pid - b.pid;
      });

    for (let core = 0; core < cores; core++) {
      if (busyCores.has(core)) continue;
      const nextProc = readyCandidates.shift();
      if (!nextProc) break;
      const idx = processes.findIndex((p) => p.pid === nextProc.pid);
      if (idx !== -1) {
        const withCore = { ...processes[idx], coreId: core };
        const tr = transitionProcessState(
          withCore,
          'Running',
          nextTick,
          `Dispatched onto Core #${core} (${cfg.defaultScheduler.toUpperCase()})`
        );
        processes[idx] = { ...tr.process, coreId: core };
        if (tr.event) processHistory.unshift(tr.event);
        contextSwitches++;
        events.unshift({
          id: `ev-${nextTick}-disp-${nextProc.pid}`,
          tick: nextTick,
          type: 'CONTEXT_SWITCH',
          fromPid: null,
          toPid: nextProc.pid,
          message: `Dispatched PID ${nextProc.pid} (${nextProc.name}) onto CPU Core #${core}.`,
        });
      }
    }
  }

  // Increment waiting ticks for remaining Ready processes
  for (let i = 0; i < processes.length; i++) {
    if (processes[i].state === 'Ready') {
      processes[i] = { ...processes[i], waitingTicks: processes[i].waitingTicks + 1 };
    }
  }

  // Reset transient device irq_pending status after tick acknowledgement
  const devices = sim.devices.map((d) =>
    d.status === 'irq_pending' || d.status === 'busy'
      ? { ...d, status: 'idle' as const, dmaActive: false }
      : d
  );

  const nextState: SimulationState = {
    ...sim,
    tick: nextTick,
    processes,
    processHistory: processHistory.slice(0, 120),
    memory,
    devices,
    events: events.slice(0, 120),
    totalContextSwitches: contextSwitches,
    totalIoOperations: ioOps,
  };

  const sample = computeMetricsSample(nextState, cfg);
  nextState.metricsHistory = [...sim.metricsHistory, sample].slice(-60);
  return nextState;
}
