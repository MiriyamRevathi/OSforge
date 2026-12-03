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
