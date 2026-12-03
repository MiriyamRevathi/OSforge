import { MetricsSample, OSProjectConfig, SimulationState } from '../types';
import { calculateMemoryStats } from '../memory/memoryEngine';
import { getVfsDiskStats } from '../filesystem/vfsEngine';

export function computeMetricsSample(
  sim: SimulationState,
  config: OSProjectConfig
): MetricsSample {
  const runningProcs = sim.processes.filter((p) => p.state === 'Running');
  const readyCount = sim.processes.filter((p) => p.state === 'Ready').length;
  const waitingCount = sim.processes.filter((p) => p.state === 'Waiting').length;
  const terminatedCount = sim.processes.filter((p) => p.state === 'Terminated').length;

  const cores = Math.max(1, config.cpuCores);
  const coreLoads: number[] = Array.from({ length: cores }, (_, coreIdx) => {
    const busy = runningProcs.some((p) => p.coreId === coreIdx);
    return busy ? 100 : 0;
  });

  const activeCores = coreLoads.filter((l) => l > 0).length;
  const cpuUtilization = Number(((activeCores / cores) * 100).toFixed(1));

  const mem = calculateMemoryStats(sim.memory);
  const disk = getVfsDiskStats(sim.vfs);

  return {
    tick: sim.tick,
    cpuUtilization,
    coreLoads,
    runningCount: runningProcs.length,
    readyCount,
    waitingCount,
    terminatedCount,
    memoryUsedPercent: mem.usedPercent,
    pageFaults: sim.memory.pageFaults,
    tlbHitRate: mem.tlbHitRate,
    diskUsedPercent: disk.usedPercent,
    ioOperations: sim.totalIoOperations,
    contextSwitches: sim.totalContextSwitches,
  };
}
