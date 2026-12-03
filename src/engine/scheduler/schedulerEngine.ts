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
    } else if (algorithm === 'srtf') {
      const ready = procs
        .filter((p) => p.arrivalTime <= time && p.remaining > 0)
        .sort((a, b) => a.remaining - b.remaining || a.arrivalTime - b.arrivalTime || a.pid - b.pid);
      current = ready[0] ?? null;
    } else if (algorithm === 'priority_np') {
      if (!current) {
        const ready = procs
          .filter((p) => p.arrivalTime <= time && p.remaining > 0)
          .sort((a, b) => a.priority - b.priority || a.arrivalTime - b.arrivalTime || a.pid - b.pid);
        current = ready[0] ?? null;
      }
    } else if (algorithm === 'priority_p') {
      const ready = procs
        .filter((p) => p.arrivalTime <= time && p.remaining > 0)
        .sort((a, b) => a.priority - b.priority || a.arrivalTime - b.arrivalTime || a.pid - b.pid);
      current = ready[0] ?? null;
    } else if (algorithm === 'rr') {
      if (!current && rrQueue.length > 0) {
        current = rrQueue.shift() ?? null;
        if (current) current.quantumUsed = 0;
      }
    } else if (algorithm === 'mlq') {
      // Higher priority queue preempts lower priority queue; Q0=RR(quantum), Q1=RR(2*quantum), Q2=FCFS
      const highestNonEmpty = mlQueues.findIndex((q) => q.length > 0);
      if (current && highestNonEmpty !== -1 && highestNonEmpty < current.queueLevel) {
        // Preempt current and place back at front of its queue
        mlQueues[current.queueLevel].unshift(current);
        current.quantumUsed = 0;
        current = null;
      }
      if (!current && highestNonEmpty !== -1) {
        current = mlQueues[highestNonEmpty].shift() ?? null;
        if (current) current.quantumUsed = 0;
      }
    } else if (algorithm === 'mlfq') {
      const highestNonEmpty = mlQueues.findIndex((q) => q.length > 0);
      if (current && highestNonEmpty !== -1 && highestNonEmpty < current.queueLevel) {
        mlQueues[current.queueLevel].unshift(current);
        current.quantumUsed = 0;
        current = null;
      }
      if (!current && highestNonEmpty !== -1) {
        current = mlQueues[highestNonEmpty].shift() ?? null;
        if (current) current.quantumUsed = 0;
      }
    }

    const activePid = current ? current.pid : null;
    if (prevRunningPid !== null && activePid !== prevRunningPid && activePid !== null) {
      contextSwitches++;
    }
    prevRunningPid = activePid;

    const readyIds = procs
      .filter((p) => p.arrivalTime <= time && p.remaining > 0 && p.pid !== activePid)
      .map((p) => p.pid);
    const completedIds = procs.filter((p) => p.remaining === 0).map((p) => p.pid);

    snapshots.push({
      tick: time,
      runningPid: activePid,
      readyQueue: readyIds,
      waitingQueue: [],
      completedPids: completedIds,
    });

    if (!current) {
      rawSegments.push({
        pid: null,
        name: 'IDLE',
        start: time,
        end: time + 1,
        color: '#E7E5E4',
      });
      idleTime++;
      time++;
      continue;
    }

    if (current.startTime === null) {
      current.startTime = time;
    }

    rawSegments.push({
      pid: current.pid,
      name: current.name,
      start: time,
      end: time + 1,
      queueLevel: algorithm === 'mlq' || algorithm === 'mlfq' ? current.queueLevel : undefined,
      color: current.color,
    });

    current.remaining -= 1;
    current.quantumUsed += 1;
    time += 1;

    // Enqueue processes arriving right at the new tick before re-queuing quantum-expired process
    enqueueArrivals(time);

    if (current.remaining === 0) {
      current.completionTime = time;
      completed += 1;
      current = null;
    } else if (algorithm === 'rr' && current.quantumUsed >= quantum) {
      current.quantumUsed = 0;
      rrQueue.push(current);
      current = null;
    } else if (algorithm === 'mlq') {
      const levelQuantum = current.queueLevel === 0 ? quantum : current.queueLevel === 1 ? quantum * 2 : Number.MAX_SAFE_INTEGER;
      if (current.quantumUsed >= levelQuantum) {
        current.quantumUsed = 0;
        mlQueues[current.queueLevel].push(current);
        current = null;
      }
    } else if (algorithm === 'mlfq') {
      const levelQuantum = mlfqQuantums[current.queueLevel];
      if (current.quantumUsed >= levelQuantum) {
        current.quantumUsed = 0;
        current.queueLevel = Math.min(2, current.queueLevel + 1);
        mlQueues[current.queueLevel].push(current);
        current = null;
      }
    }
  }

  const processStats: ProcessScheduleStat[] = procs
    .map((p) => {
      const completionTime = p.completionTime ?? time;
      const startTime = p.startTime ?? p.arrivalTime;
      const turnaroundTime = completionTime - p.arrivalTime;
      const waitingTime = turnaroundTime - p.burstTime;
      const responseTime = startTime - p.arrivalTime;
      return {
        pid: p.pid,
        name: p.name,
        arrivalTime: p.arrivalTime,
        burstTime: p.burstTime,
        priority: p.priority,
        startTime,
        completionTime,
        turnaroundTime,
        waitingTime,
        responseTime,
      };
    })
    .sort((a, b) => a.pid - b.pid);

  const count = processStats.length;
  const totalTime = time;
  const busyTime = Math.max(0, totalTime - idleTime);
  const avgWaitingTime = processStats.reduce((s, p) => s + p.waitingTime, 0) / count;
  const avgTurnaroundTime = processStats.reduce((s, p) => s + p.turnaroundTime, 0) / count;
  const avgResponseTime = processStats.reduce((s, p) => s + p.responseTime, 0) / count;

  const metrics: SchedulerMetrics = {
    cpuUtilization: totalTime > 0 ? Number(((busyTime / totalTime) * 100).toFixed(2)) : 0,
    throughput: totalTime > 0 ? Number((count / totalTime).toFixed(4)) : 0,
    avgWaitingTime: Number(avgWaitingTime.toFixed(2)),
    avgTurnaroundTime: Number(avgTurnaroundTime.toFixed(2)),
    avgResponseTime: Number(avgResponseTime.toFixed(2)),
    totalTime,
    idleTime,
    contextSwitches,
  };

  return {
    algorithm,
    timeQuantum: quantum,
    segments: mergeSegments(rawSegments),
    processStats,
    metrics,
    snapshots,
  };
}

export const ALL_SCHEDULING_ALGORITHMS: SchedulingAlgorithm[] = [
  'fcfs',
  'sjf',
  'srtf',
  'rr',
  'priority_np',
  'priority_p',
  'mlq',
  'mlfq',
];

export function compareAllSchedulers(
  inputs: SchedulerProcessInput[],
  timeQuantum = 2
): SchedulerSimulationResult[] {
  return ALL_SCHEDULING_ALGORITHMS.map((alg) => runCpuScheduler(inputs, alg, timeQuantum));
}
