import {
  LearningProgress,
  OSProject,
  SavedExperiment,
  SimulationSnapshot,
  UserPreferences,
} from '../engine/types';
import { DEFAULT_DEVICES, PROJECT_TEMPLATES, createProjectFromTemplate } from '../engine/runtime/simulationRuntime';

const DB_NAME = 'osforge_local_db';
const DB_VERSION = 1;

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'vibrant',
  simulationSpeedMs: 750,
  autoSave: true,
  showInspectorByDefault: true,
  terminalFontSize: 'sm',
  defaultCpuCores: 4,
  defaultRamMB: 256,
};

export const DEFAULT_LEARNING_PROGRESS: LearningProgress = {
  completedChallenges: [],
  completedLessons: [],
  quizAnswers: {},
  updatedAt: Date.now(),
};

export interface OSForgeExportBundle {
  schemaVersion: 1;
  exportedAt: number;
  application: 'OSForge';
  projects: OSProject[];
  experiments: SavedExperiment[];
  snapshots: SimulationSnapshot[];
  learningProgress: LearningProgress;
  preferences: UserPreferences;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('experiments')) {
        db.createObjectStore('experiments', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('snapshots')) {
        db.createObjectStore('snapshots', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error(`IndexedDB error on ${storeName}`));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      })
  );
}

