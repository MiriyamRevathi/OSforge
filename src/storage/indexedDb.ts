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
