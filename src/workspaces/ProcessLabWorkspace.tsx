import React, { useState } from 'react';
import { Copy, Pause, Play, Plus, Skull, StepForward } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { ProcessState } from '../engine/types';
import { buildProcessTree, ProcessTreeNode } from '../engine/process/processEngine';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

const STATE_NODES: { state: ProcessState; x: number; y: number }[] = [
  { state: 'New', x: 75, y: 100 },
  { state: 'Ready', x: 215, y: 100 },
  { state: 'Running', x: 375, y: 100 },
  { state: 'Terminated', x: 530, y: 100 },
  { state: 'Waiting', x: 295, y: 205 },
  { state: 'Suspended', x: 145, y: 205 },
];

const STATE_TEXT_COLORS: Record<ProcessState, string> = {
  New: 'text-stone-600 dark:text-stone-300',
  Ready: 'text-orange-600 dark:text-orange-300',
  Running: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  Waiting: 'text-amber-700 dark:text-amber-400',
  Suspended: 'text-rose-600 dark:text-orange-300',
  Terminated: 'text-red-600 dark:text-red-400',
};

const TreeBranch: React.FC<{
  node: ProcessTreeNode;
  selectedPid: number;
  onSelect: (pid: number) => void;
}> = ({ node, selectedPid, onSelect }) => (
  <li className="space-y-1.5">
    <button
      type="button"
      onClick={() => onSelect(node.process.pid)}
      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
        selectedPid === node.process.pid
          ? 'bg-[#FFEDD5] dark:bg-rose-950/70 border-orange-500 text-orange-950 dark:text-white'
          : 'bg-[#FFF8F0] dark:bg-[#2E241F] border-[#F7E6D4] dark:border-[#3D302A] text-[#1F1612] dark:text-[#F2DFCE]'
      }`}
    >
      <span className="font-mono font-semibold tabular-nums">PID {node.process.pid}</span>
      <span>{node.process.name}</span>
      <span className="text-[#856B5E]">·</span>
      <span className={STATE_TEXT_COLORS[node.process.state]}>{node.process.state}</span>
    </button>
    {node.children.length > 0 && (
      <ul className="pl-5 border-l border-[#F4C9A1] dark:border-[#57453C] space-y-1.5">
        {node.children.map((child) => (
          <TreeBranch key={child.process.pid} node={child} selectedPid={selectedPid} onSelect={onSelect} />
        ))}
      </ul>
    )}
  </li>
);

export const ProcessLabWorkspace: React.FC = () => {
  const sim = useOSForgeStore((s) => s.simulation);
  const spawnProcess = useOSForgeStore((s) => s.spawnProcess);
  const changeProcessState = useOSForgeStore((s) => s.changeProcessState);
  const cloneProcess = useOSForgeStore((s) => s.cloneProcess);
  const stepSimulation = useOSForgeStore((s) => s.stepSimulation);
  const setInspectorTarget = useOSForgeStore((s) => s.setInspectorTarget);

  const [selectedPid, setSelectedPid] = useState<number>(sim.processes[0]?.pid ?? 1);
  const [name, setName] = useState('worker_task');
  const [priority, setPriority] = useState(4);
  const [cpuBurst, setCpuBurst] = useState(6);
  const [ioBurst, setIoBurst] = useState(2);
  const [memoryKB, setMemoryKB] = useState(192);

  const selectedProc = sim.processes.find((p) => p.pid === selectedPid) ?? sim.processes[0];
  const processTree = buildProcessTree(sim.processes);

  const handleSpawn = (e: React.FormEvent) => {
    e.preventDefault();
    spawnProcess({
      name,
      ppid: selectedProc && selectedProc.state !== 'Terminated' ? selectedProc.pid : 1,
      priority,
      arrivalTime: sim.tick,
      cpuBurst,
      ioBurst,
      memoryKB,
    });
    setName(`worker_${sim.nextPid + 1}`);
  };

  const countByState = (st: ProcessState) => sim.processes.filter((p) => p.state === st).length;

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`Tick ${sim.tick} · Context Switches: ${sim.totalContextSwitches}`}
        title="Process Management Lab"
        description="Spawn, clone, suspend, resume, and terminate virtual processes. Inspect Process Control Blocks, observe state transitions, and explore the live parent-child process tree."
        actions={
          <button
            type="button"
            onClick={stepSimulation}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <StepForward className="w-4 h-4" />
            Step 1 Tick
          </button>
        }
      />

      {/* Interactive State Transition Diagram + Create Process Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Process Lifecycle State Machine
            </h2>
            {selectedProc && (
              <span className="text-xs font-mono text-rose-600 dark:text-orange-300">
                Selected: PID {selectedProc.pid} ({selectedProc.state})
              </span>
            )}
          </div>

          <svg
            viewBox="0 0 605 255"
            className="w-full h-auto rounded-lg bg-[#FFF8F0] dark:bg-[#1B1512] border border-[#F7E6D4] dark:border-[#3B2E27]"
            role="img"
            aria-label="Process State Transition Diagram"
          >
            <defs>
              <marker id="proc-arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
                <polygon points="0 0, 8 3, 0 6" fill="#E11D48" />
              </marker>
            </defs>
            {/* Transition paths */}
            <line x1="125" y1="100" x2="163" y2="100" stroke="#E11D48" strokeWidth="1.5" markerEnd="url(#proc-arrow)" />
            <line x1="265" y1="92" x2="323" y2="92" stroke="#E11D48" strokeWidth="1.5" markerEnd="url(#proc-arrow)" />
            <line x1="325" y1="108" x2="267" y2="108" stroke="#FB923C" strokeWidth="1.5" markerEnd="url(#proc-arrow)" />
            <line x1="425" y1="100" x2="478" y2="100" stroke="#E11D48" strokeWidth="1.5" markerEnd="url(#proc-arrow)" />
            {/* Running -> Waiting -> Ready */}
            <line x1="365" y1="126" x2="315" y2="180" stroke="#E11D48" strokeWidth="1.5" markerEnd="url(#proc-arrow)" />
            <line x1="275" y1="180" x2="225" y2="126" stroke="#E11D48" strokeWidth="1.5" markerEnd="url(#proc-arrow)" />
            {/* Ready <-> Suspended */}
            <line x1="195" y1="126" x2="155" y2="180" stroke="#FB923C" strokeWidth="1.5" markerEnd="url(#proc-arrow)" />
            <line x1="165" y1="180" x2="205" y2="126" stroke="#E11D48" strokeWidth="1.5" markerEnd="url(#proc-arrow)" />

            <text x="144" y="88" fontSize="9" textAnchor="middle" fill="#856B5E">Admit</text>
            <text x="295" y="83" fontSize="9" textAnchor="middle" fill="#856B5E">Dispatch</text>
            <text x="295" y="123" fontSize="9" textAnchor="middle" fill="#856B5E">Preempt</text>
            <text x="451" y="88" fontSize="9" textAnchor="middle" fill="#856B5E">Exit</text>
            <text x="355" y="162" fontSize="9" textAnchor="middle" fill="#856B5E">I/O Wait</text>
            <text x="234" y="162" fontSize="9" textAnchor="middle" fill="#856B5E">I/O Done</text>

            {STATE_NODES.map((n) => {
              const active = selectedProc?.state === n.state;
              const count = countByState(n.state);
              return (
                <g key={n.state}>
                  <rect
                    x={n.x - 50}
                    y={n.y - 24}
                    width="100"
                    height="48"
                    rx="10"
                    fill={active ? '#EA580C' : '#FFFFFF'}
                    stroke={active ? '#9A3412' : '#F97316'}
                    strokeWidth={active ? 2.2 : 1.3}
                  />
                  <text
                    x={n.x}
                    y={n.y - 3}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="600"
                    fill={active ? '#FFFFFF' : '#1F1612'}
                  >
                    {n.state}
                  </text>
                  <text
                    x={n.x}
                    y={n.y + 13}
                    textAnchor="middle"
                    fontSize="10"
                    fill={active ? '#F0CFB0' : '#856B5E'}
                  >
                    {count} proc{count === 1 ? '' : 's'}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        {/* Spawn Process Form */}
        <form
          onSubmit={handleSpawn}
          className="lg:col-span-4 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3"
        >
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Spawn Virtual Process
          </h2>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Process Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Priority (1–10)</label>
              <input
                type="number"
                min={1}
                max={10}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">CPU Burst (Ticks)</label>
              <input
                type="number"
                min={1}
                max={40}
                value={cpuBurst}
                onChange={(e) => setCpuBurst(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">I/O Burst (Ticks)</label>
              <input
                type="number"
                min={0}
                max={15}
                value={ioBurst}
                onChange={(e) => setIoBurst(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Memory (KB)</label>
              <input
                type="number"
                min={16}
                max={2048}
                step={16}
                value={memoryKB}
                onChange={(e) => setMemoryKB(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full flex items-center justify-center gap-1.5 py-2 px-4 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Process (Parent PID {selectedProc?.pid ?? 1})
          </button>
        </form>
      </div>

      {/* Process Table */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F2DFCE] dark:border-[#3D302A] flex items-center justify-between">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Process Table ({sim.processes.length})
          </h2>
          <span className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
            Click a row to inspect its PCB registers &amp; controls
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] dark:text-[#E7D2C3] border-b border-[#F2DFCE] dark:border-[#3D302A]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">PID</th>
                <th className="py-2.5 px-4 font-semibold">PPID</th>
                <th className="py-2.5 px-4 font-semibold">Name</th>
                <th className="py-2.5 px-4 font-semibold">State</th>
                <th className="py-2.5 px-4 font-semibold text-right">Priority</th>
                <th className="py-2.5 px-4 font-semibold text-right">Remaining</th>
                <th className="py-2.5 px-4 font-semibold text-right">Memory</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
              {sim.processes.map((p) => (
                <tr
                  key={p.pid}
                  onClick={() => {
                    setSelectedPid(p.pid);
                    setInspectorTarget({ kind: 'process', id: p.pid });
                  }}
                  className={`cursor-pointer transition-colors ${
                    selectedPid === p.pid
                      ? 'bg-[#FFF2E2] dark:bg-rose-950/40'
                      : 'hover:bg-[#FFF8F0] dark:hover:bg-[#2A211D]'
                  }`}
                >
                  <td className="py-2.5 px-4 font-mono tabular-nums font-semibold">{p.pid}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-[#856B5E]">{p.ppid}</td>
                  <td className="py-2.5 px-4 font-medium text-[#1F1612] dark:text-[#FFF7ED]">{p.name}</td>
                  <td className={`py-2.5 px-4 ${STATE_TEXT_COLORS[p.state]}`}>{p.state}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right">P{p.priority}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right">
                    {p.remainingBurst}/{p.cpuBurst}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right">{p.memoryKB} KB</td>
                  <td className="py-2.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      {p.state !== 'Terminated' && (
                        <>
                          {p.state === 'Suspended' ? (
                            <button
                              type="button"
                              onClick={() => changeProcessState(p.pid, 'Ready', 'Resumed by user')}
                              title="Resume process"
                              className="p-1.5 rounded hover:bg-[#FFEDD5] text-emerald-700"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                          ) : p.state !== 'New' ? (
                            <button
                              type="button"
                              onClick={() => changeProcessState(p.pid, 'Suspended', 'Suspended by user')}
                              title="Suspend process"
                              className="p-1.5 rounded hover:bg-[#FFEDD5] text-amber-700"
                            >
                              <Pause className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => cloneProcess(p.pid)}
                            title="Clone (fork) process"
                            className="p-1.5 rounded hover:bg-[#FFEDD5] text-orange-600"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => changeProcessState(p.pid, 'Terminated', 'Terminated manually')}
                            title="Terminate process"
                            className="p-1.5 rounded hover:bg-red-50 text-red-600"
                          >
                            <Skull className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Process Tree + PCB Inspector + Event History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-4 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Process Tree
          </h2>
          <ul className="space-y-2">
            {processTree.map((root) => (
              <TreeBranch
                key={root.process.pid}
                node={root}
                selectedPid={selectedPid}
                onSelect={(pid) => {
                  setSelectedPid(pid);
                  setInspectorTarget({ kind: 'process', id: pid });
                }}
              />
            ))}
          </ul>
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Process Control Block (PCB)
          </h2>
          {selectedProc ? (
            <dl className="grid grid-cols-2 gap-y-2 text-xs">
              <dt className="text-[#856B5E]">PID / PPID</dt>
              <dd className="text-right font-mono tabular-nums">{selectedProc.pid} / {selectedProc.ppid}</dd>
              <dt className="text-[#856B5E]">Owner</dt>
              <dd className="text-right font-mono">{selectedProc.owner}</dd>
              <dt className="text-[#856B5E]">Assigned Core</dt>
              <dd className="text-right font-mono">{selectedProc.coreId !== null ? `Core #${selectedProc.coreId}` : 'None'}</dd>
              <dt className="text-[#856B5E]">Program Counter</dt>
              <dd className="text-right font-mono tabular-nums">0x{selectedProc.registers.pc.toString(16).toUpperCase()}</dd>
              <dt className="text-[#856B5E]">Stack Pointer</dt>
              <dd className="text-right font-mono tabular-nums">0x{selectedProc.registers.sp.toString(16).toUpperCase()}</dd>
              <dt className="text-[#856B5E]">Accumulator / Flags</dt>
              <dd className="text-right font-mono tabular-nums">{selectedProc.registers.acc} · {selectedProc.registers.flags}</dd>
              <dt className="text-[#856B5E]">Context Switches</dt>
              <dd className="text-right font-mono tabular-nums">{selectedProc.contextSwitches}</dd>
              <dt className="text-[#856B5E]">Waiting Ticks</dt>
              <dd className="text-right font-mono tabular-nums">{selectedProc.waitingTicks}</dd>
              <dt className="text-[#856B5E]">Open FDs</dt>
              <dd className="text-right font-mono">[{selectedProc.openFds.join(', ')}]</dd>
            </dl>
          ) : (
            <p className="text-xs text-[#856B5E]">Select a process to inspect its PCB.</p>
          )}
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Process Event History
          </h2>
          <div className="max-h-60 overflow-y-auto divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
            {sim.processHistory.slice(0, 15).map((ev) => (
              <div key={ev.id} className="py-2 text-xs space-y-0.5">
                <div className="flex items-center justify-between font-mono text-[11px] text-[#856B5E] tabular-nums">
                  <span>PID {ev.pid} · {ev.processName}</span>
                  <span>Tick {ev.tick}</span>
                </div>
                <div className="text-[#1F1612] dark:text-[#F2DFCE]">
                  {ev.fromState ? `${ev.fromState} -> ${ev.toState}` : ev.toState}: {ev.reason}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
