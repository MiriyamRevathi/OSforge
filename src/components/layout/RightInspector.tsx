import React from 'react';
import { X } from 'lucide-react';
import { useOSForgeStore } from '../../store/useOSForgeStore';
import { calculateMemoryStats } from '../../engine/memory/memoryEngine';
import { getVfsDiskStats } from '../../engine/filesystem/vfsEngine';

export const RightInspector: React.FC = () => {
  const open = useOSForgeStore((s) => s.inspectorOpen);
  const toggleInspector = useOSForgeStore((s) => s.toggleInspector);
  const projects = useOSForgeStore((s) => s.projects);
  const activeProjectId = useOSForgeStore((s) => s.activeProjectId);
  const sim = useOSForgeStore((s) => s.simulation);
  const target = useOSForgeStore((s) => s.inspectorTarget);

  if (!open) return null;

  const project = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const mem = calculateMemoryStats(sim.memory);
  const disk = getVfsDiskStats(sim.vfs);
  const inspectedProcess =
    target.kind === 'process'
      ? sim.processes.find((p) => p.pid === target.id) ?? sim.processes[0]
      : sim.processes.find((p) => p.state === 'Running') ?? sim.processes[0];

  return (
    <aside className="hidden xl:flex flex-col w-[290px] shrink-0 bg-white dark:bg-[#221B18] border-l border-[#F2DFCE] dark:border-[#3D302A] overflow-y-auto">
      <div className="h-12 px-4 flex items-center justify-between border-b border-[#F2DFCE] dark:border-[#3D302A] shrink-0">
        <span className="text-xs font-semibold font-display text-[#1F1612] dark:text-[#FFF7ED]">
          Live State Inspector
        </span>
        <button
          type="button"
          onClick={toggleInspector}
          aria-label="Close inspector"
          className="p-1 rounded-md text-[#856B5E] hover:bg-[#FFEDD5] dark:hover:bg-[#2E241F]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 space-y-5 text-xs">
        {/* Active Project Hardware Summary */}
        <section className="space-y-2">
          <h3 className="font-semibold text-[#1F1612] dark:text-[#FFF7ED]">Hardware Profile</h3>
          <dl className="grid grid-cols-2 gap-y-1.5 gap-x-2 text-[12px]">
            <dt className="text-[#856B5E] dark:text-[#B89D8B]">Kernel</dt>
            <dd className="text-right font-medium capitalize text-[#1F1612] dark:text-[#FFF7ED]">
              {project.config.kernelArchitecture}
            </dd>
            <dt className="text-[#856B5E] dark:text-[#B89D8B]">ISA / Word</dt>
            <dd className="text-right font-mono tabular-nums text-[#1F1612] dark:text-[#FFF7ED]">
              {project.config.cpuArchitecture.toUpperCase()} {project.config.wordSize}b
            </dd>
            <dt className="text-[#856B5E] dark:text-[#B89D8B]">CPU Cores</dt>
            <dd className="text-right font-mono tabular-nums text-[#1F1612] dark:text-[#FFF7ED]">
              {project.config.cpuCores}
            </dd>
            <dt className="text-[#856B5E] dark:text-[#B89D8B]">RAM Frames</dt>
            <dd className="text-right font-mono tabular-nums text-[#1F1612] dark:text-[#FFF7ED]">
              {mem.occupiedFrames}/{sim.memory.totalFrames} ({mem.usedPercent}%)
            </dd>
            <dt className="text-[#856B5E] dark:text-[#B89D8B]">Disk Blocks</dt>
            <dd className="text-right font-mono tabular-nums text-[#1F1612] dark:text-[#FFF7ED]">
              {disk.usedBlocks}/{disk.totalBlocks} ({disk.usedPercent}%)
            </dd>
            <dt className="text-[#856B5E] dark:text-[#B89D8B]">Active User</dt>
            <dd className="text-right font-mono text-[#1F1612] dark:text-[#FFF7ED]">
              {sim.security.currentUser} (R{sim.security.currentRing})
            </dd>
          </dl>
        </section>

        <hr className="border-[#F2DFCE] dark:border-[#3D302A]" />

        {/* Selected PCB Snapshot */}
        {inspectedProcess && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                PCB · PID {inspectedProcess.pid}
              </h3>
              <span className="font-mono text-[11px] text-rose-600 dark:text-orange-300">
                {inspectedProcess.state}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-y-1.5 gap-x-2 text-[12px]">
              <dt className="text-[#856B5E] dark:text-[#B89D8B]">Name</dt>
              <dd className="text-right font-mono truncate text-[#1F1612] dark:text-[#FFF7ED]">
                {inspectedProcess.name}
              </dd>
              <dt className="text-[#856B5E] dark:text-[#B89D8B]">PPID / Priority</dt>
              <dd className="text-right font-mono tabular-nums">
                {inspectedProcess.ppid} / P{inspectedProcess.priority}
              </dd>
              <dt className="text-[#856B5E] dark:text-[#B89D8B]">Burst Rem.</dt>
              <dd className="text-right font-mono tabular-nums">
                {inspectedProcess.remainingBurst} / {inspectedProcess.cpuBurst}
              </dd>
              <dt className="text-[#856B5E] dark:text-[#B89D8B]">PC Register</dt>
              <dd className="text-right font-mono tabular-nums">
                0x{inspectedProcess.registers.pc.toString(16).toUpperCase()}
              </dd>
              <dt className="text-[#856B5E] dark:text-[#B89D8B]">SP Register</dt>
              <dd className="text-right font-mono tabular-nums">
                0x{inspectedProcess.registers.sp.toString(16).toUpperCase()}
              </dd>
              <dt className="text-[#856B5E] dark:text-[#B89D8B]">Memory</dt>
              <dd className="text-right font-mono tabular-nums">
                {inspectedProcess.memoryKB} KB
              </dd>
            </dl>
          </section>
        )}

        <hr className="border-[#F2DFCE] dark:border-[#3D302A]" />

        {/* Recent Simulation Events */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-[#1F1612] dark:text-[#FFF7ED]">Event Stream</h3>
            <span className="font-mono text-[11px] text-[#856B5E] tabular-nums">
              {sim.events.length} events
            </span>
          </div>
          <div className="space-y-2">
            {sim.events.slice(0, 7).map((ev) => (
              <div
                key={ev.id}
                className="p-2 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] space-y-0.5"
              >
                <div className="flex items-center justify-between text-[11px] text-[#856B5E] dark:text-[#B89D8B] font-mono tabular-nums">
                  <span>{ev.type.replace('_', ' ')}</span>
                  <span>T{ev.tick}</span>
                </div>
                <p className="text-[11px] text-[#1F1612] dark:text-[#F2DFCE] leading-snug">
                  {ev.message}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
};
