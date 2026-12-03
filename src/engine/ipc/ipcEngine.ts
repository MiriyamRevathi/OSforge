import {
  BankersInput,
  BankersResult,
  BankersStep,
  DeadlockDetectionResult,
  IpcState,
  ResourceGraphEdge,
} from '../types';

export function createInitialIpcState(): IpcState {
  return {
    pipes: [
      {
        id: 'pipe-1',
        name: 'stdout_pipe',
        writerPid: 3,
        readerPid: 2,
        capacity: 6,
        buffer: ['init: ready', 'vfs: mounted /'],
      },
    ],
    messageQueues: [
      {
        id: 'mq-1',
        name: 'kernel_events_mq',
        maxMessages: 8,
        messages: [
          {
            id: 'msg-1',
            senderPid: 1,
            type: 'SERVICE_READY',
            payload: 'vfs_daemon started',
            timestamp: 1,
          },
        ],
      },
    ],
    sharedMemory: [
      {
        id: 'shm-1',
        name: 'telemetry_ring',
        sizeBytes: 4096,
        attachedPids: [2, 3],
        data: { frame_seq: '104', status: 'nominal' },
      },
    ],
    semaphores: [
      {
        id: 'sem-1',
        name: 'buffer_slots',
        value: 2,
        maxValue: 4,
        waitingPids: [],
      },
    ],
    mutexes: [
      {
        id: 'mtx-1',
        name: 'inode_table_lock',
        locked: false,
        ownerPid: null,
        waitingPids: [],
      },
    ],
    signals: [],
    // Start with a classic safe resource allocation graph; user can inject deadlock or resolve it
    resourceEdges: [
      { from: 'R1', to: 'P1', kind: 'assignment' },
      { from: 'P1', to: 'R2', kind: 'request' },
      { from: 'R2', to: 'P2', kind: 'assignment' },
      { from: 'P2', to: 'R3', kind: 'request' },
      { from: 'R3', to: 'P3', kind: 'assignment' },
    ],
    producerConsumer: {
      bufferSize: 5,
      buffer: ['item_01', 'item_02'],
      synchronized: true,
      producedCount: 2,
      consumedCount: 0,
      raceConditionsDetected: 0,
      sharedCounter: 2,
      expectedCounter: 2,
      log: ['Initialized synchronized producer-consumer buffer (size 5).'],
    },
  };
}

export function pipeWrite(state: IpcState, pipeId: string, chunk: string): { state: IpcState; error?: string } {
  const pipe = state.pipes.find((p) => p.id === pipeId);
  if (!pipe) return { state, error: 'Pipe not found.' };
  if (pipe.buffer.length >= pipe.capacity) {
    return { state, error: `Pipe "${pipe.name}" is full (EAGAIN — writer would block).` };
  }
  return {
    state: {
      ...state,
      pipes: state.pipes.map((p) =>
        p.id === pipeId ? { ...p, buffer: [...p.buffer, chunk] } : p
      ),
    },
  };
}

export function pipeRead(state: IpcState, pipeId: string): { state: IpcState; value?: string; error?: string } {
  const pipe = state.pipes.find((p) => p.id === pipeId);
  if (!pipe) return { state, error: 'Pipe not found.' };
  if (pipe.buffer.length === 0) {
    return { state, error: `Pipe "${pipe.name}" is empty (reader blocked).` };
  }
  const [value, ...rest] = pipe.buffer;
  return {
    state: {
      ...state,
      pipes: state.pipes.map((p) => (p.id === pipeId ? { ...p, buffer: rest } : p)),
    },
    value,
  };
}

export function mqSend(
  state: IpcState,
  queueId: string,
  senderPid: number,
  type: string,
  payload: string,
  tick: number
): { state: IpcState; error?: string } {
  const q = state.messageQueues.find((m) => m.id === queueId);
  if (!q) return { state, error: 'Message queue not found.' };
  if (q.messages.length >= q.maxMessages) {
    return { state, error: `Queue "${q.name}" reached capacity (${q.maxMessages}).` };
  }
  return {
    state: {
      ...state,
      messageQueues: state.messageQueues.map((m) =>
        m.id === queueId
          ? {
              ...m,
              messages: [
                ...m.messages,
                {
                  id: `msg-${tick}-${m.messages.length + 1}`,
                  senderPid,
                  type: type || 'INFO',
                  payload,
                  timestamp: tick,
                },
              ],
            }
          : m
      ),
    },
  };
}

