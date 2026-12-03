import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Unlock } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import {
  DEFAULT_BANKERS_INPUT,
  detectDeadlockFromEdges,
  evaluateBankersRequest,
  runBankersAlgorithm,
} from '../engine/ipc/ipcEngine';
import { BankersInput, ResourceGraphEdge } from '../engine/types';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

const GRAPH_COORDS: Record<string, { x: number; y: number; type: 'process' | 'resource' }> = {
  P1: { x: 140, y: 75, type: 'process' },
  P2: { x: 320, y: 75, type: 'process' },
  P3: { x: 500, y: 75, type: 'process' },
  R1: { x: 140, y: 200, type: 'resource' },
  R2: { x: 320, y: 200, type: 'resource' },
  R3: { x: 500, y: 200, type: 'resource' },
};

const DEADLOCK_EDGES: ResourceGraphEdge[] = [
  { from: 'R1', to: 'P1', kind: 'assignment' },
  { from: 'P1', to: 'R2', kind: 'request' },
  { from: 'R2', to: 'P2', kind: 'assignment' },
  { from: 'P2', to: 'R3', kind: 'request' },
  { from: 'R3', to: 'P3', kind: 'assignment' },
  { from: 'P3', to: 'R1', kind: 'request' },
];

const SAFE_EDGES: ResourceGraphEdge[] = [
  { from: 'R1', to: 'P1', kind: 'assignment' },
  { from: 'P1', to: 'R2', kind: 'request' },
  { from: 'R2', to: 'P2', kind: 'assignment' },
  { from: 'P2', to: 'R3', kind: 'request' },
  { from: 'R3', to: 'P3', kind: 'assignment' },
];

