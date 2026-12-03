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
