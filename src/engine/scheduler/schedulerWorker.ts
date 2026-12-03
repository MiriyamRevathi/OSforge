import { compareAllSchedulers } from './schedulerEngine';
import { SchedulerProcessInput, SchedulerSimulationResult } from '../types';

export interface SchedulerWorkerRequest {
  type: 'COMPARE_ALL';
  inputs: SchedulerProcessInput[];
  timeQuantum: number;
}

export interface SchedulerWorkerResponse {
  type: 'COMPARE_RESULT';
  results: SchedulerSimulationResult[];
}

// Worker thread entrypoint
if (typeof self !== 'undefined' && typeof (self as unknown as { document?: unknown }).document === 'undefined') {
  self.onmessage = (event: MessageEvent<SchedulerWorkerRequest>) => {
    const data = event.data;
    if (data.type === 'COMPARE_ALL') {
      const results = compareAllSchedulers(data.inputs, data.timeQuantum);
      const response: SchedulerWorkerResponse = {
        type: 'COMPARE_RESULT',
        results,
      };
      self.postMessage(response);
    }
  };
}

/**
 * Runs multi-algorithm comparison inside a Web Worker when supported in the browser,
 * with deterministic synchronous fallback for environments without Worker support.
 */
export function runSchedulerComparisonAsync(
  inputs: SchedulerProcessInput[],
  timeQuantum: number
): Promise<SchedulerSimulationResult[]> {
  if (typeof Worker === 'undefined') {
    return Promise.resolve(compareAllSchedulers(inputs, timeQuantum));
  }

  return new Promise((resolve) => {
    try {
      const worker = new Worker(new URL('./schedulerWorker.ts', import.meta.url), {
        type: 'module',
      });
      const timeout = setTimeout(() => {
        worker.terminate();
        resolve(compareAllSchedulers(inputs, timeQuantum));
      }, 4000);

      worker.onmessage = (e: MessageEvent<SchedulerWorkerResponse>) => {
        clearTimeout(timeout);
        worker.terminate();
        if (e.data && e.data.type === 'COMPARE_RESULT') {
          resolve(e.data.results);
        } else {
          resolve(compareAllSchedulers(inputs, timeQuantum));
        }
      };

      worker.onerror = () => {
        clearTimeout(timeout);
        worker.terminate();
        resolve(compareAllSchedulers(inputs, timeQuantum));
      };

      const req: SchedulerWorkerRequest = {
        type: 'COMPARE_ALL',
        inputs,
        timeQuantum,
      };
      worker.postMessage(req);
    } catch {
      resolve(compareAllSchedulers(inputs, timeQuantum));
    }
  });
}
