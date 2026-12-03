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
