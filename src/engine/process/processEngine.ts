import {
  ProcessHistoryEvent,
  ProcessState,
  VirtualProcess,
} from '../types';

export const PROCESS_PALETTE = [
  '#EA580C', // orange-600
  '#E11D48', // rose-600
  '#059669', // emerald-600
  '#D97706', // amber-600
  '#DB2777', // pink-600
  '#65A30D', // lime-600
  '#C026D3', // fuchsia-600
  '#DC2626', // red-600
];

export const VALID_TRANSITIONS: Record<ProcessState, ProcessState[]> = {
  New: ['Ready', 'Terminated'],
  Ready: ['Running', 'Suspended', 'Terminated'],
  Running: ['Ready', 'Waiting', 'Suspended', 'Terminated'],
  Waiting: ['Ready', 'Suspended', 'Terminated'],
  Suspended: ['Ready', 'Terminated'],
  Terminated: [],
};

export function canTransition(from: ProcessState, to: ProcessState): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}

export interface CreateProcessParams {
  pid: number;
  ppid: number;
  name: string;
  owner?: string;
  priority?: number;
  arrivalTime?: number;
  cpuBurst: number;
  ioBurst?: number;
  memoryKB?: number;
  initialState?: ProcessState;
}

export function createVirtualProcess(params: CreateProcessParams): VirtualProcess {
  const cpuBurst = Math.max(1, Math.floor(params.cpuBurst));
  const ioBurst = Math.max(0, Math.floor(params.ioBurst ?? 0));
  const priority = Math.min(10, Math.max(1, Math.floor(params.priority ?? 5)));
  const memoryKB = Math.max(16, Math.floor(params.memoryKB ?? 128));

  return {
    pid: params.pid,
    ppid: params.ppid,
    name: params.name.trim() || `proc_${params.pid}`,
    owner: params.owner ?? 'engineer',
    state: params.initialState ?? 'New',
    priority,
    arrivalTime: Math.max(0, Math.floor(params.arrivalTime ?? 0)),
    cpuBurst,
    remainingBurst: cpuBurst,
    ioBurst,
    ioRemaining: ioBurst,
    memoryKB,
    coreId: null,
    queueLevel: priority <= 3 ? 0 : priority <= 6 ? 1 : 2,
    startTime: null,
    completionTime: null,
    waitingTicks: 0,
    contextSwitches: 0,
    registers: {
      pc: 0x00400000 + params.pid * 0x100,
      sp: 0x7fff0000 - params.pid * 0x400,
      acc: 0,
      flags: 'ZF=0 CF=0 IF=1',
    },
    openFds: [0, 1, 2],
    color: PROCESS_PALETTE[(params.pid - 1) % PROCESS_PALETTE.length],
  };
}

export function cloneVirtualProcess(
  parent: VirtualProcess,
  newPid: number,
  tick: number
): { process: VirtualProcess; event: ProcessHistoryEvent } {
  const child: VirtualProcess = {
    ...parent,
    pid: newPid,
    ppid: parent.pid,
    name: `${parent.name}_fork_${newPid}`,
    state: 'Ready',
    arrivalTime: tick,
    remainingBurst: Math.max(1, parent.remainingBurst),
    coreId: null,
    startTime: null,
    completionTime: null,
    waitingTicks: 0,
    contextSwitches: 0,
    registers: {
      ...parent.registers,
      acc: 0, // fork() returns 0 to child
    },
    openFds: [...parent.openFds],
    color: PROCESS_PALETTE[(newPid - 1) % PROCESS_PALETTE.length],
  };

  return {
    process: child,
    event: {
      id: `ph-${tick}-${newPid}-clone`,
      tick,
      pid: newPid,
      processName: child.name,
      fromState: null,
      toState: 'Ready',
      reason: `Cloned from PID ${parent.pid} (${parent.name})`,
    },
  };
}

export function transitionProcessState(
  process: VirtualProcess,
  targetState: ProcessState,
  tick: number,
  reason: string
): { process: VirtualProcess; event: ProcessHistoryEvent | null; error?: string } {
  if (process.state === targetState) {
    return { process, event: null };
  }
  if (!canTransition(process.state, targetState)) {
    return {
      process,
      event: null,
      error: `Invalid transition from ${process.state} to ${targetState} for PID ${process.pid}`,
    };
  }

  const next: VirtualProcess = {
    ...process,
    state: targetState,
    coreId: targetState === 'Running' ? (process.coreId ?? 0) : null,
    startTime: targetState === 'Running' && process.startTime === null ? tick : process.startTime,
    completionTime: targetState === 'Terminated' ? tick : process.completionTime,
    contextSwitches:
      (process.state === 'Running' && targetState !== 'Running') ||
      (process.state !== 'Running' && targetState === 'Running')
        ? process.contextSwitches + 1
        : process.contextSwitches,
  };

  const event: ProcessHistoryEvent = {
    id: `ph-${tick}-${process.pid}-${process.state}-${targetState}-${Math.abs(reason.length)}`,
    tick,
    pid: process.pid,
    processName: process.name,
    fromState: process.state,
    toState: targetState,
    reason,
  };

  return { process: next, event };
}

export interface ProcessTreeNode {
  process: VirtualProcess;
  children: ProcessTreeNode[];
}

export function buildProcessTree(processes: VirtualProcess[]): ProcessTreeNode[] {
  const byPid = new Map<number, ProcessTreeNode>();
  for (const p of processes) {
    byPid.set(p.pid, { process: p, children: [] });
  }
  const roots: ProcessTreeNode[] = [];
  for (const p of processes) {
    const node = byPid.get(p.pid)!;
    const parent = byPid.get(p.ppid);
    if (parent && p.ppid !== p.pid) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function createInitialProcesses(): VirtualProcess[] {
  return [
    createVirtualProcess({
      pid: 1,
      ppid: 0,
      name: 'init',
      owner: 'root',
      priority: 1,
      arrivalTime: 0,
      cpuBurst: 12,
      ioBurst: 0,
      memoryKB: 256,
      initialState: 'Ready',
    }),
    createVirtualProcess({
      pid: 2,
      ppid: 1,
      name: 'vfs_daemon',
      owner: 'root',
      priority: 2,
      arrivalTime: 0,
      cpuBurst: 8,
      ioBurst: 2,
      memoryKB: 384,
      initialState: 'Ready',
    }),
    createVirtualProcess({
      pid: 3,
      ppid: 1,
      name: 'shell_tty0',
      owner: 'engineer',
      priority: 4,
      arrivalTime: 1,
      cpuBurst: 6,
      ioBurst: 2,
      memoryKB: 192,
      initialState: 'Ready',
    }),
    createVirtualProcess({
      pid: 4,
      ppid: 3,
      name: 'compiler_job',
      owner: 'engineer',
      priority: 5,
      arrivalTime: 2,
      cpuBurst: 10,
      ioBurst: 1,
      memoryKB: 512,
      initialState: 'New',
    }),
  ];
}
