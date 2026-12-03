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
