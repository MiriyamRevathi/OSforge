import {
  AddressTranslationResult,
  AddressTranslationStep,
  MemoryProcessMap,
  MemoryState,
  PageReplacementAlgorithm,
  PageReplacementResult,
  PageReplacementStep,
  PageTableEntry,
  PhysicalFrame,
  SegmentEntry,
} from '../types';

export function createInitialMemoryState(
  totalFrames = 32,
  pageSizeKB = 4,
  tlbCapacity = 4,
  replacementAlgorithm: PageReplacementAlgorithm = 'lru'
): MemoryState {
  const frames: PhysicalFrame[] = Array.from({ length: totalFrames }, (_, idx) => ({
    frameIndex: idx,
    pid: null,
    processName: null,
    pageNumber: null,
    allocatedAtTick: 0,
    lastAccessedTick: 0,
    referenced: false,
    dirty: false,
  }));

  return {
    totalFrames,
    pageSizeBytes: pageSizeKB * 1024,
    frames,
    processMaps: {},
    tlb: [],
    tlbCapacity: Math.max(1, tlbCapacity),
    tlbHits: 0,
    tlbMisses: 0,
    pageFaults: 0,
    accessCount: 0,
    clockHand: 0,
    fifoOrder: [],
    replacementAlgorithm,
  };
}

function buildSegments(allocatedKB: number): SegmentEntry[] {
  const totalBytes = Math.max(16384, allocatedKB * 1024);
  const codeLimit = Math.floor(totalBytes * 0.3);
  const dataLimit = Math.floor(totalBytes * 0.2);
  const heapLimit = Math.floor(totalBytes * 0.3);
  const stackLimit = totalBytes - codeLimit - dataLimit - heapLimit;
  return [
    { id: 0, name: 'code', base: 0x0000, limit: codeLimit, permissions: 'r-x' },
    { id: 1, name: 'data', base: codeLimit, limit: dataLimit, permissions: 'rw-' },
    { id: 2, name: 'heap', base: codeLimit + dataLimit, limit: heapLimit, permissions: 'rw-' },
    { id: 3, name: 'stack', base: codeLimit + dataLimit + heapLimit, limit: stackLimit, permissions: 'rw-' },
  ];
}

export function allocateProcessMemory(
  state: MemoryState,
  pid: number,
  processName: string,
  requestedKB: number,
  tick: number
): { state: MemoryState; allocatedFrames: number[]; error?: string } {
  const pageSizeKB = Math.max(1, state.pageSizeBytes / 1024);
  const neededPages = Math.max(1, Math.min(8, Math.ceil(requestedKB / pageSizeKB)));
  const freeFrames = state.frames.filter((f) => f.pid === null);

  if (freeFrames.length === 0) {
    return {
      state,
      allocatedFrames: [],
      error: `Out of physical RAM frames when allocating for ${processName} (PID ${pid}).`,
    };
  }

  // Allocate up to neededPages (at least 1 frame mapped initially; remaining pages can be demand-paged)
  const initialMappedCount = Math.min(neededPages, freeFrames.length);
  const frames = state.frames.map((f) => ({ ...f }));
  const fifoOrder = [...state.fifoOrder];
  const pageTable: PageTableEntry[] = [];
  const allocatedFrames: number[] = [];

  for (let vpn = 0; vpn < neededPages; vpn++) {
    const l1Index = (vpn >> 2) & 0x3;
    const l2Index = vpn & 0x3;

    if (vpn < initialMappedCount) {
      const targetFrameIdx = freeFrames[vpn].frameIndex;
      frames[targetFrameIdx] = {
        frameIndex: targetFrameIdx,
        pid,
        processName,
        pageNumber: vpn,
        allocatedAtTick: tick,
        lastAccessedTick: tick,
        referenced: true,
        dirty: false,
      };
      fifoOrder.push(targetFrameIdx);
      allocatedFrames.push(targetFrameIdx);
      pageTable.push({
        vpn,
        l1Index,
        l2Index,
        frameIndex: targetFrameIdx,
        present: true,
        referenced: true,
        dirty: false,
        permissions: vpn === 0 ? 'r-x' : 'rw-',
      });
    } else {
      pageTable.push({
        vpn,
        l1Index,
        l2Index,
        frameIndex: null,
        present: false,
        referenced: false,
        dirty: false,
        permissions: 'rw-',
      });
    }
  }

  const processMap: MemoryProcessMap = {
    pid,
    processName,
    allocatedKB: requestedKB,
    pageTable,
    segments: buildSegments(requestedKB),
  };

  return {
    state: {
      ...state,
      frames,
      fifoOrder,
      processMaps: {
        ...state.processMaps,
        [pid]: processMap,
      },
    },
    allocatedFrames,
  };
}

export function deallocateProcessMemory(state: MemoryState, pid: number): MemoryState {
  const frames = state.frames.map((f) =>
    f.pid === pid
      ? {
          ...f,
          pid: null,
          processName: null,
          pageNumber: null,
          allocatedAtTick: 0,
          lastAccessedTick: 0,
          referenced: false,
          dirty: false,
        }
      : f
  );

  const nextMaps = { ...state.processMaps };
  delete nextMaps[pid];

  const freedIndices = new Set(state.frames.filter((f) => f.pid === pid).map((f) => f.frameIndex));

  return {
    ...state,
    frames,
    processMaps: nextMaps,
    tlb: state.tlb.filter((entry) => entry.pid !== pid),
    fifoOrder: state.fifoOrder.filter((idx) => !freedIndices.has(idx)),
  };
}

export function translateVirtualAddress(
  state: MemoryState,
  pid: number,
  virtualAddress: number,
  tick: number,
  isWrite = false
): { state: MemoryState; result: AddressTranslationResult | null; error?: string } {