export function mqReceive(state: IpcState, queueId: string): { state: IpcState; message?: string; error?: string } {
  const q = state.messageQueues.find((m) => m.id === queueId);
  if (!q) return { state, error: 'Message queue not found.' };
  if (q.messages.length === 0) return { state, error: 'Message queue is empty.' };
  const [first, ...rest] = q.messages;
  return {
    state: {
      ...state,
      messageQueues: state.messageQueues.map((m) =>
        m.id === queueId ? { ...m, messages: rest } : m
      ),
    },
    message: `[${first.type}] PID ${first.senderPid}: ${first.payload}`,
  };
}

export function shmWrite(state: IpcState, shmId: string, key: string, value: string): IpcState {
  return {
    ...state,
    sharedMemory: state.sharedMemory.map((seg) =>
      seg.id === shmId ? { ...seg, data: { ...seg.data, [key]: value } } : seg
    ),
  };
}

export function semaphoreWait(state: IpcState, semId: string, pid: number): { state: IpcState; blocked: boolean } {
  let blocked = false;
  const semaphores = state.semaphores.map((s) => {
    if (s.id !== semId) return s;
    if (s.value > 0) {
      return { ...s, value: s.value - 1 };
    }
    blocked = true;
    const waiting = s.waitingPids.includes(pid) ? s.waitingPids : [...s.waitingPids, pid];
    return { ...s, waitingPids: waiting };
  });
  return { state: { ...state, semaphores }, blocked };
}

export function semaphoreSignal(state: IpcState, semId: string): { state: IpcState; wokePid: number | null } {
  let wokePid: number | null = null;
  const semaphores = state.semaphores.map((s) => {
    if (s.id !== semId) return s;
    if (s.waitingPids.length > 0) {
      wokePid = s.waitingPids[0];
      return { ...s, waitingPids: s.waitingPids.slice(1) };
    }
    return { ...s, value: Math.min(s.maxValue, s.value + 1) };
  });
  return { state: { ...state, semaphores }, wokePid };
}

export function mutexLock(state: IpcState, mutexId: string, pid: number): { state: IpcState; acquired: boolean } {
  let acquired = false;
  const mutexes = state.mutexes.map((m) => {
    if (m.id !== mutexId) return m;
    if (!m.locked) {
      acquired = true;
      return { ...m, locked: true, ownerPid: pid };
    }
    if (m.ownerPid === pid) {
      acquired = true;
      return m;
    }
    const waiting = m.waitingPids.includes(pid) ? m.waitingPids : [...m.waitingPids, pid];
    return { ...m, waitingPids: waiting };
  });
  return { state: { ...state, mutexes }, acquired };
}

export function mutexUnlock(state: IpcState, mutexId: string): { state: IpcState; nextOwner: number | null } {
  let nextOwner: number | null = null;
  const mutexes = state.mutexes.map((m) => {
    if (m.id !== mutexId) return m;
    if (m.waitingPids.length > 0) {
      nextOwner = m.waitingPids[0];
      return {
        ...m,
        locked: true,
        ownerPid: nextOwner,
        waitingPids: m.waitingPids.slice(1),
      };
    }
    return { ...m, locked: false, ownerPid: null };
  });
  return { state: { ...state, mutexes }, nextOwner };
}

