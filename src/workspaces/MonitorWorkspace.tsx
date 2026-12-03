import React, { useEffect, useRef } from 'react';
import { Play, Pause, StepForward } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { computeMetricsSample } from '../engine/metrics/metricsEngine';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

const SparklineCanvas: React.FC<{
  values: number[];
  color: string;
  fillColor: string;
  label: string;
  maxVal?: number;
}> = ({ values, color, fillColor, label, maxVal = 100 }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle horizontal grid lines
    ctx.strokeStyle = 'rgba(234, 88, 12, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const pts = values.length > 0 ? values : [0];
    const stepX = pts.length > 1 ? w / (pts.length - 1) : w;

    ctx.beginPath();
    pts.forEach((v, idx) => {
      const x = pts.length === 1 ? w : idx * stepX;
      const clamped = Math.min(maxVal, Math.max(0, v));
      const y = h - (clamped / Math.max(1, maxVal)) * (h - 14) - 7;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Area fill
    ctx.lineTo(pts.length === 1 ? w : (pts.length - 1) * stepX, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
  }, [values, color, fillColor, maxVal]);

  return (
    <canvas
      ref={canvasRef}
      width={420}
      height={120}
      aria-label={label}
      className="w-full h-[120px] rounded-lg bg-[#FFF8F0] dark:bg-[#1B1512] border border-[#F7E6D4] dark:border-[#3B2E27]"
    />
  );
};

export const MonitorWorkspace: React.FC = () => {
  const projects = useOSForgeStore((s) => s.projects);
  const activeProjectId = useOSForgeStore((s) => s.activeProjectId);
  const sim = useOSForgeStore((s) => s.simulation);
  const startSimulation = useOSForgeStore((s) => s.startSimulation);
  const pauseSimulation = useOSForgeStore((s) => s.pauseSimulation);
  const stepSimulation = useOSForgeStore((s) => s.stepSimulation);

  const project = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const current = computeMetricsSample(sim, project.config);
  const history = sim.metricsHistory.length > 0 ? sim.metricsHistory : [current];

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`Live Simulator Telemetry · Tick ${sim.tick} · 100% Derived From Actual Kernel State`}
        title="Performance Monitor"
        description="Observe real-time CPU core utilization, process queue distribution, RAM occupancy, page faults, disk usage, I/O operations, and context switches computed strictly from the active simulator."
        actions={
          <>
            <button
              type="button"
              onClick={sim.running ? pauseSimulation : startSimulation}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg whitespace-nowrap"
            >
              {sim.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {sim.running ? 'Pause Clock' : 'Run Clock'}
            </button>
            <button
              type="button"
              onClick={stepSimulation}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#2E241F] border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0] whitespace-nowrap"
            >
              <StepForward className="w-3.5 h-3.5" />
              Step +1
            </button>
          </>
        }
      />

      {/* Primary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'CPU Utilization', value: `${current.cpuUtilization}%` },
          { label: 'RAM Occupancy', value: `${current.memoryUsedPercent}%` },
          { label: 'Page Faults', value: `${current.pageFaults}` },
          { label: 'TLB Hit Rate', value: `${current.tlbHitRate}%` },
          { label: 'Disk Blocks', value: `${current.diskUsedPercent}%` },
          { label: 'Context Switches', value: `${current.contextSwitches}` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-3.5"
          >
            <div className="text-[11px] text-[#856B5E] dark:text-[#B89D8B]">{kpi.label}</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Real-time Canvas Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold">CPU Utilization History (%)</h2>
            <span className="font-mono text-xs tabular-nums text-orange-600 dark:text-orange-300">
              Now: {current.cpuUtilization}%
            </span>
          </div>
          <SparklineCanvas
            values={history.map((h) => h.cpuUtilization)}
            color="#EA580C"
            fillColor="rgba(234, 88, 12, 0.18)"
            label="CPU Utilization History Chart"
          />
        </section>

        <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold">Physical RAM Usage History (%)</h2>
            <span className="font-mono text-xs tabular-nums text-rose-600 dark:text-orange-300">
              Now: {current.memoryUsedPercent}%
            </span>
          </div>
          <SparklineCanvas
            values={history.map((h) => h.memoryUsedPercent)}
            color="#E11D48"
            fillColor="rgba(225, 29, 72, 0.16)"
            label="Memory Utilization History Chart"
          />
        </section>
      </div>

      {/* Per-Core Activity + Process Queue Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-display font-semibold">
            Per-Core Activity ({project.config.cpuCores} Virtual Cores)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {current.coreLoads.map((load, coreIdx) => {
              const procOnCore = sim.processes.find((p) => p.state === 'Running' && p.coreId === coreIdx);
              return (
                <div
                  key={coreIdx}
                  className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span>Core {coreIdx}</span>
                    <span className={load > 0 ? 'text-emerald-700 font-semibold' : 'text-[#856B5E]'}>
                      {load}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F7E6D4] dark:bg-[#3D302A] overflow-hidden">
                    <div
                      className="h-full bg-orange-600 transition-all duration-150"
                      style={{ width: `${load}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono text-[#856B5E] truncate">
                    {procOnCore ? `P${procOnCore.pid} (${procOnCore.name})` : 'Idle'}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-6 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-display font-semibold">Scheduler &amp; I/O Counters</h2>
          <dl className="grid grid-cols-2 gap-y-2.5 text-xs font-mono tabular-nums">
            <dt className="font-sans text-[#856B5E]">Running Processes</dt>
            <dd className="text-right font-semibold text-emerald-700">{current.runningCount}</dd>
            <dt className="font-sans text-[#856B5E]">Ready Queue Length</dt>
            <dd className="text-right font-semibold">{current.readyCount}</dd>
            <dt className="font-sans text-[#856B5E]">Waiting (Blocked on I/O)</dt>
            <dd className="text-right font-semibold">{current.waitingCount}</dd>
            <dt className="font-sans text-[#856B5E]">Terminated Processes</dt>
            <dd className="text-right font-semibold">{current.terminatedCount}</dd>
            <dt className="font-sans text-[#856B5E]">Total I/O Operations</dt>
            <dd className="text-right font-semibold">{current.ioOperations}</dd>
            <dt className="font-sans text-[#856B5E]">Active Scheduler Policy</dt>
            <dd className="text-right font-semibold uppercase">{project.config.defaultScheduler}</dd>
          </dl>
        </section>
      </div>
    </div>
  );
};
