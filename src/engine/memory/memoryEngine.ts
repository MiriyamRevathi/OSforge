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
  const procMap = state.processMaps[pid];
  if (!procMap) {
    return { state, result: null, error: `No memory map found for PID ${pid}.` };
  }
  if (!Number.isFinite(virtualAddress) || virtualAddress < 0) {
    return { state, result: null, error: 'Virtual address must be a non-negative integer.' };
  }

  const pageSize = state.pageSizeBytes;
  const vpn = Math.floor(virtualAddress / pageSize);
  const offset = virtualAddress % pageSize;
  const l1Index = (vpn >> 2) & 0x3;
  const l2Index = vpn & 0x3;

  const steps: AddressTranslationStep[] = [];
  steps.push({
    step: 1,
    label: 'Decode Virtual Address',
    detail: `VA 0x${virtualAddress.toString(16).toUpperCase().padStart(4, '0')} split with ${pageSize / 1024} KB page size -> VPN ${vpn} (L1[${l1Index}] -> L2[${l2Index}]), Offset 0x${offset.toString(16).toUpperCase().padStart(3, '0')}`,
    status: 'info',
  });

  const frames = state.frames.map((f) => ({ ...f }));
  let tlb = state.tlb.map((t) => ({ ...t }));
  const fifoOrder = [...state.fifoOrder];
  let clockHand = state.clockHand;
  let tlbHits = state.tlbHits;
  let tlbMisses = state.tlbMisses;
  let pageFaults = state.pageFaults;

  const pageTable = procMap.pageTable.map((pte) => ({ ...pte }));
  let pte = pageTable.find((entry) => entry.vpn === vpn);
  if (!pte) {
    pte = {
      vpn,
      l1Index,
      l2Index,
      frameIndex: null,
      present: false,
      referenced: false,
      dirty: false,
      permissions: 'rw-',
    };
    pageTable.push(pte);
  }

  let tlbHit = false;
  let pageFault = false;
  let physicalFrame = -1;
  let evictedFrame: { frameIndex: number; previousVpn: number; previousPid: number | null } | undefined;

  // Step 2: TLB Lookup
  const tlbEntry = tlb.find((entry) => entry.pid === pid && entry.vpn === vpn);
  if (tlbEntry) {
    tlbHit = true;
    tlbHits += 1;
    tlbEntry.lastUsedTick = tick;
    physicalFrame = tlbEntry.frameIndex;
    frames[physicalFrame].lastAccessedTick = tick;
    frames[physicalFrame].referenced = true;
    if (isWrite) frames[physicalFrame].dirty = true;
    steps.push({
      step: 2,
      label: 'TLB Lookup — HIT',
      detail: `Found cached mapping (PID ${pid}, VPN ${vpn}) -> Physical Frame #${physicalFrame}. Skipped page-table walk.`,
      status: 'hit',
    });
  } else {
    tlbMisses += 1;
    steps.push({
      step: 2,
      label: 'TLB Lookup — MISS',
      detail: `VPN ${vpn} not present in TLB (${tlb.length}/${state.tlbCapacity} entries). Walking 2-level page table.`,
      status: 'miss',
    });

    // Step 3: Multi-level page table walk
    if (pte.present && pte.frameIndex !== null) {
      physicalFrame = pte.frameIndex;
      frames[physicalFrame].lastAccessedTick = tick;
      frames[physicalFrame].referenced = true;
      if (isWrite) frames[physicalFrame].dirty = true;
      steps.push({
        step: 3,
        label: 'Page Table Walk — Present',
        detail: `L1 Directory[${l1Index}] -> L2 Table[${l2Index}] resolved to Frame #${physicalFrame}.`,
        status: 'hit',
      });
    } else {
      // Page Fault!
      pageFault = true;
      pageFaults += 1;
      const free = frames.find((f) => f.pid === null);
      if (free) {
        physicalFrame = free.frameIndex;
        fifoOrder.push(physicalFrame);
        steps.push({
          step: 3,
          label: 'Page Fault — Free Frame Allocated',
          detail: `VPN ${vpn} was not resident in RAM. OS loaded page into free Frame #${physicalFrame}.`,
          status: 'fault',
        });
      } else {
        // Evict a victim frame according to replacement policy
        let victimIdx = 0;
        if (state.replacementAlgorithm === 'fifo') {
          victimIdx = fifoOrder.shift() ?? 0;
          fifoOrder.push(victimIdx);
        } else if (state.replacementAlgorithm === 'clock') {
          let scanned = 0;
          while (scanned < frames.length * 2) {
            const candidate = frames[clockHand];
            if (!candidate.referenced) {
              victimIdx = clockHand;
              clockHand = (clockHand + 1) % frames.length;
              break;
            }
            candidate.referenced = false;
            clockHand = (clockHand + 1) % frames.length;
            scanned++;
          }
        } else {
          // LRU / fallback
          victimIdx = frames.reduce((oldest, curr) =>
            curr.lastAccessedTick < oldest.lastAccessedTick ? curr : oldest
          ).frameIndex;
        }

        const victim = frames[victimIdx];
        evictedFrame = {
          frameIndex: victimIdx,
          previousVpn: victim.pageNumber ?? -1,
          previousPid: victim.pid,
        };

        // Invalidate evicted page in its owner's page table and TLB
        if (victim.pid !== null && state.processMaps[victim.pid]) {
          const ownerMap = state.processMaps[victim.pid];
          ownerMap.pageTable = ownerMap.pageTable.map((entry) =>
            entry.frameIndex === victimIdx ? { ...entry, present: false, frameIndex: null } : entry
          );
          tlb = tlb.filter((t) => !(t.pid === victim.pid && t.vpn === victim.pageNumber));
        }

        physicalFrame = victimIdx;
        steps.push({
          step: 3,
          label: `Page Fault — Evicted Frame #${victimIdx} (${state.replacementAlgorithm.toUpperCase()})`,
          detail: `RAM full. Evicted PID ${evictedFrame.previousPid} VPN ${evictedFrame.previousVpn} to load PID ${pid} VPN ${vpn}.`,
          status: 'fault',
        });
      }

      frames[physicalFrame] = {
        frameIndex: physicalFrame,
        pid,
        processName: procMap.processName,
        pageNumber: vpn,
        allocatedAtTick: tick,
        lastAccessedTick: tick,
        referenced: true,
        dirty: isWrite,
      };
      pte.present = true;
      pte.frameIndex = physicalFrame;
      pte.referenced = true;
      if (isWrite) pte.dirty = true;
    }

    // Update TLB (LRU eviction if full)
    if (tlb.length >= state.tlbCapacity) {
      tlb.sort((a, b) => a.lastUsedTick - b.lastUsedTick);
      tlb.shift();
    }
    tlb.push({ pid, vpn, frameIndex: physicalFrame, lastUsedTick: tick });
  }

  const physicalAddress = physicalFrame * pageSize + offset;
  const physicalAddressHex = `0x${physicalAddress.toString(16).toUpperCase().padStart(5, '0')}`;
  const virtualAddressHex = `0x${virtualAddress.toString(16).toUpperCase().padStart(5, '0')}`;

  steps.push({
    step: 4,
    label: 'Compose Physical Address',
    detail: `Frame #${physicalFrame} × ${pageSize} + 0x${offset.toString(16).toUpperCase()} = ${physicalAddressHex}`,
    status: 'success',
  });

