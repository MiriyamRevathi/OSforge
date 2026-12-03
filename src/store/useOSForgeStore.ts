import { create } from 'zustand';
import {
  DiskSchedulingAlgorithm,
  FilesystemAllocationMethod,
  IoTransferMode,
  KernelComponentId,
  LearningProgress,
  OSProject,
  OSProjectConfig,
  PageReplacementAlgorithm,
  ProcessState,
  ResourceGraphEdge,
  SavedExperiment,
  SchedulerProcessInput,
  SchedulingAlgorithm,
  SimulationSnapshot,
  SimulationState,
  UserPreferences,
  WorkspaceId,
} from '../engine/types';
import {
  PROJECT_TEMPLATES,
  createInitialSimulationState,
  createProjectFromTemplate,
  stepSimulationTick,
} from '../engine/runtime/simulationRuntime';
import {
  DEFAULT_LEARNING_PROGRESS,
  DEFAULT_PREFERENCES,
  dbClearAllData,
  dbDeleteExperiment,
  dbDeleteProject,
  dbDeleteSnapshot,
  dbGetAllExperiments,
  dbGetAllProjects,
  dbGetAllSnapshots,
  dbGetLearningProgress,
  dbGetPreferences,
  dbSaveExperiment,
  dbSaveLearningProgress,
  dbSavePreferences,
  dbSaveProject,
  dbSaveSnapshot,
  getSeedProjects,
  parseImportJson,
  serializeExportBundle,
} from '../storage/indexedDb';
import {
  cloneVirtualProcess,
  createVirtualProcess,
  transitionProcessState,
} from '../engine/process/processEngine';
import {
  allocateProcessMemory,
  deallocateProcessMemory,
  translateVirtualAddress,
} from '../engine/memory/memoryEngine';
import {
  vfsCloseFd,
  vfsCopyFile,
  vfsCreateNode,
  vfsDeleteNode,
  vfsMoveOrRename,
  vfsOpenFile,
  vfsRebuildAllocation,
  vfsUpdatePermissions,
  vfsWriteFile,
} from '../engine/filesystem/vfsEngine';
import {
  mqReceive,
  mqSend,
  mutexLock,
  mutexUnlock,
  pipeRead,
  pipeWrite,
  semaphoreSignal,
  semaphoreWait,
  shmWrite,
  stepProducerConsumer,
} from '../engine/ipc/ipcEngine';
import { executeSyscall } from '../engine/syscalls/syscallEngine';
import { clearDeviceBuffer, setDeviceMode, triggerDeviceIo } from '../engine/devices/deviceEngine';
import { checkPrivilegedOperation } from '../engine/security/securityEngine';
import { executeTerminalCommand } from '../engine/terminal/terminalEngine';
import { DEFAULT_SCHEDULER_WORKLOAD } from '../engine/scheduler/schedulerEngine';
import { DEFAULT_DISK_REQUESTS } from '../engine/disk/diskEngine';
import { FilePermissions } from '../engine/types';

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  timestamp: number;
  read: boolean;
}

export interface InspectorTarget {
  kind: 'process' | 'kernel' | 'frame' | 'vfs' | 'device' | 'none';
  id: string | number | null;
}

interface OSForgeStore {
  hydrated: boolean;
  activeWorkspace: WorkspaceId;
  sidebarCollapsed: boolean;
  inspectorOpen: boolean;
  commandPaletteOpen: boolean;
  inspectorTarget: InspectorTarget;
  notifications: NotificationItem[];

  projects: OSProject[];
  activeProjectId: string;
  simulation: SimulationState;
  experiments: SavedExperiment[];
  snapshots: SimulationSnapshot[];
  learningProgress: LearningProgress;
  preferences: UserPreferences;

  // Shared Lab States (also testable by Learning Challenges)
  schedulerWorkload: SchedulerProcessInput[];
  schedulerAlgorithm: SchedulingAlgorithm;
  schedulerQuantum: number;
  diskRequests: number[];
  diskHead: number;
  diskAlgorithm: DiskSchedulingAlgorithm;
  diskDirection: 'up' | 'down';

  // Lifecycle & Navigation
  initStore: () => Promise<void>;
  setActiveWorkspace: (ws: WorkspaceId) => void;
  toggleSidebar: () => void;
  toggleInspector: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setInspectorTarget: (target: InspectorTarget) => void;
  pushNotification: (title: string, detail: string, severity?: NotificationItem['severity']) => void;
  markAllNotificationsRead: () => void;

  // Project Management
  selectProject: (projectId: string) => void;
  createProject: (name: string, description: string, config: OSProjectConfig, templateId?: string) => void;
  createFromTemplate: (templateId: string) => void;
  updateActiveProject: (updates: Partial<Pick<OSProject, 'name' | 'description' | 'config'>>) => void;
  duplicateProject: (projectId: string) => void;
  deleteProject: (projectId: string) => void;
  toggleKernelComponent: (componentId: KernelComponentId) => void;