export function stepProducerConsumer(
  state: IpcState,
  action: 'produce' | 'consume' | 'concurrent_race'
): IpcState {
  const pc = state.producerConsumer;

  if (action === 'produce') {
    if (pc.buffer.length >= pc.bufferSize) {
      return {
        ...state,
        producerConsumer: {
          ...pc,
          log: ['Producer blocked: bounded buffer is full.', ...pc.log].slice(0, 12),
        },
      };
    }
    const nextNum = pc.producedCount + 1;
    const item = `item_${String(nextNum).padStart(2, '0')}`;
    return {
      ...state,
      producerConsumer: {
        ...pc,
        buffer: [...pc.buffer, item],
        producedCount: nextNum,
        sharedCounter: pc.sharedCounter + 1,
        expectedCounter: pc.expectedCounter + 1,
        log: [`Produced ${item} (mutex ${pc.synchronized ? 'held' : 'bypassed'}).`, ...pc.log].slice(0, 12),
      },
    };
  }

  if (action === 'consume') {
    if (pc.buffer.length === 0) {
      return {
        ...state,
        producerConsumer: {
          ...pc,
          log: ['Consumer blocked: bounded buffer is empty.', ...pc.log].slice(0, 12),
        },
      };
    }
    const [consumed, ...rest] = pc.buffer;
    return {
      ...state,
      producerConsumer: {
        ...pc,
        buffer: rest,
        consumedCount: pc.consumedCount + 1,
        sharedCounter: Math.max(0, pc.sharedCounter - 1),
        expectedCounter: Math.max(0, pc.expectedCounter - 1),
        log: [`Consumed ${consumed} from buffer.`, ...pc.log].slice(0, 12),
      },
    };
  }

  // Deterministic concurrent produce+consume step to demonstrate race condition when unsynchronized
  const nextNum = pc.producedCount + 1;
  const item = `item_${String(nextNum).padStart(2, '0')}`;
  if (pc.synchronized) {
    const buf = pc.buffer.length < pc.bufferSize ? [...pc.buffer, item] : [...pc.buffer];
    const removed = buf.shift();
    return {
      ...state,
      producerConsumer: {
        ...pc,
        buffer: buf,
        producedCount: pc.producedCount + 1,
        consumedCount: removed ? pc.consumedCount + 1 : pc.consumedCount,
        sharedCounter: buf.length,
        expectedCounter: buf.length,
        log: [
          `Synchronized concurrent step: Mutex serialized Producer (+1) and Consumer (-1). Counter intact (${buf.length}).`,
          ...pc.log,
        ].slice(0, 12),
      },
    };
  } else {
    // Unsynchronized interleaving: both threads read stale counter before writing back (lost update)
    const buf = pc.buffer.length < pc.bufferSize ? [...pc.buffer, item] : [...pc.buffer];
    const removed = buf.shift();
    const driftedCounter = pc.sharedCounter + 1; // Consumer's decrement lost due to stale read!
    return {
      ...state,
      producerConsumer: {
        ...pc,
        buffer: buf,
        producedCount: pc.producedCount + 1,
        consumedCount: removed ? pc.consumedCount + 1 : pc.consumedCount,
        sharedCounter: driftedCounter,
        expectedCounter: buf.length,
        raceConditionsDetected: pc.raceConditionsDetected + 1,
        log: [
          `RACE CONDITION: Lost update on sharedCounter! Observed ${driftedCounter}, actual buffer length ${buf.length}.`,
          ...pc.log,
        ].slice(0, 12),
      },
    };
  }
}

export function detectDeadlockFromEdges(edges: ResourceGraphEdge[]): DeadlockDetectionResult {
  // Build Wait-For Graph: If Pi requests Rk and Rk is assigned to Pj, then Pi -> Pj
  const resourceOwner = new Map<string, string>();
  for (const e of edges) {
    if (e.kind === 'assignment') {
      resourceOwner.set(e.from, e.to);
    }
  }

  const waitForEdges: { from: string; to: string; resource: string }[] = [];
  const adj = new Map<string, string[]>();

  for (const e of edges) {
    if (e.kind === 'request') {
      const owner = resourceOwner.get(e.to);
      if (owner && owner !== e.from) {
        waitForEdges.push({ from: e.from, to: owner, resource: e.to });
        const list = adj.get(e.from) ?? [];
        if (!list.includes(owner)) list.push(owner);
        adj.set(e.from, list);
      }
    }
  }

  // DFS cycle detection on Wait-For Graph
  const visited = new Set<string>();
  const inStack = new Set<string>();
  const path: string[] = [];
  let cycleNodes: string[] = [];

  const dfs = (node: string): boolean => {
    visited.add(node);
    inStack.add(node);
    path.push(node);

    for (const next of adj.get(node) ?? []) {
      if (!visited.has(next)) {
        if (dfs(next)) return true;
      } else if (inStack.has(next)) {
        const idx = path.indexOf(next);
        cycleNodes = path.slice(idx);
        return true;
      }
    }

    path.pop();
    inStack.delete(node);
    return false;
  };

  for (const node of adj.keys()) {
    if (!visited.has(node)) {
      if (dfs(node)) break;
    }
  }

  if (cycleNodes.length > 0) {
    return {
      hasDeadlock: true,
      cycleNodes,
      waitForEdges,
      explanation: `Circular wait detected in Wait-For Graph: ${[...cycleNodes, cycleNodes[0]].join(' -> ')}. Preempt a resource or terminate one process in the cycle to recover.`,
    };
  }

  return {
    hasDeadlock: false,
    cycleNodes: [],
    waitForEdges,
    explanation: 'No circular wait detected. All processes can eventually acquire their requested resources.',
  };
}