export async function dbGetAllProjects(): Promise<OSProject[]> {
  try {
    const items = await runTx<OSProject[]>('projects', 'readonly', (s) => s.getAll());
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function dbSaveProject(project: OSProject): Promise<void> {
  await runTx('projects', 'readwrite', (s) => s.put(project));
}

export async function dbDeleteProject(projectId: string): Promise<void> {
  await runTx('projects', 'readwrite', (s) => s.delete(projectId));
}

export async function dbGetAllExperiments(): Promise<SavedExperiment[]> {
  try {
    const items = await runTx<SavedExperiment[]>('experiments', 'readonly', (s) => s.getAll());
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function dbSaveExperiment(exp: SavedExperiment): Promise<void> {
  await runTx('experiments', 'readwrite', (s) => s.put(exp));
}

export async function dbDeleteExperiment(id: string): Promise<void> {
  await runTx('experiments', 'readwrite', (s) => s.delete(id));
}

export async function dbGetAllSnapshots(): Promise<SimulationSnapshot[]> {
  try {
    const items = await runTx<SimulationSnapshot[]>('snapshots', 'readonly', (s) => s.getAll());
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function dbSaveSnapshot(snap: SimulationSnapshot): Promise<void> {
  await runTx('snapshots', 'readwrite', (s) => s.put(snap));
}

export async function dbDeleteSnapshot(id: string): Promise<void> {
  await runTx('snapshots', 'readwrite', (s) => s.delete(id));
}

export async function dbGetLearningProgress(): Promise<LearningProgress> {
  try {
    const rec = await runTx<{ key: string; value: LearningProgress } | undefined>(
      'meta',
      'readonly',
      (s) => s.get('learningProgress')
    );
    return rec?.value ?? DEFAULT_LEARNING_PROGRESS;
  } catch {
    return DEFAULT_LEARNING_PROGRESS;
  }
}

export async function dbSaveLearningProgress(progress: LearningProgress): Promise<void> {
  await runTx('meta', 'readwrite', (s) => s.put({ key: 'learningProgress', value: progress }));
}

export async function dbGetPreferences(): Promise<UserPreferences> {
  try {
    const rec = await runTx<{ key: string; value: UserPreferences } | undefined>(
      'meta',
      'readonly',
      (s) => s.get('preferences')
    );
    if (!rec?.value) return DEFAULT_PREFERENCES;
    const rawTheme = rec.value.theme as string;
    const migratedTheme: UserPreferences['theme'] =
      rawTheme === 'dark' || rawTheme === 'high-contrast' ? rawTheme : 'vibrant';
    return { ...DEFAULT_PREFERENCES, ...rec.value, theme: migratedTheme };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export async function dbSavePreferences(prefs: UserPreferences): Promise<void> {
  await runTx('meta', 'readwrite', (s) => s.put({ key: 'preferences', value: prefs }));
}

export async function dbClearAllData(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['projects', 'experiments', 'snapshots', 'meta'], 'readwrite');
    tx.objectStore('projects').clear();
    tx.objectStore('experiments').clear();
    tx.objectStore('snapshots').clear();
    tx.objectStore('meta').clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to reset IndexedDB data.'));
    };
  });
}

// --- Validation & Portable JSON Import/Export ---

export function validateProjectObject(candidate: unknown): { valid: boolean; project?: OSProject; error?: string } {
  if (!candidate || typeof candidate !== 'object') {
    return { valid: false, error: 'Project must be a JSON object.' };
  }
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.name !== 'string' || !obj.name.trim()) {
    return { valid: false, error: 'Project is missing a valid "name" string.' };
  }
  if (!obj.config || typeof obj.config !== 'object') {
    return { valid: false, error: 'Project is missing a "config" object.' };
  }
  const cfg = obj.config as Record<string, unknown>;
  const validKernels = ['monolithic', 'microkernel', 'hybrid', 'modular'];
  const validCpus = ['x86', 'arm', 'riscv', 'generic'];
  if (!validKernels.includes(String(cfg.kernelArchitecture))) {
    return { valid: false, error: `Invalid kernelArchitecture: ${String(cfg.kernelArchitecture)}` };
  }
  if (!validCpus.includes(String(cfg.cpuArchitecture))) {
    return { valid: false, error: `Invalid cpuArchitecture: ${String(cfg.cpuArchitecture)}` };
  }

  const now = Date.now();
  const baseTemplate = PROJECT_TEMPLATES[0].config;
  const project: OSProject = {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : `proj-import-${now}`,
    name: obj.name.trim(),
    description: typeof obj.description === 'string' ? obj.description : 'Imported OSForge configuration',
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
    updatedAt: now,
    templateId: typeof obj.templateId === 'string' ? obj.templateId : undefined,
    disabledKernelComponents: Array.isArray(obj.disabledKernelComponents)
      ? (obj.disabledKernelComponents as OSProject['disabledKernelComponents'])
      : [],
    config: {
      ...baseTemplate,
      ...(cfg as Partial<OSProject['config']>),
      devices: Array.isArray(cfg.devices)
        ? (cfg.devices as OSProject['config']['devices'])
        : DEFAULT_DEVICES.map((d) => ({ ...d })),
    },
  };

  return { valid: true, project };
}

export function serializeExportBundle(data: {
  projects: OSProject[];
  experiments: SavedExperiment[];
  snapshots: SimulationSnapshot[];
  learningProgress: LearningProgress;
  preferences: UserPreferences;
}): string {
  const bundle: OSForgeExportBundle = {
    schemaVersion: 1,
    exportedAt: Date.now(),
    application: 'OSForge',
    ...data,
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseImportJson(rawJson: string): {
  valid: boolean;
  projects: OSProject[];
  experiments?: SavedExperiment[];
  learningProgress?: LearningProgress;
  error?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, projects: [], error: 'Invalid JSON syntax. Please check the file contents.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, projects: [], error: 'Imported JSON must be an object.' };
  }

  const record = parsed as Record<string, unknown>;

  // Full OSForge workspace backup bundle
  if (record.application === 'OSForge' && Array.isArray(record.projects)) {
    const validProjects: OSProject[] = [];
    for (const item of record.projects) {
      const check = validateProjectObject(item);
      if (check.valid && check.project) {
        validProjects.push(check.project);
      }
    }
    if (validProjects.length === 0) {
      return { valid: false, projects: [], error: 'Export bundle contained no valid OSForge projects.' };
    }
    return {
      valid: true,
      projects: validProjects,
      experiments: Array.isArray(record.experiments) ? (record.experiments as SavedExperiment[]) : undefined,
      learningProgress:
        record.learningProgress && typeof record.learningProgress === 'object'
          ? (record.learningProgress as LearningProgress)
          : undefined,
    };
  }

  // Single project JSON import
  const single = validateProjectObject(record);
  if (single.valid && single.project) {
    return { valid: true, projects: [single.project] };
  }

  return {
    valid: false,
    projects: [],
    error: single.error ?? 'Unrecognized OSForge project or backup schema.',
  };
}

export function getSeedProjects(): OSProject[] {
  return [
    createProjectFromTemplate(PROJECT_TEMPLATES[0]),
    createProjectFromTemplate(PROJECT_TEMPLATES[1]),
  ];
}
