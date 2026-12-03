import React from 'react';
import {
  ArrowRight,
  Cpu,
  FolderTree,
  GraduationCap,
  Layers,
  MemoryStick,
  Play,
  Plus,
  Terminal,
} from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { PROJECT_TEMPLATES } from '../engine/runtime/simulationRuntime';
import { calculateMemoryStats } from '../engine/memory/memoryEngine';
import { getVfsDiskStats } from '../engine/filesystem/vfsEngine';
import { GUIDED_LESSONS, PRACTICAL_CHALLENGES } from '../data/learningContent';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';
import { WorkspaceId } from '../engine/types';

export const HomeWorkspace: React.FC = () => {
  const projects = useOSForgeStore((s) => s.projects);
  const activeProjectId = useOSForgeStore((s) => s.activeProjectId);
  const selectProject = useOSForgeStore((s) => s.selectProject);
  const createFromTemplate = useOSForgeStore((s) => s.createFromTemplate);
  const setActiveWorkspace = useOSForgeStore((s) => s.setActiveWorkspace);
  const sim = useOSForgeStore((s) => s.simulation);
  const learningProgress = useOSForgeStore((s) => s.learningProgress);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const mem = calculateMemoryStats(sim.memory);
  const disk = getVfsDiskStats(sim.vfs);
  const runningProcs = sim.processes.filter((p) => p.state === 'Running').length;
  const activeProcs = sim.processes.filter((p) => p.state !== 'Terminated').length;

  const totalCurriculum = GUIDED_LESSONS.length + PRACTICAL_CHALLENGES.length;
  const completedCurriculum =
    learningProgress.completedLessons.length + learningProgress.completedChallenges.length;
  const progressPercent = Math.round((completedCurriculum / totalCurriculum) * 100);

  const quickLabs: { id: WorkspaceId; title: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'kernel', title: 'Kernel Architecture', subtitle: 'Inspect rings & subsystem boundaries', icon: Layers },
    { id: 'scheduler', title: 'CPU Scheduling', subtitle: 'Gantt charts & 8 algorithms', icon: Cpu },
    { id: 'memory', title: 'Memory & Paging', subtitle: 'TLB, multi-level tables & eviction', icon: MemoryStick },
    { id: 'filesystem', title: 'Virtual Filesystem', subtitle: 'Inodes, permissions & disk blocks', icon: FolderTree },
    { id: 'terminal', title: 'OS Terminal', subtitle: 'Safe local virtual shell commands', icon: Terminal },
    { id: 'learning', title: 'Learning Challenges', subtitle: `${completedCurriculum}/${totalCurriculum} completed`, icon: GraduationCap },
  ];

  return (
    <div className="space-y-8">
      <WorkspaceHeader
        meta="Virtual Operating System Laboratory · Local Browser Simulation"
        title="OSForge Engineering Workstation"
        description="Design virtual OS configurations, simulate CPU schedulers, trace page-table translations, inspect filesystems, and experiment with IPC deadlocks entirely in your browser."
        actions={
          <>
            <button
              type="button"
              onClick={() => setActiveWorkspace('designer')}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New OS Project
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspace('scheduler')}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#1F1612] dark:text-[#FFF7ED] bg-white dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] hover:bg-[#FFF8F0] rounded-lg transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 text-rose-600 dark:text-orange-300" />
              Resume Simulation
            </button>
          </>
        }
      />

      {/* Active System Overview Strip (Full-Width 4-Column KPIs) */}
      <section aria-label="Active simulation telemetry" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">Active Project</div>
          <div className="text-lg font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED] truncate">
            {activeProject.name}
          </div>
          <div className="text-xs text-[#5C473C] dark:text-[#E7D2C3] capitalize">
            {activeProject.config.kernelArchitecture} · {activeProject.config.cpuArchitecture.toUpperCase()} {activeProject.config.wordSize}-bit
          </div>
        </div>

        <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">Processes &amp; Clock</div>
          <div className="text-lg font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED]">
            {activeProcs} active · Tick {sim.tick}
          </div>
          <div className="text-xs text-[#5C473C] dark:text-[#E7D2C3] tabular-nums">
            {runningProcs} running on {activeProject.config.cpuCores} virtual core(s)
          </div>
        </div>

        <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">Memory &amp; Storage</div>
          <div className="text-lg font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED]">
            {mem.usedPercent}% RAM · {disk.usedPercent}% Disk
          </div>
          <div className="text-xs text-[#5C473C] dark:text-[#E7D2C3] tabular-nums">
            {mem.occupiedFrames}/{sim.memory.totalFrames} frames · {disk.usedBlocks}/{disk.totalBlocks} blocks
          </div>
        </div>

        <div className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#856B5E] dark:text-[#B89D8B]">Learning Progress</div>
          <div className="text-lg font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED]">
            {progressPercent}% complete
          </div>
          <div className="w-full h-1.5 bg-[#FFEDD5] dark:bg-[#3B2E27] rounded-full overflow-hidden mt-1">
            <div
              className="h-full bg-rose-500 transition-all duration-200"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main 2-column grid: Recent Projects + Quick Lab Access */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Saved Projects & Recent Activity */}
        <section className="lg:col-span-7 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#F2DFCE] dark:border-[#3D302A] flex items-center justify-between">
            <div>
              <h2 className="text-base font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                Recent OS Projects
              </h2>
              <p className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
                Persisted locally in browser IndexedDB · Click to load into simulator
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveWorkspace('library')}
              className="text-xs font-medium text-orange-600 dark:text-orange-300 hover:underline whitespace-nowrap"
            >
              Manage library
            </button>
          </div>
          <div className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
            {projects.slice(0, 5).map((p) => {
              const isCurrent = p.id === activeProjectId;
              return (
                <div
                  key={p.id}
                  className={`px-5 py-3.5 flex items-center justify-between gap-4 transition-colors ${
                    isCurrent ? 'bg-[#FFF8F0] dark:bg-[#2E241F]' : 'hover:bg-[#FFF8F0] dark:hover:bg-[#2A211D]'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectProject(p.id)}
                        className="text-sm font-semibold text-[#1F1612] dark:text-[#FFF7ED] hover:text-orange-600 truncate text-left"
                      >
                        {p.name}
                      </button>
                      {isCurrent && (
                        <span className="text-xs font-medium text-rose-600 dark:text-orange-300">
                          · Active
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#856B5E] dark:text-[#B89D8B] truncate">
                      {p.config.kernelArchitecture} · {p.config.cpuCores} cores · {p.config.ramSizeMB} MB RAM · {p.config.defaultScheduler.toUpperCase()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        selectProject(p.id);
                        setActiveWorkspace('designer');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-[#1F1612] dark:text-[#FFF7ED] border border-[#F0CFB0] dark:border-[#57453C] rounded-lg hover:bg-[#FFEDD5] dark:hover:bg-[#3B2E27] transition-colors whitespace-nowrap"
                    >
                      Configure
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Interactive Lab Launchpad */}
        <section className="lg:col-span-5 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Engineering Laboratories
            </h2>
            <p className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
              Jump straight into an interactive OS subsystem
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {quickLabs.map((lab) => {
              const Icon = lab.icon;
              return (
                <button
                  key={lab.id}
                  type="button"
                  onClick={() => setActiveWorkspace(lab.id)}
                  className="p-3 text-left rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] hover:border-orange-400 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <Icon className="w-4 h-4 text-orange-600 dark:text-orange-300" />
                    <ArrowRight className="w-3.5 h-3.5 text-[#856B5E]" />
                  </div>
                  <div className="text-sm font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                    {lab.title}
                  </div>
                  <div className="text-xs text-[#856B5E] dark:text-[#B89D8B] leading-snug">
                    {lab.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Quick-Start Architecture Templates */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Quick-Start OS Architecture Templates
          </h2>
          <p className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
            Instantiate pre-validated virtual hardware profiles to compare monolithic, microkernel, hybrid, and embedded designs.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {PROJECT_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-rose-600 dark:text-orange-300">
                  {tpl.tagline}
                </div>
                <h3 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                  {tpl.name}
                </h3>
                <p className="text-xs text-[#5C473C] dark:text-[#E7D2C3] leading-relaxed">
                  {tpl.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  createFromTemplate(tpl.id);
                  setActiveWorkspace('designer');
                }}
                className="w-full py-2 px-3 text-xs font-medium text-orange-700 dark:text-orange-200 bg-[#FFEDD5] dark:bg-[#3B2E27] hover:bg-[#FED7AA] dark:hover:bg-[#4E3D34] rounded-lg transition-colors"
              >
                Use Template
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Simulation Activity */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Recent Simulation Activity
          </h2>
          <span className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
            Simulation only · Does not modify host OS
          </span>
        </div>
        <div className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
          {sim.events.slice(0, 6).map((ev) => (
            <div key={ev.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono tabular-nums text-[#856B5E] shrink-0">Tick {ev.tick}</span>
                <span className="text-[#1F1612] dark:text-[#FFF7ED] truncate">{ev.message}</span>
              </div>
              <span className="font-mono text-[11px] text-[#856B5E] shrink-0">
                {ev.type.replace('_', ' ')}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