  // Simulation Clock
  startSimulation: () => void;
  pauseSimulation: () => void;
  stepSimulation: () => void;
  resetSimulation: () => void;
  captureSnapshot: (label?: string) => void;
  restoreSnapshot: (snapshotId: string) => void;
  deleteSnapshot: (snapshotId: string) => void;

  // Process Lab
  spawnProcess: (params: {
    name: string;
    ppid?: number;
    priority: number;
    arrivalTime: number;
    cpuBurst: number;
    ioBurst: number;
    memoryKB: number;
  }) => void;
  changeProcessState: (pid: number, target: ProcessState, reason: string) => void;
  cloneProcess: (pid: number) => void;

  // Scheduler Lab
  setSchedulerWorkload: (workload: SchedulerProcessInput[]) => void;
  setSchedulerAlgorithm: (alg: SchedulingAlgorithm) => void;
  setSchedulerQuantum: (q: number) => void;

  // Memory Lab
  allocateMemForProcess: (pid: number, sizeKB: number) => void;
  freeMemForProcess: (pid: number) => void;
  setMemoryReplacementPolicy: (alg: PageReplacementAlgorithm) => void;
  runAddressTranslation: (pid: number, virtualAddress: number, isWrite?: boolean) => ReturnType<typeof translateVirtualAddress>['result'];

  // VFS Lab
  vfsCreate: (path: string, type: 'file' | 'directory', content?: string) => string | null;
  vfsWrite: (path: string, content: string) => string | null;
  vfsDelete: (path: string) => string | null;
  vfsMove: (src: string, dst: string) => string | null;
  vfsCopy: (src: string, dst: string) => string | null;
  vfsChmod: (inode: number, perms: FilePermissions, owner?: string) => void;
  vfsOpen: (path: string, pid: number, mode: 'r' | 'w' | 'rw') => string | null;
  vfsClose: (fd: number) => void;
  setVfsAllocationMethod: (method: FilesystemAllocationMethod) => void;

  // Disk Lab
  setDiskConfig: (updates: Partial<{ requests: number[]; head: number; algorithm: DiskSchedulingAlgorithm; direction: 'up' | 'down' }>) => void;

  // IPC Lab
  ipcPipeWrite: (pipeId: string, msg: string) => string | null;
  ipcPipeRead: (pipeId: string) => string;
  ipcMqSend: (queueId: string, senderPid: number, type: string, payload: string) => string | null;
  ipcMqReceive: (queueId: string) => string;
  ipcShmWrite: (shmId: string, key: string, value: string) => void;
  ipcSemWait: (semId: string, pid: number) => boolean;
  ipcSemSignal: (semId: string) => void;
  ipcMutexLock: (mutexId: string, pid: number) => boolean;
  ipcMutexUnlock: (mutexId: string) => void;
  ipcSendSignal: (fromPid: number, toPid: number, sig: 'SIGTERM' | 'SIGSTOP' | 'SIGCONT' | 'SIGUSR1' | 'SIGKILL') => void;
  ipcTogglePcSync: (sync: boolean) => void;
  ipcStepProducerConsumer: (action: 'produce' | 'consume' | 'concurrent_race') => void;
  ipcSetResourceEdges: (edges: ResourceGraphEdge[]) => void;

  // Syscalls, Devices, Security, Terminal
  invokeSyscall: (name: string, args: Record<string, string | number>, callerPid?: number) => ReturnType<typeof executeSyscall>['record'];
  triggerDevice: (deviceId: string, payload: string, mode?: IoTransferMode) => string;
  changeDeviceMode: (deviceId: string, mode: IoTransferMode) => void;
  flushDeviceBuffer: (deviceId: string) => void;
  switchSecurityUser: (username: string) => void;
  switchSecurityRing: (ring: 0 | 3) => void;
  testPrivilegedOp: (op: 'MODIFY_PAGE_TABLE' | 'DIRECT_DISK_IO' | 'LOAD_KERNEL_DRIVER' | 'SEND_SIGNAL_ANY' | 'USER_READ_FILE') => { allowed: boolean; reason: string };
  runTerminalLine: (cmd: string) => { output: string; isError: boolean; clear?: boolean };

  // Experiments, Learning, Preferences, Backup
  saveExperiment: (name: string, lab: WorkspaceId, notes: string, payload: Record<string, unknown>) => void;
  deleteExperiment: (id: string) => void;
  completeChallenge: (challengeId: string) => void;
  completeLesson: (lessonId: string) => void;
  recordQuizAnswer: (quizId: string, optionIndex: number) => void;
  updatePreferences: (updates: Partial<UserPreferences>) => void;
  exportAllJson: () => string;
  exportProjectJson: (projectId: string) => string;
  importJsonPayload: (raw: string) => { ok: boolean; message: string };
  resetAllLocalData: () => Promise<void>;
}

const initialSeedProjects = getSeedProjects();
const initialActiveProject = initialSeedProjects[0];

