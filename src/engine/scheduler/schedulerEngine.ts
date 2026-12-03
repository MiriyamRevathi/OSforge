import {
  GanttSegment,
  ProcessScheduleStat,
  SchedulerMetrics,
  SchedulerProcessInput,
  SchedulerSimulationResult,
  SchedulerTickSnapshot,
  SchedulingAlgorithm,
} from '../types';
import { PROCESS_PALETTE } from '../process/processEngine';

interface InternalProc {
  pid: number;
  name: string;
  arrivalTime: number;
  burstTime: number;
  remaining: number;
  priority: number;
  queueLevel: number;
  startTime: number | null;
  completionTime: number | null;
  color: string;
  quantumUsed: number;
}

export const SCHEDULER_LABELS: Record<SchedulingAlgorithm, string> = {
  fcfs: 'First Come First Served (FCFS)',
  sjf: 'Shortest Job First (SJF)',
  srtf: 'Shortest Remaining Time First (SRTF)',
  rr: 'Round Robin (RR)',
  priority_np: 'Priority (Non-Preemptive)',
  priority_p: 'Priority (Preemptive)',
  mlq: 'Multilevel Queue (MLQ)',
  mlfq: 'Multilevel Feedback Queue (MLFQ)',
};

export const DEFAULT_SCHEDULER_WORKLOAD: SchedulerProcessInput[] = [
  { pid: 1, name: 'init_boot', arrivalTime: 0, burstTime: 6, priority: 2, queueClass: 'system' },
  { pid: 2, name: 'ui_compositor', arrivalTime: 1, burstTime: 4, priority: 1, queueClass: 'interactive' },
  { pid: 3, name: 'cc_worker', arrivalTime: 2, burstTime: 8, priority: 4, queueClass: 'batch' },
  { pid: 4, name: 'net_poller', arrivalTime: 3, burstTime: 3, priority: 2, queueClass: 'interactive' },
  { pid: 5, name: 'log_indexer', arrivalTime: 5, burstTime: 5, priority: 5, queueClass: 'batch' },
];

export function validateSchedulerInputs(
  inputs: SchedulerProcessInput[],
  timeQuantum: number
): string[] {
  const errors: string[] = [];
  if (inputs.length === 0) {
    errors.push('At least one process is required to run CPU scheduling.');
  }
  if (!Number.isFinite(timeQuantum) || timeQuantum < 1) {
    errors.push('Time quantum must be an integer of at least 1.');
  }
  const seenPids = new Set<number>();
  for (const p of inputs) {
    if (seenPids.has(p.pid)) {
      errors.push(`Duplicate PID ${p.pid} in workload.`);
    }
    seenPids.add(p.pid);
    if (p.arrivalTime < 0 || !Number.isFinite(p.arrivalTime)) {
      errors.push(`Process ${p.name} has invalid arrival time.`);
    }
    if (p.burstTime <= 0 || !Number.isFinite(p.burstTime)) {
      errors.push(`Process ${p.name} must have CPU burst time >= 1.`);
    }
    if (p.priority < 1 || p.priority > 10) {
      errors.push(`Process ${p.name} priority must be between 1 and 10.`);
    }
  }
  return errors;
}

function queueClassToLevel(proc: SchedulerProcessInput): number {
  if (proc.queueClass === 'system') return 0;
  if (proc.queueClass === 'interactive') return 1;
  if (proc.queueClass === 'batch') return 2;
  if (proc.priority <= 2) return 0;
  if (proc.priority <= 4) return 1;
  return 2;
}

function mergeSegments(raw: GanttSegment[]): GanttSegment[] {
  if (raw.length === 0) return [];
  const merged: GanttSegment[] = [{ ...raw[0] }];
  for (let i = 1; i < raw.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = raw[i];
    if (prev.pid === curr.pid && prev.end === curr.start && prev.queueLevel === curr.queueLevel) {
      prev.end = curr.end;
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

export function runCpuScheduler(
  inputs: SchedulerProcessInput[],
  algorithm: SchedulingAlgorithm,
  timeQuantum = 2
): SchedulerSimulationResult {
  const quantum = Math.max(1, Math.floor(timeQuantum));
  if (inputs.length === 0) {
    return {
      algorithm,
      timeQuantum: quantum,
      segments: [],
      processStats: [],
      metrics: {
        cpuUtilization: 0,
        throughput: 0,
        avgWaitingTime: 0,
        avgTurnaroundTime: 0,
        avgResponseTime: 0,
        totalTime: 0,
        idleTime: 0,
        contextSwitches: 0,
      },
      snapshots: [],
    };
  }

  const procs: InternalProc[] = inputs
    .map((p, idx) => ({
      pid: p.pid,
      name: p.name,
      arrivalTime: Math.max(0, Math.floor(p.arrivalTime)),
      burstTime: Math.max(1, Math.floor(p.burstTime)),
      remaining: Math.max(1, Math.floor(p.burstTime)),
      priority: Math.min(10, Math.max(1, Math.floor(p.priority))),
      queueLevel: algorithm === 'mlfq' ? 0 : queueClassToLevel(p),
      startTime: null,
      completionTime: null,
      color: p.color ?? PROCESS_PALETTE[idx % PROCESS_PALETTE.length],
      quantumUsed: 0,
    }))
    .sort((a, b) => a.arrivalTime - b.arrivalTime || a.pid - b.pid);

  const rawSegments: GanttSegment[] = [];
  const snapshots: SchedulerTickSnapshot[] = [];

  // Queues for RR / MLQ / MLFQ
  const rrQueue: InternalProc[] = [];
  const mlQueues: InternalProc[][] = [[], [], []];
  const mlfqQuantums = [Math.max(1, quantum), Math.max(2, quantum * 2), Number.MAX_SAFE_INTEGER];

  let time = 0;
  let completed = 0;
  let current: InternalProc | null = null;
  let prevRunningPid: number | null = null;
  let contextSwitches = 0;
  let idleTime = 0;

  const arrivedSet = new Set<number>();

  const enqueueArrivals = (t: number) => {
    for (const p of procs) {
      if (p.arrivalTime <= t && !arrivedSet.has(p.pid)) {
        arrivedSet.add(p.pid);
        if (algorithm === 'rr') {
          rrQueue.push(p);
        } else if (algorithm === 'mlq' || algorithm === 'mlfq') {
          mlQueues[p.queueLevel].push(p);
        }
      }
    }
  };

  // Safety upper bound to prevent infinite loops on malformed inputs
  const maxTicks =
    procs.reduce((acc, p) => acc + p.burstTime, 0) +
    Math.max(...procs.map((p) => p.arrivalTime)) +
    20;

  while (completed < procs.length && time <= maxTicks) {
    enqueueArrivals(time);

    if (algorithm === 'fcfs') {
      if (!current) {
        const ready = procs
          .filter((p) => p.arrivalTime <= time && p.remaining > 0)
          .sort((a, b) => a.arrivalTime - b.arrivalTime || a.pid - b.pid);
        current = ready[0] ?? null;
      }
    } else if (algorithm === 'sjf') {
      if (!current) {
        const ready = procs
          .filter((p) => p.arrivalTime <= time && p.remaining > 0)
          .sort((a, b) => a.burstTime - b.burstTime || a.arrivalTime - b.arrivalTime || a.pid - b.pid);
        current = ready[0] ?? null;
      }
