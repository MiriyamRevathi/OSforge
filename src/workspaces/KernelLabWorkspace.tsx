import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Power } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import {
  ARCHITECTURE_COMPARISON,
  KERNEL_COMPONENTS,
  analyzeKernelConfiguration,
  getComponentPlacement,
} from '../engine/kernel/kernelEngine';
import { KernelArchitecture, KernelComponentId } from '../engine/types';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

const NODE_POSITIONS: Record<KernelComponentId, { x: number; y: number }> = {
  syscall_interface: { x: 320, y: 122 },
  process_manager: { x: 115, y: 215 },
  cpu_scheduler: { x: 320, y: 215 },
  memory_manager: { x: 525, y: 215 },
  vfs: { x: 115, y: 315 },
  ipc_subsystem: { x: 320, y: 315 },
  security_subsystem: { x: 525, y: 315 },
  device_drivers: { x: 210, y: 405 },
  interrupt_handler: { x: 430, y: 405 },
};

export const KernelLabWorkspace: React.FC = () => {
  const projects = useOSForgeStore((s) => s.projects);
  const activeProjectId = useOSForgeStore((s) => s.activeProjectId);
  const updateActiveProject = useOSForgeStore((s) => s.updateActiveProject);
  const toggleKernelComponent = useOSForgeStore((s) => s.toggleKernelComponent);

  const project = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const [selectedId, setSelectedId] = useState<KernelComponentId>('syscall_interface');
  const [previewArch, setPreviewArch] = useState<KernelArchitecture>(project.config.kernelArchitecture);

  const selected = KERNEL_COMPONENTS.find((c) => c.id === selectedId) ?? KERNEL_COMPONENTS[0];
  const disabledSet = new Set(project.disabledKernelComponents);
  const impact = analyzeKernelConfiguration(previewArch, project.disabledKernelComponents);

  const applyArchitecture = (arch: KernelArchitecture) => {
    setPreviewArch(arch);
    updateActiveProject({
      config: { ...project.config, kernelArchitecture: arch },
    });
  };

  const getNodeCoords = (id: KernelComponentId) => {
    const comp = KERNEL_COMPONENTS.find((c) => c.id === id)!;
    const placement = getComponentPlacement(comp, previewArch);
    const base = NODE_POSITIONS[id];
    if (placement === 'user') {
      // Relocate user-space servers above the Ring 3 / Ring 0 boundary for Microkernel / Hybrid
      if (id === 'vfs') return { x: 130, y: 48 };
      if (id === 'device_drivers') return { x: 320, y: 48 };
      if (id === 'security_subsystem') return { x: 510, y: 48 };
    }
    return base;
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`Active Kernel: ${previewArch.toUpperCase()} · Ring 3 / Ring 0 Interactive Architecture`}
        title="Kernel Architecture Lab"
        description="Inspect user-mode vs kernel-mode privilege boundaries, click subsystems to trace dependencies, toggle simulated components, and compare monolithic, microkernel, hybrid, and modular kernels."
        actions={
          <div className="flex items-center gap-1 p-1 bg-[#FFEDD5] dark:bg-[#2E241F] rounded-lg">
            {(['monolithic', 'microkernel', 'hybrid', 'modular'] as KernelArchitecture[]).map((arch) => (
              <button
                key={arch}
                type="button"
                onClick={() => applyArchitecture(arch)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  previewArch === arch
                    ? 'bg-white dark:bg-orange-600 text-orange-950 dark:text-white shadow-sm'
                    : 'text-[#5C473C] dark:text-[#E7D2C3] hover:text-[#1F1612]'
                }`}
              >
                {arch}
              </button>
            ))}
          </div>
        }
      />

      {/* Real-time Architectural Metrics derived from configuration */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4">
          <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">Active Subsystems</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
            {impact.activeCount} / {KERNEL_COMPONENTS.length}
          </div>
        </div>
        <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4">
          <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">User-Space Servers</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
            {impact.userSpaceServiceCount} · Ring 3
          </div>
        </div>
        <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4">
          <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">Est. Syscall Latency</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
            {impact.estimatedSyscallOverheadUs} µs
          </div>
        </div>
        <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4">
          <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">Fault Isolation Index</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
            {impact.faultIsolationScore} / 100
          </div>
        </div>
      </div>

      {/* Interactive SVG Diagram + Component Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Interactive Privilege Ring &amp; Dependency Map
            </h2>
            <span className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
              Click any subsystem to inspect
            </span>
          </div>

          <svg
            viewBox="0 0 640 460"
            className="w-full h-auto rounded-lg bg-[#FFF8F0] dark:bg-[#1B1512] border border-[#F7E6D4] dark:border-[#3B2E27]"
            role="img"
            aria-label="Interactive OS Kernel Architecture Diagram"
          >
            {/* User Mode Band */}
            <rect x="14" y="12" width="612" height="90" rx="8" fill="#FFEDD5" className="dark:fill-[#2E241F]" />
            <text x="26" y="30" fontSize="11" fontWeight="600" fill="#C2410C" className="dark:fill-orange-300">
              USER MODE (RING 3) — Applications, Shell &amp; Microkernel Servers
            </text>

            {/* Boundary Line */}
            <line x1="14" y1="122" x2="626" y2="122" stroke="#E11D48" strokeDasharray="6 4" strokeWidth="1.5" />

            {/* Kernel Mode Band */}
            <rect x="14" y="148" width="612" height="298" rx="8" fill="#FFFFFF" stroke="#F0CFB0" className="dark:fill-[#221B18] dark:stroke-[#3D302A]" />
            <text x="26" y="168" fontSize="11" fontWeight="600" fill="#9A3412" className="dark:fill-orange-300">
              KERNEL MODE (RING 0) — Privileged Core Subsystems &amp; Hardware Abstraction
            </text>

            {/* Dependency Edges */}
            {KERNEL_COMPONENTS.map((comp) => {
              const from = getNodeCoords(comp.id);
              return comp.dependencies.map((depId) => {
                const to = getNodeCoords(depId);
                const isRelated = selectedId === comp.id || selectedId === depId;
                const broken = !disabledSet.has(comp.id) && disabledSet.has(depId);
                return (
                  <line
                    key={`${comp.id}-${depId}`}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={broken ? '#DC2626' : isRelated ? '#E11D48' : '#FDBA74'}
                    strokeWidth={isRelated || broken ? 2.2 : 1.1}
                    strokeDasharray={broken ? '4 3' : undefined}
                    opacity={isRelated || broken ? 1 : 0.65}
                  />
                );
              });
            })}

            {/* Subsystem Nodes */}
            {KERNEL_COMPONENTS.map((comp) => {
              const pos = getNodeCoords(comp.id);
              const isSelected = comp.id === selectedId;
              const isDisabled = disabledSet.has(comp.id);
              const placement = getComponentPlacement(comp, previewArch);
              return (
                <g
                  key={comp.id}
                  onClick={() => setSelectedId(comp.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedId(comp.id);
                  }}
                >
                  <rect
                    x={pos.x - 76}
                    y={pos.y - 24}
                    width="152"
                    height="48"
                    rx="8"
                    fill={
                      isDisabled
                        ? '#F5F5F4'
                        : isSelected
                          ? '#EA580C'
                          : placement === 'user'
                            ? '#FFFFFF'
                            : '#FFF2E2'
                    }
                    stroke={isDisabled ? '#A8A29E' : isSelected ? '#9A3412' : '#E11D48'}
                    strokeWidth={isSelected ? 2.2 : 1.2}
                    strokeDasharray={isDisabled ? '4 2' : undefined}
                  />
                  <text
                    x={pos.x}
                    y={pos.y - 3}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="600"
                    fill={isDisabled ? '#78716C' : isSelected ? '#FFFFFF' : '#1F1612'}
                  >
                    {comp.shortName}
                  </text>
                  <text
                    x={pos.x}
                    y={pos.y + 13}
                    textAnchor="middle"
                    fontSize="10"
                    fill={isDisabled ? '#A8A29E' : isSelected ? '#F0CFB0' : '#856B5E'}
                  >
                    {isDisabled ? 'Disabled' : placement === 'user' ? 'User Server (R3)' : placement === 'boundary' ? 'Trap Gate' : 'Kernel (R0)'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Subsystem Inspector */}
        <div className="lg:col-span-5 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-rose-600 dark:text-orange-300">
                {getComponentPlacement(selected, previewArch) === 'user'
                  ? 'User Space Server (Ring 3)'
                  : selected.ring === 'boundary'
                    ? 'Privilege Boundary Interface'
                    : 'Kernel Mode Subsystem (Ring 0)'}
              </div>
              <h3 className="text-lg font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                {selected.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => toggleKernelComponent(selected.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                disabledSet.has(selected.id)
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                  : 'bg-[#FFF8F0] dark:bg-[#2E241F] text-[#1F1612] dark:text-[#FFF7ED] border-[#F0CFB0] hover:bg-red-50 hover:text-red-700 hover:border-red-300'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {disabledSet.has(selected.id) ? 'Enable' : 'Disable'}
            </button>
          </div>

          <p className="text-xs text-[#5C473C] dark:text-[#E7D2C3] leading-relaxed">
            {selected.description}
          </p>

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED]">Responsibilities</h4>
            <ul className="space-y-1 text-xs text-[#5C473C] dark:text-[#E7D2C3] list-disc pl-4">
              {selected.responsibilities.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED]">Exposed Interfaces</h4>
            <div className="font-mono text-xs text-orange-700 dark:text-orange-300 bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] rounded-lg p-2.5">
              {selected.interfaces.join('  ·  ')}
            </div>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED]">Dependencies</h4>
            {selected.dependencies.length === 0 ? (
              <div className="text-xs text-[#856B5E]">Root hardware interface — no upstream dependencies.</div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {selected.dependencies.map((depId) => {
                  const dep = KERNEL_COMPONENTS.find((c) => c.id === depId)!;
                  const missing = disabledSet.has(depId);
                  return (
                    <button
                      key={depId}
                      type="button"
                      onClick={() => setSelectedId(depId)}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                        missing
                          ? 'bg-red-50 text-red-700 border-red-300'
                          : 'bg-[#FFF8F0] dark:bg-[#2E241F] text-[#1F1612] dark:text-[#FFF7ED] border-[#F0CFB0]'
                      }`}
                    >
                      {dep.shortName} {missing ? '(Disabled!)' : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Impact Analysis */}
          <div className="pt-3 border-t border-[#F2DFCE] dark:border-[#3D302A] space-y-2">
            <h4 className="text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Live Configuration Impact
            </h4>
            {impact.degradedCapabilities.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>All kernel subsystems and dependencies are nominal.</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                {impact.degradedCapabilities.map((msg, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{msg}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Monolithic vs Microkernel vs Hybrid Comparison Matrix */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#F2DFCE] dark:border-[#3D302A]">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Kernel Architecture Comparison Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] dark:text-[#E7D2C3] border-b border-[#F2DFCE] dark:border-[#3D302A]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Architecture</th>
                <th className="py-2.5 px-4 font-semibold">Ring 0 Services</th>
                <th className="py-2.5 px-4 font-semibold">Ring 3 Services</th>
                <th className="py-2.5 px-4 font-semibold">Syscall Latency</th>
                <th className="py-2.5 px-4 font-semibold">Fault Isolation</th>
                <th className="py-2.5 px-4 font-semibold">Reference Systems</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
              {ARCHITECTURE_COMPARISON.map((row) => (
                <tr
                  key={row.architecture}
                  className={
                    row.architecture === previewArch
                      ? 'bg-[#FFF2E2] dark:bg-rose-950/40'
                      : 'hover:bg-[#FFF8F0] dark:hover:bg-[#2A211D]'
                  }
                >
                  <td className="py-3 px-4 font-semibold text-[#1F1612] dark:text-[#FFF7ED] whitespace-nowrap">
                    {row.label}
                  </td>
                  <td className="py-3 px-4 text-[#5C473C] dark:text-[#E7D2C3]">{row.kernelSpaceServices}</td>
                  <td className="py-3 px-4 text-[#5C473C] dark:text-[#E7D2C3]">{row.userSpaceServices}</td>
                  <td className="py-3 px-4 text-[#5C473C] dark:text-[#E7D2C3]">{row.syscallLatencyRelative}</td>
                  <td className="py-3 px-4 text-[#5C473C] dark:text-[#E7D2C3]">{row.faultIsolation}</td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[#856B5E] dark:text-[#B89D8B]">{row.examples}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
