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
