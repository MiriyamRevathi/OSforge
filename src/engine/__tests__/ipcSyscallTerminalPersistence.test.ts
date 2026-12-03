import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BANKERS_INPUT,
  createInitialIpcState,
  detectDeadlockFromEdges,
  evaluateBankersRequest,
  mutexLock,
  mutexUnlock,
  pipeRead,
  pipeWrite,
  runBankersAlgorithm,
  semaphoreSignal,
  semaphoreWait,
  stepProducerConsumer,
} from '../ipc/ipcEngine';
import { executeSyscall } from '../syscalls/syscallEngine';
import { executeTerminalCommand } from '../terminal/terminalEngine';
import {
  PROJECT_TEMPLATES,
  createInitialSimulationState,
  createProjectFromTemplate,
} from '../runtime/simulationRuntime';
import {
  dbClearAllData,
  dbGetAllProjects,
  dbSaveProject,
  parseImportJson,
  serializeExportBundle,
  DEFAULT_LEARNING_PROGRESS,
  DEFAULT_PREFERENCES,
} from '../../storage/indexedDb';

describe('IPC, Race Conditions, Deadlock Detection & Banker Algorithm', () => {
  it('handles pipes, mutexes, semaphores, and detects unsynchronized race conditions', () => {
    let ipc = createInitialIpcState();
    const w = pipeWrite(ipc, 'pipe-1', 'frame_09');
    expect(w.error).toBeUndefined();
    ipc = w.state;
    const r = pipeRead(ipc, 'pipe-1');
    expect(r.value).toBe('init: ready');

    // Mutex mutual exclusion
    const l1 = mutexLock(ipc, 'mtx-1', 2);
    expect(l1.acquired).toBe(true);
    const l2 = mutexLock(l1.state, 'mtx-1', 3);
    expect(l2.acquired).toBe(false);
    const u1 = mutexUnlock(l2.state, 'mtx-1');
    expect(u1.nextOwner).toBe(3);

    // Semaphore blocking and wake
    let semState = semaphoreWait(u1.state, 'sem-1', 2).state;
    semState = semaphoreWait(semState, 'sem-1', 3).state;
    const blocked = semaphoreWait(semState, 'sem-1', 4);
    expect(blocked.blocked).toBe(true);
    const woke = semaphoreSignal(blocked.state, 'sem-1');
    expect(woke.wokePid).toBe(4);

    // Race condition when unsynchronized
    const unsync = {
      ...ipc,
      producerConsumer: { ...ipc.producerConsumer, synchronized: false },
    };
    const raced = stepProducerConsumer(unsync, 'concurrent_race');
    expect(raced.producerConsumer.raceConditionsDetected).toBe(1);
    expect(raced.producerConsumer.sharedCounter).not.toBe(raced.producerConsumer.expectedCounter);
  });

  it('detects circular deadlock in Resource Allocation Graph', () => {
    const cycleRes = detectDeadlockFromEdges([
      { from: 'R1', to: 'P1', kind: 'assignment' },
      { from: 'P1', to: 'R2', kind: 'request' },
      { from: 'R2', to: 'P2', kind: 'assignment' },
      { from: 'P2', to: 'R1', kind: 'request' },
    ]);
    expect(cycleRes.hasDeadlock).toBe(true);
    expect(cycleRes.cycleNodes).toContain('P1');
    expect(cycleRes.cycleNodes).toContain('P2');

    const safeRes = detectDeadlockFromEdges([
      { from: 'R1', to: 'P1', kind: 'assignment' },
      { from: 'P1', to: 'R2', kind: 'request' },
      { from: 'R2', to: 'P2', kind: 'assignment' },
    ]);
    expect(safeRes.hasDeadlock).toBe(false);
  });

  it('computes Banker safe sequence and evaluates safe vs unsafe requests', () => {
