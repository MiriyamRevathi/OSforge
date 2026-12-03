import { describe, expect, it } from 'vitest';
import {
  buildProcessTree,
  canTransition,
  cloneVirtualProcess,
  createVirtualProcess,
  transitionProcessState,
} from '../process/processEngine';
import {
  ALL_SCHEDULING_ALGORITHMS,
  compareAllSchedulers,
  runCpuScheduler,
  validateSchedulerInputs,
} from '../scheduler/schedulerEngine';
import {
  PROJECT_TEMPLATES,
  createInitialSimulationState,
  createProjectFromTemplate,
  stepSimulationTick,
} from '../runtime/simulationRuntime';
import { SchedulerProcessInput } from '../types';

describe('Process Lifecycle & State Transitions', () => {
  it('enforces valid state transitions and rejects illegal transitions', () => {
    const p = createVirtualProcess({ pid: 10, ppid: 1, name: 'calc', cpuBurst: 5 });
    expect(p.state).toBe('New');
    expect(canTransition('New', 'Ready')).toBe(true);
    expect(canTransition('New', 'Running')).toBe(false);

    const invalid = transitionProcessState(p, 'Running', 1, 'illegal jump');
    expect(invalid.error).toBeDefined();
    expect(invalid.process.state).toBe('New');

    const ready = transitionProcessState(p, 'Ready', 1, 'admitted');
    expect(ready.error).toBeUndefined();
    expect(ready.process.state).toBe('Ready');

    const running = transitionProcessState(ready.process, 'Running', 2, 'dispatched');
    expect(running.process.state).toBe('Running');
    expect(running.process.startTime).toBe(2);

    const suspended = transitionProcessState(running.process, 'Suspended', 3, 'paused');
    expect(suspended.process.state).toBe('Suspended');

    const resumed = transitionProcessState(suspended.process, 'Ready', 4, 'resumed');
    expect(resumed.process.state).toBe('Ready');

    const terminated = transitionProcessState(resumed.process, 'Terminated', 5, 'killed');
    expect(terminated.process.state).toBe('Terminated');
    expect(terminated.process.completionTime).toBe(5);
    expect(canTransition('Terminated', 'Ready')).toBe(false);
  });

  it('clones processes preserving parent-child lineage and builds a valid process tree', () => {
    const init = createVirtualProcess({ pid: 1, ppid: 0, name: 'init', cpuBurst: 10, initialState: 'Ready' });
    const cloned = cloneVirtualProcess(init, 2, 3);
    expect(cloned.process.ppid).toBe(1);
    expect(cloned.process.pid).toBe(2);
    expect(cloned.process.registers.acc).toBe(0);

    const tree = buildProcessTree([init, cloned.process]);
    expect(tree).toHaveLength(1);
    expect(tree[0].process.pid).toBe(1);
    expect(tree[0].children).toHaveLength(1);
    expect(tree[0].children[0].process.pid).toBe(2);
  });
});

describe('CPU Scheduling Algorithms & Deterministic Metrics', () => {
  // Textbook deterministic workload
  const workload: SchedulerProcessInput[] = [
    { pid: 1, name: 'P1', arrivalTime: 0, burstTime: 8, priority: 3, queueClass: 'batch' },
    { pid: 2, name: 'P2', arrivalTime: 1, burstTime: 4, priority: 1, queueClass: 'system' },
    { pid: 3, name: 'P3', arrivalTime: 2, burstTime: 9, priority: 4, queueClass: 'batch' },
    { pid: 4, name: 'P4', arrivalTime: 3, burstTime: 5, priority: 2, queueClass: 'interactive' },
  ];

  it('validates scheduler inputs properly', () => {
    expect(validateSchedulerInputs(workload, 2)).toHaveLength(0);
    expect(validateSchedulerInputs([], 2).length).toBeGreaterThan(0);
    expect(validateSchedulerInputs(workload, 0).length).toBeGreaterThan(0);
  });

  it('computes exact FCFS metrics', () => {
    // P1: 0..8 (wait 0, tat 8), P2: 8..12 (wait 7, tat 11), P3: 12..21 (wait 10, tat 19), P4: 21..26 (wait 18, tat 23)
    const res = runCpuScheduler(workload, 'fcfs', 2);
    expect(res.metrics.totalTime).toBe(26);
    expect(res.metrics.cpuUtilization).toBe(100);
    expect(res.metrics.avgWaitingTime).toBe(8.75);
    expect(res.metrics.avgTurnaroundTime).toBe(15.25);
    expect(res.metrics.contextSwitches).toBe(3);
  });

  it('computes exact SRTF metrics (optimal average waiting time)', () => {
    // Textbook SRTF on [(0,8),(1,4),(2,9),(3,5)]:
    // 0-1 P1(rem 7), 1-5 P2(done @5, wait 0), 5-10 P4(done @10, wait 2), 10-17 P1(done @17, wait 9), 17-26 P3(done @26, wait 15)
    // Avg Wait = (0 + 2 + 9 + 15) / 4 = 6.5
    const res = runCpuScheduler(workload, 'srtf', 2);
    expect(res.metrics.totalTime).toBe(26);
    expect(res.metrics.avgWaitingTime).toBe(6.5);
    expect(res.metrics.avgTurnaroundTime).toBe(13);
  });

  it('runs every scheduling algorithm deterministically with consistent total work', () => {
    const results = compareAllSchedulers(workload, 2);
    expect(results).toHaveLength(ALL_SCHEDULING_ALGORITHMS.length);
    for (const r of results) {
      expect(r.processStats).toHaveLength(workload.length);
      expect(r.metrics.totalTime).toBe(26);
      expect(r.metrics.cpuUtilization).toBe(100);
      expect(r.metrics.avgWaitingTime).toBeGreaterThanOrEqual(0);
      expect(r.metrics.avgTurnaroundTime).toBeGreaterThanOrEqual(r.metrics.avgWaitingTime);
    }

    // Identical inputs must produce bit-for-bit identical results
    const repeat = runCpuScheduler(workload, 'mlfq', 2);
    const mlfq = results.find((r) => r.algorithm === 'mlfq')!;
    expect(repeat.metrics).toEqual(mlfq.metrics);
    expect(repeat.segments).toEqual(mlfq.segments);
  });
});

describe('Simulation Clock Stepping & Reset Determinism', () => {
  it('advances ticks deterministically and resets cleanly', () => {
    const project = createProjectFromTemplate(PROJECT_TEMPLATES[0], 'TestOS');
    const s0 = createInitialSimulationState(project);
    expect(s0.tick).toBe(0);

    let s = s0;
    for (let i = 0; i < 6; i++) {
      s = stepSimulationTick(s, project);
    }
    expect(s.tick).toBe(6);
    expect(s.metricsHistory.length).toBeGreaterThan(1);
    expect(s.totalContextSwitches).toBeGreaterThan(0);

    // Repeating from a fresh initial state yields identical tick & context switch counts
    let sReplay = createInitialSimulationState(project);
    for (let i = 0; i < 6; i++) {
      sReplay = stepSimulationTick(sReplay, project);
    }
    expect(sReplay.tick).toBe(s.tick);
    expect(sReplay.totalContextSwitches).toBe(s.totalContextSwitches);
  });
});
