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
    const res = runBankersAlgorithm(DEFAULT_BANKERS_INPUT);
    expect(res.isSafe).toBe(true);
    expect(res.safeSequence).toEqual(['P1', 'P3', 'P4', 'P0', 'P2']);

    // Request [1, 0, 2] by P1 is famously SAFE
    const safeGrant = evaluateBankersRequest(DEFAULT_BANKERS_INPUT, 1, [1, 0, 2]);
    expect(safeGrant.granted).toBe(true);

    // Request [3, 3, 0] by P4 exceeds available or leads to unsafe
    const denied = evaluateBankersRequest(DEFAULT_BANKERS_INPUT, 4, [4, 3, 1]);
    expect(denied.granted).toBe(false);
  });
});

describe('System Calls & Virtual Terminal Execution', () => {
  it('validates permissions and errors on syscalls', () => {
    const project = createProjectFromTemplate(PROJECT_TEMPLATES[0], 'SyscallOS');
    const sim = createInitialSimulationState(project);

    // Engineer cannot read /etc/shadow (root 600)
    const deniedOpen = executeSyscall(sim, 'open', { path: '/etc/shadow', mode: 'r' }, 3);
    expect(deniedOpen.record.errno).toBe('EACCES');

    // Fork valid process
    const forked = executeSyscall(sim, 'fork', { parent_pid: 3 }, 3);
    expect(forked.record.errno).toBeNull();
    expect(Number(forked.record.returnValue)).toBeGreaterThan(3);

    // Disabled syscall interface returns ENOSYS
    const disabled = executeSyscall(sim, 'getuid', {}, 3, ['syscall_interface']);
    expect(disabled.record.errno).toBe('ENOSYS');
  });

  it('parses and executes safe terminal commands against VFS and process state', () => {
    const project = createProjectFromTemplate(PROJECT_TEMPLATES[0], 'TermOS');
    let sim = createInitialSimulationState(project);

    const r1 = executeTerminalCommand('mkdir /home/engineer/lab1', sim, project);
    expect(r1.isError).toBe(false);
    sim = r1.state;

    const r2 = executeTerminalCommand('write /home/engineer/lab1/test.txt "hello kernel"', sim, project);
    expect(r2.isError).toBe(false);
    sim = r2.state;

    const r3 = executeTerminalCommand('cat /home/engineer/lab1/test.txt', sim, project);
    expect(r3.isError).toBe(false);
    expect(r3.output).toContain('hello kernel');

    const r4 = executeTerminalCommand('ps', sim, project);
    expect(r4.output).toContain('init');

    const bad = executeTerminalCommand('unknown_cmd_xyz', sim, project);
    expect(bad.isError).toBe(true);
  });
});

describe('IndexedDB Persistence & Import/Export Schema Validation', () => {
  it('persists projects to IndexedDB and validates portable JSON import/export', async () => {
    await dbClearAllData();
    const project = createProjectFromTemplate(PROJECT_TEMPLATES[0], 'PersistOS');
    await dbSaveProject(project);

    const loaded = await dbGetAllProjects();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].name).toBe('PersistOS');

    const exported = serializeExportBundle({
      projects: loaded,
      experiments: [],
      snapshots: [],
      learningProgress: DEFAULT_LEARNING_PROGRESS,
      preferences: DEFAULT_PREFERENCES,
    });

    const imported = parseImportJson(exported);
    expect(imported.valid).toBe(true);
    expect(imported.projects[0].name).toBe('PersistOS');

    // Graceful recovery on corrupted/invalid JSON
    const broken = parseImportJson('{ not valid json');
    expect(broken.valid).toBe(false);
    expect(broken.error).toBeDefined();

    const wrongSchema = parseImportJson(JSON.stringify({ name: 'Bad', config: { kernelArchitecture: 'invalid' } }));
    expect(wrongSchema.valid).toBe(false);
  });
});
