import React, { useMemo, useState } from 'react';
import { BarChart3, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import {
  ALL_SCHEDULING_ALGORITHMS,
  DEFAULT_SCHEDULER_WORKLOAD,
  SCHEDULER_LABELS,
  runCpuScheduler,
  validateSchedulerInputs,
} from '../engine/scheduler/schedulerEngine';
import { runSchedulerComparisonAsync } from '../engine/scheduler/schedulerWorker';
import { SchedulerProcessInput, SchedulerSimulationResult, SchedulingAlgorithm } from '../engine/types';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const SchedulerWorkspace: React.FC = () => {
  const workload = useOSForgeStore((s) => s.schedulerWorkload);
  const algorithm = useOSForgeStore((s) => s.schedulerAlgorithm);
  const quantum = useOSForgeStore((s) => s.schedulerQuantum);
  const setWorkload = useOSForgeStore((s) => s.setSchedulerWorkload);
  const setAlgorithm = useOSForgeStore((s) => s.setSchedulerAlgorithm);
  const setQuantum = useOSForgeStore((s) => s.setSchedulerQuantum);
  const saveExperiment = useOSForgeStore((s) => s.saveExperiment);

  const [selectedTick, setSelectedTick] = useState<number>(0);
  const [comparison, setComparison] = useState<SchedulerSimulationResult[] | null>(null);
  const [comparing, setComparing] = useState(false);

  const errors = useMemo(() => validateSchedulerInputs(workload, quantum), [workload, quantum]);
  const result = useMemo(
    () => (errors.length === 0 ? runCpuScheduler(workload, algorithm, quantum) : null),
    [workload, algorithm, quantum, errors.length]
  );

  const activeSnapshot =
    result && result.snapshots.length > 0
      ? result.snapshots[Math.min(selectedTick, result.snapshots.length - 1)]
      : null;

  const handleCompareAll = async () => {
    if (errors.length > 0) return;
    setComparing(true);
    const res = await runSchedulerComparisonAsync(workload, quantum);
    setComparison(res);
    setComparing(false);
  };

  const updateRow = (idx: number, patch: Partial<SchedulerProcessInput>) => {
    setWorkload(workload.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const addRow = () => {
    const nextPid = workload.length > 0 ? Math.max(...workload.map((w) => w.pid)) + 1 : 1;
    setWorkload([
      ...workload,
      {
        pid: nextPid,
        name: `job_${nextPid}`,
        arrivalTime: Math.min(10, nextPid),
        burstTime: 4,
        priority: 3,
        queueClass: 'interactive',
      },
    ]);
  };

  const removeRow = (pid: number) => {
    if (workload.length <= 1) return;
    setWorkload(workload.filter((w) => w.pid !== pid));
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta="Deterministic Scheduling Engine · Web Worker Comparison"
        title="CPU Scheduling Simulator"
        description="Simulate FCFS, SJF, SRTF, Round Robin, Priority (preemptive and non-preemptive), Multilevel Queue, and Multilevel Feedback Queue with interactive Gantt charts and exact scheduling metrics."
        actions={
          <>
            <button
              type="button"
              onClick={handleCompareAll}
              disabled={errors.length > 0 || comparing}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <BarChart3 className="w-4 h-4" />
              {comparing ? 'Comparing...' : 'Compare All 8 Algorithms'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!result) return;
                saveExperiment(
                  `${algorithm.toUpperCase()} (${workload.length} jobs)`,
                  'scheduler',
                  `Avg Wait ${result.metrics.avgWaitingTime}, Turnaround ${result.metrics.avgTurnaroundTime}`,
                  { algorithm, quantum, workload, metrics: result.metrics }
                );
              }}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1F1612] dark:text-[#FFF7ED] bg-white dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] rounded-lg hover:bg-[#FFF8F0] whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Save Experiment
            </button>
          </>
        }
      />

      {/* Algorithm & Quantum Controls */}
      <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 flex-wrap">
          {ALL_SCHEDULING_ALGORITHMS.map((alg) => (
            <button
              key={alg}
              type="button"
              onClick={() => {
                setAlgorithm(alg);
                setSelectedTick(0);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                algorithm === alg
                  ? 'bg-orange-600 text-white'
                  : 'bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFEDD5]'
              }`}
            >
              {alg.replace('_', ' ').toUpperCase()}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3] whitespace-nowrap">
            Time Quantum: <span className="font-mono font-semibold">{quantum}</span>
          </label>
          <input
            type="range"
            min={1}
            max={10}
            value={quantum}
            onChange={(e) => setQuantum(Number(e.target.value))}
            className="w-28 accent-orange-600"
          />
          <button
            type="button"
            onClick={() => {
              setWorkload(DEFAULT_SCHEDULER_WORKLOAD);
              setSelectedTick(0);
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs text-[#5C473C] hover:bg-[#FFEDD5] rounded-lg whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Default Workload
          </button>
        </div>
      </div>

      {errors.length > 0 && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-1">
          {errors.map((e, i) => (
            <div key={i}>{e}</div>
          ))}
        </div>
      )}

      {/* Metrics Strip */}
      {result && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'CPU Utilization', value: `${result.metrics.cpuUtilization}%` },
            { label: 'Throughput', value: `${result.metrics.throughput} /t` },
            { label: 'Avg Waiting', value: `${result.metrics.avgWaitingTime} t` },
            { label: 'Avg Turnaround', value: `${result.metrics.avgTurnaroundTime} t` },
            { label: 'Avg Response', value: `${result.metrics.avgResponseTime} t` },
            { label: 'Context Switches', value: `${result.metrics.contextSwitches}` },
          ].map((m) => (
            <div
              key={m.label}
              className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-3.5"
            >
              <div className="text-[11px] text-[#856B5E] dark:text-[#B89D8B]">{m.label}</div>
              <div className="text-lg font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
                {m.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Gantt Chart & Tick Scrubber */}
      {result && (
        <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                Gantt Execution Timeline — {SCHEDULER_LABELS[algorithm]}
              </h2>
              <p className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
                Total span: {result.metrics.totalTime} ticks · Idle: {result.metrics.idleTime} ticks
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
              <span>Inspect Tick: {selectedTick}</span>
              <input
                type="range"
                min={0}
                max={Math.max(0, result.snapshots.length - 1)}
                value={Math.min(selectedTick, Math.max(0, result.snapshots.length - 1))}
                onChange={(e) => setSelectedTick(Number(e.target.value))}
                className="w-36 accent-rose-600"
              />
            </div>
          </div>

          {/* SVG Gantt Bar */}
          <div className="overflow-x-auto pb-1">
            <svg
              viewBox={`0 0 ${Math.max(680, result.metrics.totalTime * 28 + 30)} 92`}
              className="w-full min-w-[600px] h-24"
              role="img"
              aria-label="CPU Scheduling Gantt Chart"
            >
              {(() => {
                const total = Math.max(1, result.metrics.totalTime);
                const chartW = Math.max(640, total * 28);
                const scale = chartW / total;
                return (
                  <g transform="translate(14, 10)">
                    {result.segments.map((seg, idx) => {
                      const x = seg.start * scale;
                      const w = Math.max(4, (seg.end - seg.start) * scale);
                      const isUnderCursor = selectedTick >= seg.start && selectedTick < seg.end;
                      return (
                        <g
                          key={`${seg.start}-${idx}`}
                          onClick={() => setSelectedTick(seg.start)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={x}
                            y={8}
                            width={w - 1}
                            height={44}
                            rx="5"
                            fill={seg.pid === null ? '#E7E5E4' : seg.color}
                            opacity={isUnderCursor ? 1 : 0.88}
                            stroke={isUnderCursor ? '#1F1612' : 'none'}
                            strokeWidth={isUnderCursor ? 2 : 0}
                          />
                          {w >= 26 && (
                            <text
                              x={x + w / 2}
                              y={34}
                              textAnchor="middle"
                              fontSize="11"
                              fontWeight="600"
                              fill={seg.pid === null ? '#57534E' : '#FFFFFF'}
                            >
                              {seg.pid === null ? 'IDLE' : `P${seg.pid}`}
                            </text>
                          )}
                          <text
                            x={x}
                            y={68}
                            fontSize="10"
                            fill="#856B5E"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {seg.start}
                          </text>
                        </g>
                      );
                    })}
                    {/* End tick label */}
                    <text
                      x={total * scale}
                      y={68}
                      textAnchor="end"
                      fontSize="10"
                      fill="#856B5E"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {total}
                    </text>
                    {/* Playhead indicator */}
                    <line
                      x1={(selectedTick + 0.5) * scale}
                      y1={2}
                      x2={(selectedTick + 0.5) * scale}
                      y2={56}
                      stroke="#1F1612"
                      strokeWidth="1.5"
                      strokeDasharray="3 2"
                    />
                  </g>
                );
              })()}
            </svg>
          </div>

          {/* Ready / Running / Completed Queue State at Selected Tick */}
          {activeSnapshot && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#FFEDD5] dark:border-[#3D302A] text-xs">
              <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F]">
                <div className="text-[#856B5E] mb-1">Running at Tick {activeSnapshot.tick}</div>
                <div className="font-mono font-semibold text-orange-700 dark:text-orange-300">
                  {activeSnapshot.runningPid !== null ? `PID ${activeSnapshot.runningPid}` : 'CPU Idle'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F]">
                <div className="text-[#856B5E] mb-1">Ready Queue</div>
                <div className="font-mono text-[#1F1612] dark:text-[#FFF7ED]">
                  {activeSnapshot.readyQueue.length > 0
                    ? activeSnapshot.readyQueue.map((id) => `P${id}`).join(' -> ')
                    : 'Empty'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F]">
                <div className="text-[#856B5E] mb-1">Completed Processes</div>
                <div className="font-mono text-emerald-700 dark:text-emerald-400">
                  {activeSnapshot.completedPids.length > 0
                    ? activeSnapshot.completedPids.map((id) => `P${id}`).join(', ')
                    : 'None yet'}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Workload Editor + Per-Process Completion Stats */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-6 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F2DFCE] dark:border-[#3D302A] flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Workload Configuration
            </h2>
            <button
              type="button"
              onClick={addRow}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-orange-700 bg-[#FFEDD5] hover:bg-[#F2DFCE] rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Process
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] dark:text-[#E7D2C3] border-b border-[#F2DFCE] dark:border-[#3D302A]">
                <tr>
                  <th className="py-2 px-3">PID</th>
                  <th className="py-2 px-3">Name</th>
                  <th className="py-2 px-3">Arrival</th>
                  <th className="py-2 px-3">Burst</th>
                  <th className="py-2 px-3">Priority</th>
                  <th className="py-2 px-3">Class</th>
                  <th className="py-2 px-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
                {workload.map((row, idx) => (
                  <tr key={row.pid}>
                    <td className="py-2 px-3 font-mono font-semibold">P{row.pid}</td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) => updateRow(idx, { name: e.target.value })}
                        className="w-28 px-2 py-1 rounded bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F2DFCE] dark:border-[#57453C] text-xs"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={row.arrivalTime}
                        onChange={(e) => updateRow(idx, { arrivalTime: Number(e.target.value) })}
                        className="w-14 px-2 py-1 rounded bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F2DFCE] dark:border-[#57453C] font-mono tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={1}
                        max={40}
                        value={row.burstTime}
                        onChange={(e) => updateRow(idx, { burstTime: Number(e.target.value) })}
                        className="w-14 px-2 py-1 rounded bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F2DFCE] dark:border-[#57453C] font-mono tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={row.priority}
                        onChange={(e) => updateRow(idx, { priority: Number(e.target.value) })}
                        className="w-14 px-2 py-1 rounded bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F2DFCE] dark:border-[#57453C] font-mono tabular-nums"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <select
                        value={row.queueClass ?? 'interactive'}
                        onChange={(e) =>
                          updateRow(idx, { queueClass: e.target.value as SchedulerProcessInput['queueClass'] })
                        }
                        className="px-1.5 py-1 rounded bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F2DFCE] dark:border-[#57453C] text-xs"
                      >
                        <option value="system">System</option>
                        <option value="interactive">Interactive</option>
                        <option value="batch">Batch</option>
                      </select>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeRow(row.pid)}
                        disabled={workload.length <= 1}
                        aria-label={`Remove P${row.pid}`}
                        className="p-1 text-[#856B5E] hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Per-Process Schedule Metrics */}
        {result && (
          <section className="xl:col-span-6 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#F2DFCE] dark:border-[#3D302A]">
              <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                Per-Process Completion Timeline
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] dark:text-[#E7D2C3] border-b border-[#F2DFCE] dark:border-[#3D302A]">
                  <tr>
                    <th className="py-2 px-3">Process</th>
                    <th className="py-2 px-3 text-right">Start</th>
                    <th className="py-2 px-3 text-right">Finish</th>
                    <th className="py-2 px-3 text-right">Wait</th>
                    <th className="py-2 px-3 text-right">Turnaround</th>
                    <th className="py-2 px-3 text-right">Response</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A] font-mono tabular-nums">
                  {result.processStats.map((st) => (
                    <tr key={st.pid}>
                      <td className="py-2.5 px-3 font-sans font-medium text-[#1F1612] dark:text-[#FFF7ED]">
                        P{st.pid} · {st.name}
                      </td>
                      <td className="py-2.5 px-3 text-right">{st.startTime}</td>
                      <td className="py-2.5 px-3 text-right">{st.completionTime}</td>
                      <td className="py-2.5 px-3 text-right text-orange-600 dark:text-orange-300 font-semibold">
                        {st.waitingTime}
                      </td>
                      <td className="py-2.5 px-3 text-right">{st.turnaroundTime}</td>
                      <td className="py-2.5 px-3 text-right">{st.responseTime}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* Multi-Algorithm Comparison Table */}
      {comparison && (
        <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F2DFCE] dark:border-[#3D302A] flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Identical Workload Algorithm Comparison (Quantum = {quantum})
            </h2>
            <span className="text-xs text-[#856B5E]">Computed deterministically via Web Worker</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] dark:text-[#E7D2C3] border-b border-[#F2DFCE] dark:border-[#3D302A]">
                <tr>
                  <th className="py-2.5 px-4">Algorithm</th>
                  <th className="py-2.5 px-4 text-right">Avg Wait</th>
                  <th className="py-2.5 px-4 text-right">Avg Turnaround</th>
                  <th className="py-2.5 px-4 text-right">Avg Response</th>
                  <th className="py-2.5 px-4 text-right">CPU Util.</th>
                  <th className="py-2.5 px-4 text-right">Context Switches</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A] font-mono tabular-nums">
                {(() => {
                  const bestWait = Math.min(...comparison.map((c) => c.metrics.avgWaitingTime));
                  return comparison.map((row) => (
                    <tr
                      key={row.algorithm}
                      onClick={() => setAlgorithm(row.algorithm)}
                      className={`cursor-pointer ${
                        row.algorithm === algorithm
                          ? 'bg-[#FFF2E2] dark:bg-rose-950/40'
                          : 'hover:bg-[#FFF8F0] dark:hover:bg-[#2A211D]'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-sans font-medium text-[#1F1612] dark:text-[#FFF7ED]">
                        {SCHEDULER_LABELS[row.algorithm]}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right ${
                          row.metrics.avgWaitingTime === bestWait
                            ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                            : ''
                        }`}
                      >
                        {row.metrics.avgWaitingTime}
                      </td>
                      <td className="py-2.5 px-4 text-right">{row.metrics.avgTurnaroundTime}</td>
                      <td className="py-2.5 px-4 text-right">{row.metrics.avgResponseTime}</td>
                      <td className="py-2.5 px-4 text-right">{row.metrics.cpuUtilization}%</td>
                      <td className="py-2.5 px-4 text-right">{row.metrics.contextSwitches}</td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
