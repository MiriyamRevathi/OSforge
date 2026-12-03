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
  dirty: boolean;
}

export interface PageTableEntry {
  vpn: number;
  l1Index: number;
  l2Index: number;
  frameIndex: number | null;
  present: boolean;
  referenced: boolean;
  dirty: boolean;
  permissions: 'r--' | 'rw-' | 'r-x';
}

export interface SegmentEntry {
  id: number;
  name: 'code' | 'data' | 'heap' | 'stack';
  base: number;
  limit: number;
  permissions: 'r-x' | 'rw-' | 'r--';
}

export interface TLBEntry {
  pid: number;
  vpn: number;
  frameIndex: number;
  lastUsedTick: number;
}

export interface MemoryProcessMap {
  pid: number;
  processName: string;
  allocatedKB: number;
  pageTable: PageTableEntry[];
  segments: SegmentEntry[];
}

export interface AddressTranslationStep {
  step: number;
  label: string;
  detail: string;
  status: 'info' | 'hit' | 'miss' | 'fault' | 'success';
}

export interface AddressTranslationResult {
  virtualAddress: number;
  virtualAddressHex: string;
  vpn: number;
  l1Index: number;
  l2Index: number;
  offset: number;
  tlbHit: boolean;
  pageFault: boolean;
  evictedFrame?: { frameIndex: number; previousVpn: number; previousPid: number | null };
  physicalFrame: number;
  physicalAddress: number;
  physicalAddressHex: string;
  steps: AddressTranslationStep[];
}

export interface PageReplacementStep {
  step: number;
  page: number;
  hit: boolean;
  evictedPage: number | null;
  framesSnapshot: (number | null)[];
  pointerIndex?: number;
}

export interface PageReplacementResult {
  algorithm: PageReplacementAlgorithm;
  frameCount: number;
  referenceString: number[];
  hits: number;
  faults: number;
  hitRate: number;
  faultRate: number;
  steps: PageReplacementStep[];
}

export interface MemoryState {
  totalFrames: number;
  pageSizeBytes: number;
  frames: PhysicalFrame[];
  processMaps: Record<number, MemoryProcessMap>;
  tlb: TLBEntry[];
  tlbCapacity: number;
  tlbHits: number;
  tlbMisses: number;
  pageFaults: number;
  accessCount: number;
  clockHand: number;
  fifoOrder: number[];
  replacementAlgorithm: PageReplacementAlgorithm;
}

// --- Virtual Filesystem ---

export type VfsNodeType = 'file' | 'directory';

export interface FilePermissions {
  owner: { read: boolean; write: boolean; execute: boolean };
  group: { read: boolean; write: boolean; execute: boolean };
  other: { read: boolean; write: boolean; execute: boolean };
}

export interface VfsNode {
  inode: number;
  name: string;
  type: VfsNodeType;
  parentInode: number | null;
  children: number[]; // child inodes for directories
  content: string;
  sizeBytes: number;
  owner: string;
  group: string;
  permissions: FilePermissions;
  createdAt: number;
  modifiedAt: number;
  blocks: number[];
  indexBlock: number | null;
}

export interface FileDescriptor {
  fd: number;
  pid: number;
  inode: number;
  path: string;
  mode: 'r' | 'w' | 'rw';
  offset: number;
  state: 'open' | 'closed';
}

export interface DiskBlock {
  index: number;
  inode: number | null;
  fileName: string | null;
  role: 'free' | 'data' | 'index' | 'system';
  nextBlock: number | null;
}

export interface VfsState {
  rootInode: number;
  nextInode: number;
  nextFd: number;
  blockSizeBytes: number;
  totalBlocks: number;
  allocationMethod: FilesystemAllocationMethod;
  nodes: Record<number, VfsNode>;
  blocks: DiskBlock[];
  fileDescriptors: FileDescriptor[];
  mountPoint: string;
}

// --- Disk Scheduling ---

export interface DiskScheduleStep {
  step: number;
  fromCylinder: number;
  toCylinder: number;
  seekDistance: number;
  cumulativeSeek: number;
}

export interface DiskScheduleResult {
  algorithm: DiskSchedulingAlgorithm;
  initialHead: number;
  maxCylinder: number;
  direction: 'up' | 'down';
  sequence: number[];
  steps: DiskScheduleStep[];
  totalSeekDistance: number;
  averageSeekDistance: number;
}

// --- IPC & Synchronization ---

export interface IpcPipe {
  id: string;
  name: string;
  writerPid: number;
  readerPid: number;
  capacity: number;
  buffer: string[];
}

export interface IpcMessage {
  id: string;
  senderPid: number;
  type: string;
  payload: string;
  timestamp: number;
}

export interface IpcMessageQueue {
  id: string;
  name: string;
  maxMessages: number;
  messages: IpcMessage[];
}

export interface IpcSharedMemory {
  id: string;
  name: string;
  sizeBytes: number;
  attachedPids: number[];
  data: Record<string, string>;
}

export interface IpcSemaphore {
  id: string;
  name: string;
  value: number;
  maxValue: number;
  waitingPids: number[];
}

export interface IpcMutex {
  id: string;
  name: string;
  locked: boolean;
  ownerPid: number | null;
  waitingPids: number[];
}

export interface IpcSignalLog {
  id: string;
  tick: number;
  fromPid: number;
  toPid: number;
  signal: 'SIGTERM' | 'SIGSTOP' | 'SIGCONT' | 'SIGUSR1' | 'SIGKILL';
  handled: boolean;
  effect: string;