export const IpcLabWorkspace: React.FC = () => {
  const sim = useOSForgeStore((s) => s.simulation);
  const ipcPipeWrite = useOSForgeStore((s) => s.ipcPipeWrite);
  const ipcPipeRead = useOSForgeStore((s) => s.ipcPipeRead);
  const ipcMqSend = useOSForgeStore((s) => s.ipcMqSend);
  const ipcMqReceive = useOSForgeStore((s) => s.ipcMqReceive);
  const ipcShmWrite = useOSForgeStore((s) => s.ipcShmWrite);
  const ipcSemWait = useOSForgeStore((s) => s.ipcSemWait);
  const ipcSemSignal = useOSForgeStore((s) => s.ipcSemSignal);
  const ipcMutexLock = useOSForgeStore((s) => s.ipcMutexLock);
  const ipcMutexUnlock = useOSForgeStore((s) => s.ipcMutexUnlock);
  const ipcSendSignal = useOSForgeStore((s) => s.ipcSendSignal);
  const ipcTogglePcSync = useOSForgeStore((s) => s.ipcTogglePcSync);
  const ipcStepProducerConsumer = useOSForgeStore((s) => s.ipcStepProducerConsumer);
  const ipcSetResourceEdges = useOSForgeStore((s) => s.ipcSetResourceEdges);

  const [activeTab, setActiveTab] = useState<'primitives' | 'race' | 'deadlock'>('primitives');
  const [pipeText, setPipeText] = useState('telemetry_packet');
  const [pipeLog, setPipeLog] = useState('');
  const [mqText, setMqText] = useState('checkpoint_ready');
  const [mqLog, setMqLog] = useState('');
  const [shmKey, setShmKey] = useState('status');
  const [shmVal, setShmVal] = useState('synced');
  const [actorPid, setActorPid] = useState<number>(3);
  const [signalType, setSignalType] = useState<'SIGUSR1' | 'SIGSTOP' | 'SIGCONT' | 'SIGTERM'>('SIGUSR1');

  // Banker's Algorithm interactive state
  const [bankers, setBankers] = useState<BankersInput>(DEFAULT_BANKERS_INPUT);
  const [reqProcIdx, setReqProcIdx] = useState<number>(1);
  const [reqVector, setReqVector] = useState<number[]>([1, 0, 2]);
  const [reqFeedback, setReqFeedback] = useState<string | null>(null);

  const deadlockResult = useMemo(
    () => detectDeadlockFromEdges(sim.ipc.resourceEdges),
    [sim.ipc.resourceEdges]
  );
  const bankersResult = useMemo(() => runBankersAlgorithm(bankers), [bankers]);

  const pipe = sim.ipc.pipes[0];
  const mq = sim.ipc.messageQueues[0];
  const shm = sim.ipc.sharedMemory[0];
  const sem = sim.ipc.semaphores[0];
  const mtx = sim.ipc.mutexes[0];
  const pc = sim.ipc.producerConsumer;

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta="IPC Primitives · Race Condition Sandbox · Deadlock & Banker's Algorithm"
        title="Inter-Process Communication & Synchronization Lab"
        description="Experiment with pipes, message queues, shared memory, semaphores, mutexes, and signals. Observe race conditions, detect deadlocks via Resource Allocation & Wait-For graphs, and verify safe states with Banker’s Algorithm."
        actions={
          <div className="flex items-center gap-1 p-1 bg-[#FFEDD5] dark:bg-[#2E241F] rounded-lg">
            {[
              { id: 'primitives', label: 'IPC Primitives' },
              { id: 'race', label: 'Producer-Consumer' },
              { id: 'deadlock', label: 'Deadlocks & Banker' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as typeof activeTab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === t.id
                    ? 'bg-white dark:bg-orange-600 text-orange-950 dark:text-white shadow-sm'
                    : 'text-[#5C473C] dark:text-[#E7D2C3]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />

      {activeTab === 'primitives' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pipe */}
          <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold">Pipe · {pipe.name}</h2>
              <span className="text-xs font-mono text-[#856B5E] tabular-nums">
                {pipe.buffer.length}/{pipe.capacity} slots
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={pipeText}
                onChange={(e) => setPipeText(e.target.value)}
                className="flex-1 h-8 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => setPipeLog(ipcPipeWrite(pipe.id, pipeText) ?? `Wrote "${pipeText}"`)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
              >
                Write
              </button>
              <button
                type="button"
                onClick={() => setPipeLog(ipcPipeRead(pipe.id))}
                className="px-3 py-1.5 text-xs font-medium border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0]"
              >
                Read
              </button>
            </div>
            <div className="p-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] font-mono text-xs min-h-[52px]">
              Buffer: [{pipe.buffer.map((b) => `"${b}"`).join(', ') || 'empty'}]
              {pipeLog && <div className="text-orange-600 dark:text-orange-300 mt-1">{pipeLog}</div>}
            </div>
          </section>

          {/* Message Queue */}
          <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold">Message Queue · {mq.name}</h2>
              <span className="text-xs font-mono text-[#856B5E] tabular-nums">
                {mq.messages.length}/{mq.maxMessages} queued
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={mqText}
                onChange={(e) => setMqText(e.target.value)}
                className="flex-1 h-8 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => setMqLog(ipcMqSend(mq.id, actorPid, 'DATA', mqText) ?? `Queued "${mqText}"`)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
              >
                Enqueue
              </button>
              <button
                type="button"
                onClick={() => setMqLog(ipcMqReceive(mq.id))}
                className="px-3 py-1.5 text-xs font-medium border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0]"
              >
                Dequeue
              </button>
            </div>
            <div className="p-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] font-mono text-xs space-y-1">
              {mq.messages.slice(0, 3).map((m) => (
                <div key={m.id}>
                  [{m.type}] PID {m.senderPid}: {m.payload}
                </div>
              ))}
              {mq.messages.length === 0 && <div className="text-[#856B5E]">Queue empty</div>}
              {mqLog && <div className="text-orange-600 dark:text-orange-300">{mqLog}</div>}
            </div>
          </section>

          {/* Shared Memory */}
          <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold">Shared Memory · {shm.name}</h2>
              <span className="text-xs font-mono text-[#856B5E]">Attached PIDs: [{shm.attachedPids.join(', ')}]</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={shmKey}
                onChange={(e) => setShmKey(e.target.value)}
                placeholder="Key"
                className="w-28 h-8 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs font-mono"
              />
              <input
                type="text"
                value={shmVal}
                onChange={(e) => setShmVal(e.target.value)}
                placeholder="Value"
                className="flex-1 h-8 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => ipcShmWrite(shm.id, shmKey, shmVal)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
              >
                Write SHM
              </button>
            </div>
            <div className="p-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] font-mono text-xs">
              {Object.entries(shm.data).map(([k, v]) => (
                <div key={k}>
                  {k}: &quot;{v}&quot;
                </div>
              ))}
            </div>
          </section>

          {/* Semaphores, Mutexes & Signals */}
          <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold">Synchronization &amp; Signals</h2>
              <select
                value={actorPid}
                onChange={(e) => setActorPid(Number(e.target.value))}
                className="h-8 px-2 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs font-mono"
              >
                {sim.processes.map((p) => (
                  <option key={p.pid} value={p.pid}>
                    Actor PID {p.pid} ({p.name})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] space-y-2">
                <div className="font-semibold">
                  Semaphore: {sem.value}/{sem.maxValue}
                </div>
                <div className="text-[#856B5E] font-mono">Waiting: [{sem.waitingPids.join(', ') || 'none'}]</div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => ipcSemWait(sem.id, actorPid)}
                    className="flex-1 py-1 bg-orange-600 text-white rounded text-xs"
                  >
                    wait()
                  </button>
                  <button
                    type="button"
                    onClick={() => ipcSemSignal(sem.id)}
                    className="flex-1 py-1 border border-[#F0CFB0] rounded text-xs"
                  >
                    signal()
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] space-y-2">
                <div className="font-semibold flex items-center gap-1">
                  {mtx.locked ? <Lock className="w-3.5 h-3.5 text-amber-700" /> : <Unlock className="w-3.5 h-3.5 text-emerald-700" />}
                  Mutex: {mtx.locked ? `Owner P${mtx.ownerPid}` : 'Unlocked'}
                </div>
                <div className="text-[#856B5E] font-mono">Queue: [{mtx.waitingPids.join(', ') || 'none'}]</div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => ipcMutexLock(mtx.id, actorPid)}
                    className="flex-1 py-1 bg-orange-600 text-white rounded text-xs"
                  >
                    lock()
                  </button>
                  <button
                    type="button"
                    onClick={() => ipcMutexUnlock(mtx.id)}
                    className="flex-1 py-1 border border-[#F0CFB0] rounded text-xs"
                  >
                    unlock()
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[#F2DFCE] dark:border-[#3D302A]">
              <select
                value={signalType}
                onChange={(e) => setSignalType(e.target.value as typeof signalType)}
                className="h-8 px-2 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs font-mono"
              >
                <option value="SIGUSR1">SIGUSR1</option>
                <option value="SIGSTOP">SIGSTOP (Suspend)</option>
                <option value="SIGCONT">SIGCONT (Resume)</option>
                <option value="SIGTERM">SIGTERM (Terminate)</option>
              </select>
              <button
                type="button"
                onClick={() => ipcSendSignal(1, actorPid, signalType)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
              >
                Send Signal to PID {actorPid}
              </button>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'race' && (
        <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-display font-semibold">
                Producer-Consumer Synchronization &amp; Race Condition Lab
              </h2>
              <p className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
                Disable Mutex synchronization and trigger concurrent producer/consumer steps to observe lost-update race conditions.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={pc.synchronized}
                onChange={(e) => ipcTogglePcSync(e.target.checked)}
                className="w-4 h-4 accent-orange-600"
              />
              <span>Mutex + Semaphore Protection ({pc.synchronized ? 'ON' : 'OFF'})</span>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
            <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F]">
              <div className="text-[#856B5E] font-sans">Observed Counter</div>
              <div className="text-lg font-semibold">{pc.sharedCounter}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F]">
              <div className="text-[#856B5E] font-sans">Actual Buffer Length</div>
              <div className="text-lg font-semibold">{pc.expectedCounter}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F]">
              <div className="text-[#856B5E] font-sans">Produced / Consumed</div>
              <div className="text-lg font-semibold">
                {pc.producedCount} / {pc.consumedCount}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F]">
              <div className="text-[#856B5E] font-sans">Race Conditions</div>
              <div
                className={`text-lg font-semibold ${
                  pc.raceConditionsDetected > 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {pc.raceConditionsDetected}
              </div>
            </div>
          </div>

          {/* Bounded Buffer Visual */}
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: pc.bufferSize }, (_, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-lg border text-center font-mono text-xs ${
                  pc.buffer[idx]
                    ? 'bg-orange-600 border-orange-900 text-white font-semibold'
                    : 'bg-[#FFF8F0] dark:bg-[#2E241F] border-[#F2DFCE] text-[#856B5E]'
                }`}
              >
                {pc.buffer[idx] ?? `Slot ${idx} (empty)`}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => ipcStepProducerConsumer('produce')}
              className="px-4 py-2 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
            >
              Produce Item
            </button>
            <button
              type="button"
              onClick={() => ipcStepProducerConsumer('consume')}
              className="px-4 py-2 text-xs font-medium border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0]"
            >
              Consume Item
            </button>
            <button
              type="button"
              onClick={() => ipcStepProducerConsumer('concurrent_race')}
              className="px-4 py-2 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
            >
              Simulate Concurrent Step (Producer + Consumer)
            </button>
          </div>

          <div className="space-y-1 text-xs font-mono bg-[#FFF8F0] dark:bg-[#2E241F] p-3 rounded-lg">
            {pc.log.map((line, i) => (
              <div key={i} className={line.startsWith('RACE') ? 'text-red-600 font-semibold' : 'text-[#5C473C] dark:text-[#E7D2C3]'}>
                {line}
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'deadlock' && (
        <div className="space-y-6">
          {/* Resource Allocation Graph & Deadlock Detector */}
          <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-semibold">
                  Resource Allocation Graph &amp; Wait-For Cycle Detector
                </h2>
                <p className="text-xs text-[#856B5E]">
                  Circles = Processes (P1–P3) · Rectangles = Resources (R1–R3) · Solid = Assigned · Dashed = Request
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => ipcSetResourceEdges(DEADLOCK_EDGES)}
                  className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                >
                  Inject Circular Deadlock
                </button>
                <button
                  type="button"
                  onClick={() => ipcSetResourceEdges(SAFE_EDGES)}
                  className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                >
                  Resolve Cycle (Safe Graph)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7">
                <svg
                  viewBox="0 0 640 260"
                  className="w-full h-auto rounded-lg bg-[#FFF8F0] dark:bg-[#1B1512] border border-[#F7E6D4] dark:border-[#3B2E27]"
                  role="img"
                  aria-label="Resource Allocation Graph"
                >
                  <defs>
                    <marker id="rag-arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                      <polygon points="0 0, 8 3, 0 6" fill="#EA580C" />
                    </marker>
                    <marker id="rag-deadlock" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                      <polygon points="0 0, 8 3, 0 6" fill="#DC2626" />
                    </marker>
                  </defs>

                  {sim.ipc.resourceEdges.map((edge, idx) => {
                    const a = GRAPH_COORDS[edge.from];
                    const b = GRAPH_COORDS[edge.to];
                    if (!a || !b) return null;
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const len = Math.hypot(dx, dy) || 1;
                    const x1 = a.x + (dx / len) * 28;
                    const y1 = a.y + (dy / len) * 28;
                    const x2 = b.x - (dx / len) * 32;
                    const y2 = b.y - (dy / len) * 32;
                    const inCycle =
                      deadlockResult.hasDeadlock &&
                      (deadlockResult.cycleNodes.includes(edge.from) || deadlockResult.cycleNodes.includes(edge.to));
                    return (
                      <line
                        key={idx}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={inCycle ? '#DC2626' : '#EA580C'}
                        strokeWidth={inCycle ? 2.2 : 1.6}
                        strokeDasharray={edge.kind === 'request' ? '5 3' : undefined}
                        markerEnd={inCycle ? 'url(#rag-deadlock)' : 'url(#rag-arrow)'}
                      />
                    );
                  })}

                  {Object.entries(GRAPH_COORDS).map(([id, pos]) => {
                    const inCycle = deadlockResult.cycleNodes.includes(id);
                    if (pos.type === 'process') {
                      return (
                        <g key={id}>
                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r="24"
                            fill={inCycle ? '#FEE2E2' : '#FFFFFF'}
                            stroke={inCycle ? '#DC2626' : '#EA580C'}
                            strokeWidth="2"
                          />
                          <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize="13" fontWeight="700" fill="#1F1612">
                            {id}
                          </text>
                        </g>
                      );
                    }
                    return (
                      <g key={id}>
                        <rect
                          x={pos.x - 26}
                          y={pos.y - 20}
                          width="52"
                          height="40"
                          rx="6"
                          fill="#FFEDD5"
                          stroke="#E11D48"
                          strokeWidth="1.8"
                        />
                        <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#9A3412">
                          {id}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="lg:col-span-5 space-y-3 text-xs">
                <div
                  className={`p-4 rounded-lg border space-y-1.5 ${
                    deadlockResult.hasDeadlock
                      ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800'
                      : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {deadlockResult.hasDeadlock ? (
                      <AlertTriangle className="w-4 h-4 text-red-600" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    )}
                    <span>{deadlockResult.hasDeadlock ? 'DEADLOCK DETECTED' : 'NO DEADLOCK (SAFE)'}</span>
                  </div>
                  <p className="text-[#5C473C] dark:text-[#E7D2C3] leading-relaxed">
                    {deadlockResult.explanation}
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] space-y-1 font-mono">
                  <div className="font-sans font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                    Derived Wait-For Edges
                  </div>
                  {deadlockResult.waitForEdges.length === 0 ? (
                    <div className="text-[#856B5E]">None</div>
                  ) : (
                    deadlockResult.waitForEdges.map((w, i) => (
                      <div key={i}>
                        {w.from} waits for {w.to} (via {w.resource})
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Banker's Algorithm Simulator */}
          <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-semibold">
                  Banker&apos;s Algorithm Deadlock Avoidance
                </h2>
                <p className="text-xs text-[#856B5E]">
                  Available Vector: [{bankers.available.join(', ')}] · {bankersResult.explanation}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBankers(DEFAULT_BANKERS_INPUT);
                  setReqFeedback(null);
                }}
                className="px-3 py-1.5 text-xs font-medium border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0]"
              >
                Reset Matrices
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] border-b border-[#F2DFCE] dark:border-[#3D302A]">
                  <tr>
                    <th className="py-2 px-3">Process</th>
                    <th className="py-2 px-3">Allocation (R0, R1, R2)</th>
                    <th className="py-2 px-3">Max (R0, R1, R2)</th>
                    <th className="py-2 px-3">Need = Max - Alloc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
                  {bankers.processes.map((proc, i) => (
                    <tr key={proc}>
                      <td className="py-2 px-3 font-semibold">{proc}</td>
                      <td className="py-2 px-3">[{bankers.allocation[i].join(', ')}]</td>
                      <td className="py-2 px-3">[{bankers.max[i].join(', ')}]</td>
                      <td className="py-2 px-3 text-orange-600 dark:text-orange-300 font-semibold">
                        [{bankersResult.need[i].join(', ')}]
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Test Resource Request */}
            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#F2DFCE] dark:border-[#3D302A] text-xs">
              <span className="font-semibold">Test Request:</span>
              <select
                value={reqProcIdx}
                onChange={(e) => setReqProcIdx(Number(e.target.value))}
                className="h-8 px-2 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0]"
              >
                {bankers.processes.map((p, idx) => (
                  <option key={p} value={idx}>
                    {p}
                  </option>
                ))}
              </select>
              {reqVector.map((val, rIdx) => (
                <label key={rIdx} className="flex items-center gap-1 font-mono">
                  <span>R{rIdx}:</span>
                  <input
                    type="number"
                    min={0}
                    max={9}
                    value={val}
                    onChange={(e) => {
                      const next = [...reqVector];
                      next[rIdx] = Number(e.target.value);
                      setReqVector(next);
                    }}
                    className="w-12 h-8 px-2 rounded bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0]"
                  />
                </label>
              ))}
              <button
                type="button"
                onClick={() => {
                  const res = evaluateBankersRequest(bankers, reqProcIdx, reqVector);
                  setReqFeedback(res.reason);
                  if (res.granted && res.nextInput) {
                    setBankers(res.nextInput);
                  }
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
              >
                Evaluate &amp; Grant If Safe
              </button>
            </div>

            {reqFeedback && (
              <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs font-medium">
                {reqFeedback}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
