import React, { useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import {
  ALL_DISK_ALGORITHMS,
  DEFAULT_DISK_REQUESTS,
  DISK_ALGORITHM_LABELS,
  compareDiskAlgorithms,
  runDiskScheduler,
} from '../engine/disk/diskEngine';
import { DiskSchedulingAlgorithm } from '../engine/types';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const DiskLabWorkspace: React.FC = () => {
  const requests = useOSForgeStore((s) => s.diskRequests);
  const head = useOSForgeStore((s) => s.diskHead);
  const algorithm = useOSForgeStore((s) => s.diskAlgorithm);
  const direction = useOSForgeStore((s) => s.diskDirection);
  const setDiskConfig = useOSForgeStore((s) => s.setDiskConfig);
  const saveExperiment = useOSForgeStore((s) => s.saveExperiment);

  const [reqInput, setReqInput] = useState(requests.join(', '));
  const [maxCylinder, setMaxCylinder] = useState(199);

  const parsedRequests = useMemo(
    () =>
      reqInput
        .split(/[\s,]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= maxCylinder),
    [reqInput, maxCylinder]
  );

  const result = useMemo(
    () => runDiskScheduler(parsedRequests, head, algorithm, maxCylinder, direction),
    [parsedRequests, head, algorithm, maxCylinder, direction]
  );

  const comparison = useMemo(
    () => compareDiskAlgorithms(parsedRequests, head, maxCylinder, direction),
    [parsedRequests, head, maxCylinder, direction]
  );

  const bestSeek = Math.min(...comparison.map((c) => c.totalSeekDistance));

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`Cylinders 0–${maxCylinder} · Initial Head: ${head} · Direction: ${direction === 'up' ? 'Ascending' : 'Descending'}`}
        title="Disk Scheduling Lab"
        description="Simulate disk-arm seek trajectories across FCFS, SSTF, SCAN, C-SCAN, LOOK, and C-LOOK, and compare total cylinder head movement on identical I/O queues."
        actions={
          <button
            type="button"
            onClick={() =>
              saveExperiment(
                `Disk ${algorithm.toUpperCase()} (Seek ${result.totalSeekDistance})`,
                'disk',
                `Head ${head}, Queue [${parsedRequests.join(', ')}]`,
                { algorithm, head, direction, requests: parsedRequests, totalSeek: result.totalSeekDistance }
              )
            }
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1F1612] dark:text-[#FFF7ED] bg-white dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] rounded-lg hover:bg-[#FFF8F0]"
          >
            <Save className="w-3.5 h-3.5" />
            Save Experiment
          </button>
        }
      />

      {/* Controls */}
      <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-5 space-y-1">
          <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">
            Cylinder Request Queue (comma separated)
          </label>
          <input
            type="text"
            value={reqInput}
            onChange={(e) => {
              setReqInput(e.target.value);
              const parsed = e.target.value
                .split(/[\s,]+/)
                .map((x) => Number(x.trim()))
                .filter((n) => Number.isInteger(n) && n >= 0);
              if (parsed.length > 0) setDiskConfig({ requests: parsed });
            }}
            className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] font-mono text-xs"
          />
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Initial Head</label>
          <input
            type="number"
            min={0}
            max={maxCylinder}
            value={head}
            onChange={(e) => setDiskConfig({ head: Number(e.target.value) })}
            className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] font-mono text-xs tabular-nums"
          />
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Max Cylinder</label>
          <input
            type="number"
            min={50}
            max={999}
            value={maxCylinder}
            onChange={(e) => setMaxCylinder(Number(e.target.value))}
            className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] font-mono text-xs tabular-nums"
          />
        </div>

        <div className="lg:col-span-3 flex items-center gap-2">
          <select
            value={direction}
            onChange={(e) => setDiskConfig({ direction: e.target.value as 'up' | 'down' })}
            className="flex-1 h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-xs"
          >
            <option value="up">Direction: Up (0 -&gt; Max)</option>
            <option value="down">Direction: Down (Max -&gt; 0)</option>
          </select>
          <button
            type="button"
            onClick={() => {
              setReqInput(DEFAULT_DISK_REQUESTS.join(', '));
              setDiskConfig({ requests: DEFAULT_DISK_REQUESTS, head: 53, direction: 'up' });
            }}
            className="h-9 px-3 text-xs font-medium border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0]"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Algorithm Selector Tabs */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {ALL_DISK_ALGORITHMS.map((alg) => (
          <button
            key={alg}
            type="button"
            onClick={() => setDiskConfig({ algorithm: alg })}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              algorithm === alg
                ? 'bg-orange-600 text-white'
                : 'bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] text-[#5C473C] dark:text-[#E7D2C3]'
            }`}
          >
            {DISK_ALGORITHM_LABELS[alg]}
          </button>
        ))}
      </div>

      {/* Head Movement SVG Trajectory Chart */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Disk Head Movement Trajectory — {DISK_ALGORITHM_LABELS[algorithm]}
          </h2>
          <div className="font-mono text-xs tabular-nums text-orange-700 dark:text-orange-300 font-semibold">
            Total Seek: {result.totalSeekDistance} cylinders · Avg: {result.averageSeekDistance} / req
          </div>
        </div>

        <svg
          viewBox={`0 0 700 ${Math.max(220, result.sequence.length * 28 + 50)}`}
          className="w-full h-auto rounded-lg bg-[#FFF8F0] dark:bg-[#1B1512] border border-[#F7E6D4] dark:border-[#3B2E27]"
          role="img"
          aria-label="Disk Scheduling Head Movement Graph"
        >
          {(() => {
            const padX = 42;
            const width = 620;
            const scaleX = (cyl: number) => padX + (cyl / Math.max(1, maxCylinder)) * width;
            const ticks = [0, Math.round(maxCylinder * 0.25), Math.round(maxCylinder * 0.5), Math.round(maxCylinder * 0.75), maxCylinder];

            const points = result.sequence.map((cyl, idx) => ({
              x: scaleX(cyl),
              y: 44 + idx * 26,
              cyl,
            }));

            return (
              <g>
                {/* Top axis */}
                <line x1={padX} y1={28} x2={padX + width} y2={28} stroke="#FDBA74" strokeWidth="1.5" />
                {ticks.map((t) => (
                  <g key={t}>
                    <line
                      x1={scaleX(t)}
                      y1={24}
                      x2={scaleX(t)}
                      y2={44 + Math.max(1, result.sequence.length) * 26}
                      stroke="#F2DFCE"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={scaleX(t)}
                      y={18}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#856B5E"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {t}
                    </text>
                  </g>
                ))}

                {/* Polyline connecting head visits */}
                <polyline
                  fill="none"
                  stroke="#EA580C"
                  strokeWidth="2.2"
                  points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                />

                {/* Nodes */}
                {points.map((p, idx) => (
                  <g key={idx}>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={idx === 0 ? 5.5 : 4.2}
                      fill={idx === 0 ? '#E11D48' : '#EA580C'}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <text
                      x={p.x + 8}
                      y={p.y + 4}
                      fontSize="10"
                      fontWeight="600"
                      fill="#1F1612"
                      className="dark:fill-orange-200"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {p.cyl}
                    </text>
                  </g>
                ))}
              </g>
            );
          })()}
        </svg>

        <div className="text-xs font-mono text-[#5C473C] dark:text-[#E7D2C3]">
          Service order: {result.sequence.join(' -> ')}
        </div>
      </section>

      {/* Comparison Matrix */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F2DFCE] dark:border-[#3D302A]">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            All 6 Disk Algorithms Comparison
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] border-b border-[#F2DFCE] dark:border-[#3D302A]">
              <tr>
                <th className="py-2.5 px-4">Algorithm</th>
                <th className="py-2.5 px-4 text-right">Total Seek Distance</th>
                <th className="py-2.5 px-4 text-right">Average Seek</th>
                <th className="py-2.5 px-4">Head Visit Order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
              {comparison.map((row) => (
                <tr
                  key={row.algorithm}
                  onClick={() => setDiskConfig({ algorithm: row.algorithm as DiskSchedulingAlgorithm })}
                  className={`cursor-pointer ${
                    row.algorithm === algorithm ? 'bg-[#FFF2E2] dark:bg-rose-950/40' : 'hover:bg-[#FFF8F0]'
                  }`}
                >
                  <td className="py-2.5 px-4 font-medium text-[#1F1612] dark:text-[#FFF7ED] whitespace-nowrap">
                    {DISK_ALGORITHM_LABELS[row.algorithm]}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                      row.totalSeekDistance === bestSeek ? 'text-emerald-700 font-bold' : ''
                    }`}
                  >
                    {row.totalSeekDistance}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.averageSeekDistance}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-[#856B5E] truncate max-w-md">
                    {row.sequence.join(' -> ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
