export type WorkspaceId =
  | 'home'
  | 'designer'
  | 'kernel'
  | 'processes'
  | 'scheduler'
  | 'memory'
  | 'filesystem'
  | 'disk'
  | 'ipc'
  | 'syscalls'
  | 'devices'
  | 'terminal'
  | 'security'
  | 'monitor'
  | 'learning'
  | 'library'
  | 'settings';

export type KernelArchitecture = 'monolithic' | 'microkernel' | 'hybrid' | 'modular';
export type CpuArchitecture = 'x86' | 'arm' | 'riscv' | 'generic';
export type WordSize = 16 | 32 | 64;
export type Endianness = 'little' | 'big';

export type SchedulingAlgorithm =
  | 'fcfs'
  | 'sjf'
  | 'srtf'
  | 'rr'
  | 'priority_np'
  | 'priority_p'
  | 'mlq'
  | 'mlfq';

export type FilesystemAllocationMethod = 'contiguous' | 'linked' | 'indexed';
export type PageReplacementAlgorithm = 'fifo' | 'lru' | 'optimal' | 'clock';
export type DiskSchedulingAlgorithm = 'fcfs' | 'sstf' | 'scan' | 'cscan' | 'look' | 'clook';

export interface DeviceHardwareConfig {
  id: string;
  name: string;
  type: 'keyboard' | 'display' | 'disk' | 'timer' | 'network' | 'generic';
  enabled: boolean;
  irq: number;
  dmaSupported: boolean;
}

export interface OSProjectConfig {
  kernelArchitecture: KernelArchitecture;
  cpuArchitecture: CpuArchitecture;
  wordSize: WordSize;
  endianness: Endianness;
  cpuCores: number;
  ramSizeMB: number;
  diskCapacityMB: number;
  pageSizeKB: number;
  maxProcesses: number;
  defaultScheduler: SchedulingAlgorithm;
  timeQuantum: number;
  filesystemType: 'osfs-simple' | 'ext-like' | 'fat-like';
  allocationMethod: FilesystemAllocationMethod;
  pageReplacement: PageReplacementAlgorithm;
  tlbEntries: number;
  devices: DeviceHardwareConfig[];
}

export interface OSProject {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  templateId?: string;
  config: OSProjectConfig;
  disabledKernelComponents: KernelComponentId[];
}

export interface ValidationIssue {
  field: string;
  severity: 'error' | 'warning';
  message: string;
}

// --- Kernel Architecture ---

export type KernelComponentId =
  | 'syscall_interface'
  | 'process_manager'
  | 'memory_manager'
  | 'cpu_scheduler'
  | 'vfs'
  | 'device_drivers'
  | 'interrupt_handler'
  | 'ipc_subsystem'
  | 'security_subsystem';

export interface KernelComponentSpec {
  id: KernelComponentId;
  name: string;
  shortName: string;
  ring: 'user' | 'kernel' | 'boundary';
  description: string;
  responsibilities: string[];
  interfaces: string[];
  dependencies: KernelComponentId[];
  critical: boolean;
  inUserSpaceForMicrokernel: boolean;
  ipcOverheadMs: number;
}

// --- Process Management ---

export type ProcessState =
  | 'New'
  | 'Ready'
  | 'Running'
  | 'Waiting'
  | 'Suspended'
  | 'Terminated';

export interface ProcessRegisters {
  pc: number;
  sp: number;
  acc: number;
  flags: string;
}

export interface VirtualProcess {
  pid: number;
  ppid: number;
  name: string;
  owner: string;
  state: ProcessState;
  priority: number; // 1 (highest) to 10 (lowest)
  arrivalTime: number;
  cpuBurst: number;
  remainingBurst: number;
  ioBurst: number;
  ioRemaining: number;
  memoryKB: number;
  coreId: number | null;
  queueLevel: number;
  startTime: number | null;
  completionTime: number | null;
  waitingTicks: number;
  contextSwitches: number;
  registers: ProcessRegisters;
  openFds: number[];
  color: string;
}

export interface ProcessHistoryEvent {
  id: string;
  tick: number;
  pid: number;
  processName: string;
  fromState: ProcessState | null;
  toState: ProcessState;
  reason: string;
}

// --- CPU Scheduling ---

export interface SchedulerProcessInput {
  pid: number;
  name: string;
  arrivalTime: number;
  burstTime: number;
  priority: number; // lower number = higher priority (1..10)
  queueClass?: 'system' | 'interactive' | 'batch';
  color?: string;
}

export interface GanttSegment {
  pid: number | null; // null = idle
  name: string;
  start: number;
  end: number;
  queueLevel?: number;
  color: string;
}

export interface ProcessScheduleStat {
  pid: number;
  name: string;
  arrivalTime: number;
  burstTime: number;
  priority: number;
  startTime: number;
  completionTime: number;
  turnaroundTime: number;
  waitingTime: number;
  responseTime: number;
}

export interface SchedulerTickSnapshot {
  tick: number;
  runningPid: number | null;
  readyQueue: number[];
  waitingQueue: number[];
  completedPids: number[];
}

export interface SchedulerMetrics {
  cpuUtilization: number; // 0..100
  throughput: number; // processes per unit time
  avgWaitingTime: number;
  avgTurnaroundTime: number;
  avgResponseTime: number;
  totalTime: number;
  idleTime: number;
  contextSwitches: number;
}

export interface SchedulerSimulationResult {
  algorithm: SchedulingAlgorithm;
  timeQuantum: number;
  segments: GanttSegment[];
  processStats: ProcessScheduleStat[];
  metrics: SchedulerMetrics;
  snapshots: SchedulerTickSnapshot[];
}

// --- Memory Management ---

export interface PhysicalFrame {
  frameIndex: number;
  pid: number | null;
  processName: string | null;
  pageNumber: number | null;
  allocatedAtTick: number;
  lastAccessedTick: number;
  referenced: boolean; // for Clock / Second Chance
