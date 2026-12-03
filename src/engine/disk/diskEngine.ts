import {
  DiskScheduleResult,
  DiskScheduleStep,
  DiskSchedulingAlgorithm,
} from '../types';

export const DISK_ALGORITHM_LABELS: Record<DiskSchedulingAlgorithm, string> = {
  fcfs: 'FCFS (First Come First Served)',
  sstf: 'SSTF (Shortest Seek Time First)',
  scan: 'SCAN (Elevator)',
  cscan: 'C-SCAN (Circular SCAN)',
  look: 'LOOK',
  clook: 'C-LOOK',
};

export const ALL_DISK_ALGORITHMS: DiskSchedulingAlgorithm[] = [
  'fcfs',
  'sstf',
  'scan',
  'cscan',
  'look',
  'clook',
];

export const DEFAULT_DISK_REQUESTS = [98, 183, 37, 122, 14, 124, 65, 67];

export function runDiskScheduler(
  requests: number[],
  initialHead: number,
  algorithm: DiskSchedulingAlgorithm,
  maxCylinder = 199,
  direction: 'up' | 'down' = 'up'
): DiskScheduleResult {
  const clampedMax = Math.max(10, Math.floor(maxCylinder));
  const headStart = Math.min(clampedMax, Math.max(0, Math.floor(initialHead)));
  const cleanRequests = requests
    .filter((r) => Number.isFinite(r))
    .map((r) => Math.min(clampedMax, Math.max(0, Math.floor(r))));

  let order: number[] = [];

  if (cleanRequests.length === 0) {
    return {
      algorithm,
      initialHead: headStart,
      maxCylinder: clampedMax,
      direction,
      sequence: [headStart],
      steps: [],
      totalSeekDistance: 0,
      averageSeekDistance: 0,
    };
  }

  if (algorithm === 'fcfs') {
    order = [...cleanRequests];
  } else if (algorithm === 'sstf') {
    const remaining = [...cleanRequests];
    let curr = headStart;
    while (remaining.length > 0) {
      let bestIdx = 0;
      let bestDist = Math.abs(remaining[0] - curr);
      for (let i = 1; i < remaining.length; i++) {
        const d = Math.abs(remaining[i] - curr);
        if (d < bestDist || (d === bestDist && remaining[i] < remaining[bestIdx])) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const next = remaining.splice(bestIdx, 1)[0];
      order.push(next);
      curr = next;
    }
  } else {
    const left = cleanRequests.filter((r) => r < headStart).sort((a, b) => a - b);
    const right = cleanRequests.filter((r) => r >= headStart).sort((a, b) => a - b);

    if (algorithm === 'scan') {
      if (direction === 'up') {
        order = [...right];
        if (left.length > 0) {
          if (order[order.length - 1] !== clampedMax) order.push(clampedMax);
          order.push(...[...left].reverse());
        }
      } else {
        order = [...left].reverse();
        if (right.length > 0) {
          if (order[order.length - 1] !== 0) order.push(0);
          order.push(...right);
        }
      }
    } else if (algorithm === 'cscan') {
      if (direction === 'up') {
        order = [...right];
        if (left.length > 0) {
          if (order[order.length - 1] !== clampedMax) order.push(clampedMax);
          order.push(0);
          order.push(...left);
        }
      } else {
        order = [...left].reverse();
        if (right.length > 0) {
          if (order[order.length - 1] !== 0) order.push(0);
          order.push(clampedMax);
          order.push(...[...right].reverse());
        }
      }
    } else if (algorithm === 'look') {
      if (direction === 'up') {
        order = [...right, ...[...left].reverse()];
      } else {
        order = [...[...left].reverse(), ...right];
      }
    } else if (algorithm === 'clook') {
      if (direction === 'up') {
        order = [...right, ...left];
      } else {
        order = [...[...left].reverse(), ...[...right].reverse()];
      }
    }
  }

  const sequence = [headStart, ...order];
  const steps: DiskScheduleStep[] = [];
  let cumulative = 0;

  for (let i = 1; i < sequence.length; i++) {
    const fromCylinder = sequence[i - 1];
    const toCylinder = sequence[i];
    const seekDistance = Math.abs(toCylinder - fromCylinder);
    cumulative += seekDistance;
    steps.push({
      step: i,
      fromCylinder,
      toCylinder,
      seekDistance,
      cumulativeSeek: cumulative,
    });
  }

  return {
    algorithm,
    initialHead: headStart,
    maxCylinder: clampedMax,
    direction,
    sequence,
    steps,
    totalSeekDistance: cumulative,
    averageSeekDistance: Number((cumulative / cleanRequests.length).toFixed(2)),
  };
}

export function compareDiskAlgorithms(
  requests: number[],
  initialHead: number,
  maxCylinder = 199,
  direction: 'up' | 'down' = 'up'
): DiskScheduleResult[] {
  return ALL_DISK_ALGORITHMS.map((alg) =>
    runDiskScheduler(requests, initialHead, alg, maxCylinder, direction)
  );
}
