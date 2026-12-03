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
}

export interface ResourceGraphEdge {
  from: string; // e.g. "P1" or "R1"
  to: string;
  kind: 'assignment' | 'request';
}

export interface DeadlockDetectionResult {
  hasDeadlock: boolean;
  cycleNodes: string[];
  waitForEdges: { from: string; to: string; resource: string }[];
  explanation: string;
}

export interface BankersInput {
  processes: string[];
  resources: string[];
  available: number[];
  max: number[][];
  allocation: number[][];
}

export interface BankersStep {
  step: number;
  process: string;
  need: number[];
  workBefore: number[];
  workAfter: number[];
}

export interface BankersResult {
  isSafe: boolean;
  safeSequence: string[];
  need: number[][];
  steps: BankersStep[];
  explanation: string;
}

export interface ProducerConsumerState {
  bufferSize: number;
  buffer: string[];
  synchronized: boolean;
  producedCount: number;
  consumedCount: number;
  raceConditionsDetected: number;
  sharedCounter: number;
  expectedCounter: number;
  log: string[];
}

export interface IpcState {
  pipes: IpcPipe[];
  messageQueues: IpcMessageQueue[];
  sharedMemory: IpcSharedMemory[];
  semaphores: IpcSemaphore[];
  mutexes: IpcMutex[];
  signals: IpcSignalLog[];
  resourceEdges: ResourceGraphEdge[];
  producerConsumer: ProducerConsumerState;
}

// --- System Calls ---

export type SyscallCategory = 'process' | 'file' | 'memory' | 'device' | 'ipc' | 'security';

export interface SyscallTransitionStep {
  phase: 'User Mode' | 'Trap / Interrupt' | 'Kernel Dispatcher' | 'Subsystem Execution' | 'Return to User';
  detail: string;
  ring: 3 | 0;
}

export interface SyscallExecutionRecord {
  id: string;
  tick: number;
  name: string;
  category: SyscallCategory;
  callerPid: number;
  callerUser: string;
  args: Record<string, string | number>;
  returnValue: number | string;
  errno: string | null;
  summary: string;
  steps: SyscallTransitionStep[];
}

// --- Devices & I/O ---

export type IoTransferMode = 'polling' | 'interrupt' | 'dma';

export interface VirtualDeviceState {
  id: string;
  name: string;
  type: 'keyboard' | 'display' | 'disk' | 'timer' | 'network' | 'generic';
  irq: number;
  enabled: boolean;
  mode: IoTransferMode;
  status: 'idle' | 'busy' | 'irq_pending' | 'error';
  bufferCapacity: number;
  buffer: string[];
  bytesTransferred: number;
  interruptCount: number;
  dmaActive: boolean;
  cpuCyclesSpent: number;
}

export interface InterruptEvent {
  id: string;
  tick: number;
  irq: number;
  deviceId: string;
  deviceName: string;
  mode: IoTransferMode;
  handlerAction: string;
  acknowledged: boolean;
}

// --- Security & Permissions ---

export interface SimulatedUser {
  uid: number;
  username: string;
  groups: string[];
  privilegeLevel: 'root' | 'standard' | 'restricted';
  homeDir: string;
}

export interface SecurityAuditEntry {
  id: string;
  tick: number;
  user: string;
  ring: 0 | 3;
  action: string;
  target: string;
  allowed: boolean;
  reason: string;
}

export interface SecurityState {
  currentUser: string;
  currentRing: 0 | 3;
  users: SimulatedUser[];
  auditLog: SecurityAuditEntry[];
}

// --- Metrics & Telemetry ---

export interface MetricsSample {
  tick: number;
  cpuUtilization: number;
  coreLoads: number[];
  runningCount: number;
  readyCount: number;
  waitingCount: number;
  terminatedCount: number;
  memoryUsedPercent: number;
  pageFaults: number;
  tlbHitRate: number;
  diskUsedPercent: number;
  ioOperations: number;
  contextSwitches: number;
}

// --- Simulation Events (Discriminated Union) ---

export type SimulationEvent =
  | { id: string; tick: number; type: 'PROCESS_STATE'; pid: number; message: string }
  | { id: string; tick: number; type: 'CONTEXT_SWITCH'; fromPid: number | null; toPid: number | null; message: string }
  | { id: string; tick: number; type: 'MEMORY_EVENT'; pid: number | null; pageFault: boolean; message: string }
  | { id: string; tick: number; type: 'FS_EVENT'; path: string; message: string }
  | { id: string; tick: number; type: 'IPC_EVENT'; primitive: string; message: string }
  | { id: string; tick: number; type: 'IRQ_EVENT'; irq: number; deviceName: string; message: string }
  | { id: string; tick: number; type: 'SYSCALL_EVENT'; syscall: string; message: string }
  | { id: string; tick: number; type: 'SECURITY_EVENT'; allowed: boolean; message: string };

// --- Persistence & Learning ---

export interface SavedExperiment {
  id: string;
  projectId: string;
  name: string;
  lab: WorkspaceId;
  createdAt: number;
  notes: string;
  payload: Record<string, unknown>;
}

export interface SimulationSnapshot {
  id: string;
  projectId: string;
  label: string;
  tick: number;
  createdAt: number;
  processCount: number;
  memoryUsedPercent: number;
  stateJson: string;
}

export interface LearningProgress {
  completedChallenges: string[];
  completedLessons: string[];
  quizAnswers: Record<string, number>;
  updatedAt: number;
}

export interface UserPreferences {
  theme: 'vibrant' | 'high-contrast' | 'dark';
  simulationSpeedMs: number;
  autoSave: boolean;
  showInspectorByDefault: boolean;
  terminalFontSize: 'sm' | 'md' | 'lg';
  defaultCpuCores: number;
  defaultRamMB: number;
}

export interface SimulationState {
  tick: number;
  running: boolean;
  nextPid: number;
  processes: VirtualProcess[];
  processHistory: ProcessHistoryEvent[];
  memory: MemoryState;
  vfs: VfsState;
  ipc: IpcState;
  devices: VirtualDeviceState[];
  interrupts: InterruptEvent[];
  syscalls: SyscallExecutionRecord[];
  security: SecurityState;
  events: SimulationEvent[];
  metricsHistory: MetricsSample[];
  totalContextSwitches: number;
  totalIoOperations: number;
  currentWorkingDir: string;
}
