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