export const DEFAULT_BANKERS_INPUT: BankersInput = {
  processes: ['P0', 'P1', 'P2', 'P3', 'P4'],
  resources: ['R0 (CPU)', 'R1 (RAM)', 'R2 (Disk)'],
  available: [3, 3, 2],
  max: [
    [7, 5, 3],
    [3, 2, 2],
    [9, 0, 2],
    [2, 2, 2],
    [4, 3, 3],
  ],
  allocation: [
    [0, 1, 0],
    [2, 0, 0],
    [3, 0, 2],
    [2, 1, 1],
    [0, 0, 2],
  ],
};

export function runBankersAlgorithm(input: BankersInput): BankersResult {
  const n = input.processes.length;
  const m = input.resources.length;

  const need: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: m }, (_, j) => Math.max(0, input.max[i][j] - input.allocation[i][j]))
  );

  const work = [...input.available];
  const finish = Array(n).fill(false);
  const safeSequence: string[] = [];
  const steps: BankersStep[] = [];

  let progress = true;
  while (progress) {
    progress = false;
    for (let i = 0; i < n; i++) {
      if (finish[i]) continue;
      const canRun = need[i].every((val, j) => val <= work[j]);
      if (canRun) {
        const workBefore = [...work];
        for (let j = 0; j < m; j++) {
          work[j] += input.allocation[i][j];
        }
        finish[i] = true;
        safeSequence.push(input.processes[i]);
        steps.push({
          step: steps.length + 1,
          process: input.processes[i],
          need: [...need[i]],
          workBefore,
          workAfter: [...work],
        });
        progress = true;
      }
    }
  }

  const isSafe = finish.every(Boolean);
  return {
    isSafe,
    safeSequence,
    need,
    steps,
    explanation: isSafe
      ? `System is in a SAFE state. Valid completion sequence: ${safeSequence.join(' -> ')}.`
      : `System is in an UNSAFE state. Only ${safeSequence.length}/${n} processes can finish safely; remaining processes risk deadlock.`,
  };
}

export function evaluateBankersRequest(
  input: BankersInput,
  processIndex: number,
  request: number[]
): { granted: boolean; reason: string; result?: BankersResult; nextInput?: BankersInput } {
  const m = input.resources.length;
  if (processIndex < 0 || processIndex >= input.processes.length) {
    return { granted: false, reason: 'Invalid process index.' };
  }
  const needRow = input.max[processIndex].map((maxVal, j) => maxVal - input.allocation[processIndex][j]);
  for (let j = 0; j < m; j++) {
    if (request[j] < 0) {
      return { granted: false, reason: 'Request values must be non-negative.' };
    }
    if (request[j] > needRow[j]) {
      return {
        granted: false,
        reason: `Request exceeds declared maximum need for ${input.processes[processIndex]} on ${input.resources[j]}.`,
      };
    }
    if (request[j] > input.available[j]) {
      return {
        granted: false,
        reason: `Insufficient available units of ${input.resources[j]} (requested ${request[j]}, available ${input.available[j]}). Process must wait.`,
      };
    }
  }

  const nextInput: BankersInput = {
    ...input,
    available: input.available.map((a, j) => a - request[j]),
    allocation: input.allocation.map((row, i) =>
      i === processIndex ? row.map((v, j) => v + request[j]) : [...row]
    ),
    max: input.max.map((row) => [...row]),
  };

  const safety = runBankersAlgorithm(nextInput);
  if (!safety.isSafe) {
    return {
      granted: false,
      reason: `Request DENIED: granting [${request.join(', ')}] would transition the system into an UNSAFE state.`,
      result: safety,
    };
  }

  return {
    granted: true,
    reason: `Request GRANTED: system remains SAFE (${safety.safeSequence.join(' -> ')}).`,
    result: safety,
    nextInput,
  };
}