export const useOSForgeStore = create<OSForgeStore>((set, get) => ({
  hydrated: false,
  activeWorkspace: 'home',
  sidebarCollapsed: false,
  inspectorOpen: true,
  commandPaletteOpen: false,
  inspectorTarget: { kind: 'process', id: 1 },
  notifications: [
    {
      id: 'welcome-notif',
      title: 'Virtual Simulation Environment Ready',
      detail: 'All kernels, filesystems, and devices run locally in your browser with IndexedDB persistence.',
      severity: 'info',
      timestamp: Date.now(),
      read: false,
    },
  ],

  projects: initialSeedProjects,
  activeProjectId: initialActiveProject.id,
  simulation: createInitialSimulationState(initialActiveProject),
  experiments: [],
  snapshots: [],
  learningProgress: DEFAULT_LEARNING_PROGRESS,
  preferences: DEFAULT_PREFERENCES,

  schedulerWorkload: DEFAULT_SCHEDULER_WORKLOAD,
  schedulerAlgorithm: initialActiveProject.config.defaultScheduler,
  schedulerQuantum: initialActiveProject.config.timeQuantum,
  diskRequests: DEFAULT_DISK_REQUESTS,
  diskHead: 53,
  diskAlgorithm: 'scan',
  diskDirection: 'up',

  initStore: async () => {
    const [storedProjects, experiments, snapshots, learningProgress, preferences] = await Promise.all([
      dbGetAllProjects(),
      dbGetAllExperiments(),
      dbGetAllSnapshots(),
      dbGetLearningProgress(),
      dbGetPreferences(),
    ]);

    let projects = storedProjects;
    if (projects.length === 0) {
      projects = getSeedProjects();
      for (const p of projects) {
        dbSaveProject(p).catch(() => {});
      }
    }

    const active = projects[0];
    set({
      hydrated: true,
      projects,
      activeProjectId: active.id,
      simulation: createInitialSimulationState(active),
      schedulerAlgorithm: active.config.defaultScheduler,
      schedulerQuantum: active.config.timeQuantum,
      experiments,
      snapshots,
      learningProgress,
      preferences,
      inspectorOpen: preferences.showInspectorByDefault,
    });
  },

  setActiveWorkspace: (ws) => set({ activeWorkspace: ws }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  toggleInspector: () => set((s) => ({ inspectorOpen: !s.inspectorOpen })),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setInspectorTarget: (target) => set({ inspectorTarget: target }),

  pushNotification: (title, detail, severity = 'info') =>
    set((s) => ({
      notifications: [
        {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          detail,
          severity,
          timestamp: Date.now(),
          read: false,
        },
        ...s.notifications,
      ].slice(0, 30),
    })),

  markAllNotificationsRead: () =>
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, read: true })),
    })),

  selectProject: (projectId) => {
    const proj = get().projects.find((p) => p.id === projectId);
    if (!proj) return;
    set({
      activeProjectId: proj.id,
      simulation: createInitialSimulationState(proj),
      schedulerAlgorithm: proj.config.defaultScheduler,
      schedulerQuantum: proj.config.timeQuantum,
      inspectorTarget: { kind: 'process', id: 1 },
    });
    get().pushNotification('Project Loaded', `Switched simulation context to "${proj.name}".`, 'info');
  },

  createProject: (name, description, config, templateId) => {
    const now = Date.now();
    const project: OSProject = {
      id: `proj-${now}-${Math.floor(Math.random() * 10000)}`,
      name: name.trim(),
      description: description.trim(),
      createdAt: now,
      updatedAt: now,
      templateId,
      config,
      disabledKernelComponents: [],
    };
    set((s) => ({
      projects: [project, ...s.projects],
      activeProjectId: project.id,
      simulation: createInitialSimulationState(project),
      schedulerAlgorithm: project.config.defaultScheduler,
      schedulerQuantum: project.config.timeQuantum,
    }));
    dbSaveProject(project).catch(() => {});
    get().pushNotification('OS Project Created', `Initialized "${project.name}" locally in IndexedDB.`, 'success');
  },

  createFromTemplate: (templateId) => {
    const tpl = PROJECT_TEMPLATES.find((t) => t.id === templateId) ?? PROJECT_TEMPLATES[0];
    const proj = createProjectFromTemplate(tpl);
    set((s) => ({
      projects: [proj, ...s.projects],
      activeProjectId: proj.id,
      simulation: createInitialSimulationState(proj),
      schedulerAlgorithm: proj.config.defaultScheduler,
      schedulerQuantum: proj.config.timeQuantum,
    }));
    dbSaveProject(proj).catch(() => {});
    get().pushNotification('Template Created', `Created "${proj.name}" from ${tpl.name} template.`, 'success');
  },

  updateActiveProject: (updates) => {
    const state = get();
    const current = state.projects.find((p) => p.id === state.activeProjectId);
    if (!current) return;
    const updated: OSProject = {
      ...current,
      ...updates,
      updatedAt: Date.now(),
    };
    const nextProjects = state.projects.map((p) => (p.id === updated.id ? updated : p));
    const shouldReinitSim = Boolean(updates.config);
    set({
      projects: nextProjects,
      simulation: shouldReinitSim ? createInitialSimulationState(updated) : state.simulation,
      schedulerAlgorithm: updated.config.defaultScheduler,
      schedulerQuantum: updated.config.timeQuantum,
    });
    if (state.preferences.autoSave) {
      dbSaveProject(updated).catch(() => {});
    }
  },

  duplicateProject: (projectId) => {
    const src = get().projects.find((p) => p.id === projectId);
    if (!src) return;
    const now = Date.now();
    const copy: OSProject = {
      ...src,
      id: `proj-${now}-${Math.floor(Math.random() * 10000)}`,
      name: `${src.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
      config: {
        ...src.config,
        devices: src.config.devices.map((d) => ({ ...d })),
      },
      disabledKernelComponents: [...src.disabledKernelComponents],
    };
    set((s) => ({
      projects: [copy, ...s.projects],
      activeProjectId: copy.id,
      simulation: createInitialSimulationState(copy),
    }));
    dbSaveProject(copy).catch(() => {});
    get().pushNotification('Project Duplicated', `Created "${copy.name}".`, 'success');
  },

  deleteProject: (projectId) => {
    const state = get();
    if (state.projects.length <= 1) {
      state.pushNotification('Cannot Delete', 'At least one OS project must remain in the workspace.', 'warning');
      return;
    }
    const remaining = state.projects.filter((p) => p.id !== projectId);
    const nextActive =
      state.activeProjectId === projectId ? remaining[0] : remaining.find((p) => p.id === state.activeProjectId) ?? remaining[0];
    set({
      projects: remaining,
      activeProjectId: nextActive.id,
      simulation:
        state.activeProjectId === projectId ? createInitialSimulationState(nextActive) : state.simulation,
    });
    dbDeleteProject(projectId).catch(() => {});
    state.pushNotification('Project Removed', 'Deleted project from local IndexedDB storage.', 'info');
  },

  toggleKernelComponent: (componentId) => {
    const state = get();
    const active = state.projects.find((p) => p.id === state.activeProjectId);
    if (!active) return;
    const exists = active.disabledKernelComponents.includes(componentId);
    const disabledKernelComponents = exists
      ? active.disabledKernelComponents.filter((id) => id !== componentId)
      : [...active.disabledKernelComponents, componentId];
    const updated: OSProject = {
      ...active,
      disabledKernelComponents,
      updatedAt: Date.now(),
    };
    set({
      projects: state.projects.map((p) => (p.id === updated.id ? updated : p)),
    });
    dbSaveProject(updated).catch(() => {});
  },

  startSimulation: () =>
    set((s) => ({ simulation: { ...s.simulation, running: true } })),

  pauseSimulation: () =>
    set((s) => ({ simulation: { ...s.simulation, running: false } })),

  stepSimulation: () => {
    const state = get();
    const active = state.projects.find((p) => p.id === state.activeProjectId);
    if (!active) return;
    const nextSim = stepSimulationTick(state.simulation, active);
    set({ simulation: nextSim });
  },

  resetSimulation: () => {
    const state = get();
    const active = state.projects.find((p) => p.id === state.activeProjectId);
    if (!active) return;
    set({ simulation: createInitialSimulationState(active) });
    state.pushNotification('Simulation Reset', `Clock reset to tick 0 for "${active.name}".`, 'info');
  },

  captureSnapshot: (label) => {
    const state = get();
    const active = state.projects.find((p) => p.id === state.activeProjectId);
    if (!active) return;
    const lastMetrics = state.simulation.metricsHistory[state.simulation.metricsHistory.length - 1];
    const snap: SimulationSnapshot = {
      id: `snap-${Date.now()}`,
      projectId: active.id,
      label: label?.trim() || `${active.name} @ Tick ${state.simulation.tick}`,
      tick: state.simulation.tick,
      createdAt: Date.now(),
      processCount: state.simulation.processes.length,
      memoryUsedPercent: lastMetrics?.memoryUsedPercent ?? 0,
      stateJson: JSON.stringify({ ...state.simulation, running: false }),
    };
    set((s) => ({ snapshots: [snap, ...s.snapshots].slice(0, 30) }));
    dbSaveSnapshot(snap).catch(() => {});
    state.pushNotification('Snapshot Saved', `Captured "${snap.label}" locally.`, 'success');
  },

  restoreSnapshot: (snapshotId) => {
    const snap = get().snapshots.find((s) => s.id === snapshotId);
    if (!snap) return;
    try {
      const parsed = JSON.parse(snap.stateJson) as SimulationState;
      set({ simulation: { ...parsed, running: false } });
      get().pushNotification('Snapshot Restored', `Restored state from "${snap.label}".`, 'success');
    } catch {
      get().pushNotification('Restore Failed', 'Snapshot payload could not be parsed.', 'error');
    }
  },

  deleteSnapshot: (snapshotId) => {
    set((s) => ({ snapshots: s.snapshots.filter((sn) => sn.id !== snapshotId) }));
    dbDeleteSnapshot(snapshotId).catch(() => {});
  },

  spawnProcess: (params) => {
    const state = get();
    const active = state.projects.find((p) => p.id === state.activeProjectId);
    if (!active) return;
    if (state.simulation.processes.filter((p) => p.state !== 'Terminated').length >= active.config.maxProcesses) {
      state.pushNotification('Process Limit Reached', `Max processes (${active.config.maxProcesses}) reached.`, 'warning');
      return;
    }
    const pid = state.simulation.nextPid;
    const proc = createVirtualProcess({
      pid,
      ppid: params.ppid ?? 1,
      name: params.name,
      owner: state.simulation.security.currentUser,
      priority: params.priority,
      arrivalTime: params.arrivalTime,
      cpuBurst: params.cpuBurst,
      ioBurst: params.ioBurst,
      memoryKB: params.memoryKB,
      initialState: params.arrivalTime <= state.simulation.tick ? 'Ready' : 'New',
    });
    const alloc = allocateProcessMemory(
      state.simulation.memory,
      pid,
      proc.name,
      proc.memoryKB,
      state.simulation.tick
    );
    set((s) => ({
      simulation: {
        ...s.simulation,
        nextPid: pid + 1,
        processes: [...s.simulation.processes, proc],
        memory: alloc.state,
        processHistory: [
          {
            id: `ph-${s.simulation.tick}-${pid}-spawn`,
            tick: s.simulation.tick,
            pid,
            processName: proc.name,
            fromState: null,
            toState: proc.state,
            reason: 'Spawned from Process Management Lab',
          },
          ...s.simulation.processHistory,
        ].slice(0, 120),
      },
      inspectorTarget: { kind: 'process', id: pid },
    }));
  },

  changeProcessState: (pid, target, reason) => {
    const state = get();
    const proc = state.simulation.processes.find((p) => p.pid === pid);
    if (!proc) return;
    const tr = transitionProcessState(proc, target, state.simulation.tick, reason);
    if (tr.error) {
      state.pushNotification('Invalid State Transition', tr.error, 'warning');
      return;
    }
    const nextMemory =
      target === 'Terminated'
        ? deallocateProcessMemory(state.simulation.memory, pid)
        : state.simulation.memory;
    set((s) => ({
      simulation: {
        ...s.simulation,
        processes: s.simulation.processes.map((p) => (p.pid === pid ? tr.process : p)),
        processHistory: tr.event
          ? [tr.event, ...s.simulation.processHistory].slice(0, 120)
          : s.simulation.processHistory,
        memory: nextMemory,
      },
    }));
  },

  cloneProcess: (pid) => {
    const state = get();
    const parent = state.simulation.processes.find((p) => p.pid === pid && p.state !== 'Terminated');
    if (!parent) return;
    const newPid = state.simulation.nextPid;
    const cloned = cloneVirtualProcess(parent, newPid, state.simulation.tick);
    const alloc = allocateProcessMemory(
      state.simulation.memory,
      newPid,
      cloned.process.name,
      cloned.process.memoryKB,
      state.simulation.tick
    );
    set((s) => ({
      simulation: {
        ...s.simulation,
        nextPid: newPid + 1,
        processes: [...s.simulation.processes, cloned.process],
        processHistory: [cloned.event, ...s.simulation.processHistory].slice(0, 120),
        memory: alloc.state,
      },
      inspectorTarget: { kind: 'process', id: newPid },
    }));
  },

  setSchedulerWorkload: (workload) => set({ schedulerWorkload: workload }),
  setSchedulerAlgorithm: (alg) => set({ schedulerAlgorithm: alg }),
  setSchedulerQuantum: (q) => set({ schedulerQuantum: Math.max(1, Math.min(32, q)) }),

  allocateMemForProcess: (pid, sizeKB) => {
    const state = get();
    const proc = state.simulation.processes.find((p) => p.pid === pid);
    if (!proc) return;
    const res = allocateProcessMemory(state.simulation.memory, pid, proc.name, sizeKB, state.simulation.tick);
    if (res.error) {
      state.pushNotification('Memory Allocation Failed', res.error, 'warning');
      return;
    }
    set((s) => ({ simulation: { ...s.simulation, memory: res.state } }));
  },

  freeMemForProcess: (pid) =>
    set((s) => ({
      simulation: { ...s.simulation, memory: deallocateProcessMemory(s.simulation.memory, pid) },
    })),

  setMemoryReplacementPolicy: (alg) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        memory: { ...s.simulation.memory, replacementAlgorithm: alg },
      },
    })),

  runAddressTranslation: (pid, virtualAddress, isWrite = false) => {
    const state = get();
    const translated = translateVirtualAddress(
      state.simulation.memory,
      pid,
      virtualAddress,
      state.simulation.tick,
      isWrite
    );
    if (translated.error || !translated.result) {
      state.pushNotification('Translation Error', translated.error ?? 'Failed to translate address.', 'warning');
      return null;
    }
    set((s) => ({
      simulation: {
        ...s.simulation,
        memory: translated.state,
      },
    }));
    return translated.result;
  },

  vfsCreate: (path, type, content = '') => {
    const state = get();
    const res = vfsCreateNode(state.simulation.vfs, path, type, state.simulation.security.currentUser, content);
    if (res.error) return res.error;
    set((s) => ({
      simulation: {
        ...s.simulation,
        vfs: res.state,
        totalIoOperations: s.simulation.totalIoOperations + 1,
      },
    }));
    return null;
  },

  vfsWrite: (path, content) => {
    const state = get();
    const res = vfsWriteFile(state.simulation.vfs, path, content, false);
    if (res.error) return res.error;
    set((s) => ({
      simulation: {
        ...s.simulation,
        vfs: res.state,
        totalIoOperations: s.simulation.totalIoOperations + 1,
      },
    }));
    return null;
  },

  vfsDelete: (path) => {
    const state = get();
    const res = vfsDeleteNode(state.simulation.vfs, path);
    if (res.error) return res.error;
    set((s) => ({
      simulation: {
        ...s.simulation,
        vfs: res.state,
        totalIoOperations: s.simulation.totalIoOperations + 1,
      },
    }));
    return null;
  },

  vfsMove: (src, dst) => {
    const state = get();
    const res = vfsMoveOrRename(state.simulation.vfs, src, dst);
    if (res.error) return res.error;
    set((s) => ({ simulation: { ...s.simulation, vfs: res.state } }));
    return null;
  },

  vfsCopy: (src, dst) => {
    const state = get();
    const res = vfsCopyFile(state.simulation.vfs, src, dst);
    if (res.error) return res.error;
    set((s) => ({
      simulation: {
        ...s.simulation,
        vfs: res.state,
        totalIoOperations: s.simulation.totalIoOperations + 1,
      },
    }));
    return null;
  },

  vfsChmod: (inode, perms, owner) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        vfs: vfsUpdatePermissions(s.simulation.vfs, inode, perms, owner),
      },
    })),

  vfsOpen: (path, pid, mode) => {
    const res = vfsOpenFile(get().simulation.vfs, path, pid, mode);
    if (res.error) return res.error;
    set((s) => ({ simulation: { ...s.simulation, vfs: res.state } }));
    return null;
  },

  vfsClose: (fd) =>
    set((s) => ({ simulation: { ...s.simulation, vfs: vfsCloseFd(s.simulation.vfs, fd) } })),

  setVfsAllocationMethod: (method) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        vfs: vfsRebuildAllocation(s.simulation.vfs, method),
      },
    })),

  setDiskConfig: (updates) =>
    set((s) => ({
      diskRequests: updates.requests ?? s.diskRequests,
      diskHead: updates.head ?? s.diskHead,
      diskAlgorithm: updates.algorithm ?? s.diskAlgorithm,
      diskDirection: updates.direction ?? s.diskDirection,
    })),

  ipcPipeWrite: (pipeId, msg) => {
    const res = pipeWrite(get().simulation.ipc, pipeId, msg);
    if (res.error) return res.error;
    set((s) => ({ simulation: { ...s.simulation, ipc: res.state } }));
    return null;
  },

  ipcPipeRead: (pipeId) => {
    const res = pipeRead(get().simulation.ipc, pipeId);
    if (res.error) return res.error;
    set((s) => ({ simulation: { ...s.simulation, ipc: res.state } }));
    return `Read: "${res.value}"`;
  },

  ipcMqSend: (queueId, senderPid, type, payload) => {
    const res = mqSend(get().simulation.ipc, queueId, senderPid, type, payload, get().simulation.tick);
    if (res.error) return res.error;
    set((s) => ({ simulation: { ...s.simulation, ipc: res.state } }));
    return null;
  },

  ipcMqReceive: (queueId) => {
    const res = mqReceive(get().simulation.ipc, queueId);
    if (res.error) return res.error;
    set((s) => ({ simulation: { ...s.simulation, ipc: res.state } }));
    return res.message ?? 'Empty';
  },

  ipcShmWrite: (shmId, key, value) =>
    set((s) => ({
      simulation: { ...s.simulation, ipc: shmWrite(s.simulation.ipc, shmId, key, value) },
    })),

  ipcSemWait: (semId, pid) => {
    const res = semaphoreWait(get().simulation.ipc, semId, pid);
    set((s) => ({ simulation: { ...s.simulation, ipc: res.state } }));
    return res.blocked;
  },

  ipcSemSignal: (semId) => {
    const res = semaphoreSignal(get().simulation.ipc, semId);
    set((s) => ({ simulation: { ...s.simulation, ipc: res.state } }));
  },

  ipcMutexLock: (mutexId, pid) => {
    const res = mutexLock(get().simulation.ipc, mutexId, pid);
    set((s) => ({ simulation: { ...s.simulation, ipc: res.state } }));
    return res.acquired;
  },

  ipcMutexUnlock: (mutexId) => {
    const res = mutexUnlock(get().simulation.ipc, mutexId);
    set((s) => ({ simulation: { ...s.simulation, ipc: res.state } }));
  },

  ipcSendSignal: (fromPid, toPid, sig) => {
    const state = get();
    const target = state.simulation.processes.find((p) => p.pid === toPid);
    let effect = `Delivered ${sig} to PID ${toPid}.`;
    let nextProcesses = state.simulation.processes;
    let nextMemory = state.simulation.memory;

    if (target) {
      if (sig === 'SIGTERM' || sig === 'SIGKILL') {
        const tr = transitionProcessState(target, 'Terminated', state.simulation.tick, `Signal ${sig} from PID ${fromPid}`);
        nextProcesses = state.simulation.processes.map((p) => (p.pid === toPid ? tr.process : p));
        nextMemory = deallocateProcessMemory(state.simulation.memory, toPid);
        effect = `PID ${toPid} (${target.name}) terminated on ${sig}.`;
      } else if (sig === 'SIGSTOP' && target.state !== 'Terminated') {
        const tr = transitionProcessState(target, 'Suspended', state.simulation.tick, `Signal SIGSTOP from PID ${fromPid}`);
        if (!tr.error) {
          nextProcesses = state.simulation.processes.map((p) => (p.pid === toPid ? tr.process : p));
          effect = `PID ${toPid} (${target.name}) suspended.`;
        }
      } else if (sig === 'SIGCONT' && target.state === 'Suspended') {
        const tr = transitionProcessState(target, 'Ready', state.simulation.tick, `Signal SIGCONT from PID ${fromPid}`);
        if (!tr.error) {
          nextProcesses = state.simulation.processes.map((p) => (p.pid === toPid ? tr.process : p));
          effect = `PID ${toPid} (${target.name}) resumed to Ready.`;
        }
      } else {
        effect = `User signal ${sig} handled by PID ${toPid} (${target.name}).`;
      }
    } else {
      effect = `ESRCH: PID ${toPid} not found.`;
    }

    set((s) => ({
      simulation: {
        ...s.simulation,
        processes: nextProcesses,
        memory: nextMemory,
        ipc: {
          ...s.simulation.ipc,
          signals: [
            {
              id: `sig-${Date.now()}`,
              tick: s.simulation.tick,
              fromPid,
              toPid,
              signal: sig,
              handled: Boolean(target),
              effect,
            },
            ...s.simulation.ipc.signals,
          ].slice(0, 30),
        },
      },
    }));
  },

  ipcTogglePcSync: (sync) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        ipc: {
          ...s.simulation.ipc,
          producerConsumer: {
            ...s.simulation.ipc.producerConsumer,
            synchronized: sync,
            log: [
              sync
                ? 'Enabled Mutex + Semaphore synchronization for Producer-Consumer.'
                : 'Disabled synchronization — concurrent accesses can now cause lost-update race conditions.',
              ...s.simulation.ipc.producerConsumer.log,
            ].slice(0, 12),
          },
        },
      },
    })),

  ipcStepProducerConsumer: (action) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        ipc: stepProducerConsumer(s.simulation.ipc, action),
      },
    })),

  ipcSetResourceEdges: (edges) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        ipc: {
          ...s.simulation.ipc,
          resourceEdges: edges,
        },
      },
    })),

  invokeSyscall: (name, args, callerPid = 3) => {
    const state = get();
    const active = state.projects.find((p) => p.id === state.activeProjectId);
    const res = executeSyscall(
      state.simulation,
      name,
      args,
      callerPid,
      active?.disabledKernelComponents ?? []
    );
    set({ simulation: res.state });
    return res.record;
  },

  triggerDevice: (deviceId, payload, mode) => {
    const state = get();
    const res = triggerDeviceIo(
      state.simulation.devices,
      state.simulation.interrupts,
      deviceId,
      payload,
      state.simulation.tick,
      mode
    );
    set((s) => ({
      simulation: {
        ...s.simulation,
        devices: res.devices,
        interrupts: res.interrupts,
        totalIoOperations: s.simulation.totalIoOperations + 1,
      },
    }));
    return res.message;
  },

  changeDeviceMode: (deviceId, mode) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        devices: setDeviceMode(s.simulation.devices, deviceId, mode),
      },
    })),

  flushDeviceBuffer: (deviceId) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        devices: clearDeviceBuffer(s.simulation.devices, deviceId),
      },
    })),

  switchSecurityUser: (username) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        security: { ...s.simulation.security, currentUser: username },
      },
    })),

  switchSecurityRing: (ring) =>
    set((s) => ({
      simulation: {
        ...s.simulation,
        security: { ...s.simulation.security, currentRing: ring },
      },
    })),

  testPrivilegedOp: (op) => {
    const state = get();
    const res = checkPrivilegedOperation(state.simulation.security, op, state.simulation.tick);
    set((s) => ({
      simulation: {
        ...s.simulation,
        security: res.state,
      },
    }));
    return { allowed: res.allowed, reason: res.reason };
  },

  runTerminalLine: (cmd) => {
    const state = get();
    const active = state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0];
    const res = executeTerminalCommand(cmd, state.simulation, active);
    set({ simulation: res.state });
    return { output: res.output, isError: res.isError, clear: res.clear };
  },

  saveExperiment: (name, lab, notes, payload) => {
    const exp: SavedExperiment = {
      id: `exp-${Date.now()}`,
      projectId: get().activeProjectId,
      name: name.trim() || `${lab} experiment`,
      lab,
      createdAt: Date.now(),
      notes,
      payload,
    };
    set((s) => ({ experiments: [exp, ...s.experiments] }));
    dbSaveExperiment(exp).catch(() => {});
    get().pushNotification('Experiment Saved', `Saved "${exp.name}" to IndexedDB.`, 'success');
  },

  deleteExperiment: (id) => {
    set((s) => ({ experiments: s.experiments.filter((e) => e.id !== id) }));
    dbDeleteExperiment(id).catch(() => {});
  },

  completeChallenge: (challengeId) => {
    const curr = get().learningProgress;
    if (curr.completedChallenges.includes(challengeId)) return;
    const next: LearningProgress = {
      ...curr,
      completedChallenges: [...curr.completedChallenges, challengeId],
      updatedAt: Date.now(),
    };
    set({ learningProgress: next });
    dbSaveLearningProgress(next).catch(() => {});
    get().pushNotification('Challenge Completed', `Verified and recorded completion in Learning Lab.`, 'success');
  },

  completeLesson: (lessonId) => {
    const curr = get().learningProgress;
    if (curr.completedLessons.includes(lessonId)) return;
    const next: LearningProgress = {
      ...curr,
      completedLessons: [...curr.completedLessons, lessonId],
      updatedAt: Date.now(),
    };
    set({ learningProgress: next });
    dbSaveLearningProgress(next).catch(() => {});
  },

  recordQuizAnswer: (quizId, optionIndex) => {
    const curr = get().learningProgress;
    const next: LearningProgress = {
      ...curr,
      quizAnswers: { ...curr.quizAnswers, [quizId]: optionIndex },
      updatedAt: Date.now(),
    };
    set({ learningProgress: next });
    dbSaveLearningProgress(next).catch(() => {});
  },

  updatePreferences: (updates) => {
    const next = { ...get().preferences, ...updates };
    set({ preferences: next });
    dbSavePreferences(next).catch(() => {});
  },

  exportAllJson: () => {
    const s = get();
    return serializeExportBundle({
      projects: s.projects,
      experiments: s.experiments,
      snapshots: s.snapshots,
      learningProgress: s.learningProgress,
      preferences: s.preferences,
    });
  },

  exportProjectJson: (projectId) => {
    const proj = get().projects.find((p) => p.id === projectId);
    return JSON.stringify(proj ?? {}, null, 2);
  },

  importJsonPayload: (raw) => {
    const parsed = parseImportJson(raw);
    if (!parsed.valid) {
      return { ok: false, message: parsed.error ?? 'Failed to import JSON.' };
    }
    const existingIds = new Set(get().projects.map((p) => p.id));
    const importedProjects = parsed.projects.map((p) =>
      existingIds.has(p.id) ? { ...p, id: `${p.id}-${Date.now()}` } : p
    );
    const nextProjects = [...importedProjects, ...get().projects];
    const nextActive = importedProjects[0];

    set((s) => ({
      projects: nextProjects,
      activeProjectId: nextActive.id,
      simulation: createInitialSimulationState(nextActive),
      experiments: parsed.experiments ? [...parsed.experiments, ...s.experiments] : s.experiments,
      learningProgress: parsed.learningProgress ?? s.learningProgress,
    }));

    for (const p of importedProjects) {
      dbSaveProject(p).catch(() => {});
    }
    if (parsed.learningProgress) {
      dbSaveLearningProgress(parsed.learningProgress).catch(() => {});
    }

    get().pushNotification('Import Successful', `Imported ${importedProjects.length} OS project(s).`, 'success');
    return { ok: true, message: `Successfully imported ${importedProjects.length} project(s).` };
  },

  resetAllLocalData: async () => {
    await dbClearAllData();
    const seeds = getSeedProjects();
    for (const p of seeds) {
      await dbSaveProject(p);
    }
    set({
      projects: seeds,
      activeProjectId: seeds[0].id,
      simulation: createInitialSimulationState(seeds[0]),
      experiments: [],
      snapshots: [],
      learningProgress: DEFAULT_LEARNING_PROGRESS,
      preferences: DEFAULT_PREFERENCES,
      schedulerWorkload: DEFAULT_SCHEDULER_WORKLOAD,
      schedulerAlgorithm: seeds[0].config.defaultScheduler,
      schedulerQuantum: seeds[0].config.timeQuantum,
    });
    get().pushNotification('Workspace Reset', 'Cleared IndexedDB and restored default OSForge projects.', 'info');
  },
}));
