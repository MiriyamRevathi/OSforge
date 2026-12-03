import { describe, expect, it } from 'vitest';
import {
  allocateProcessMemory,
  createInitialMemoryState,
  deallocateProcessMemory,
  simulatePageReplacement,
  translateVirtualAddress,
} from '../memory/memoryEngine';
import {
  createInitialVfsState,
  resolvePath,
  vfsCopyFile,
  vfsCreateNode,
  vfsDeleteNode,
  vfsMoveOrRename,
  vfsOpenFile,
  vfsRebuildAllocation,
  vfsWriteFile,
} from '../filesystem/vfsEngine';
import { DEFAULT_DISK_REQUESTS, compareDiskAlgorithms, runDiskScheduler } from '../disk/diskEngine';

describe('Memory Management, Address Translation & Page Replacement', () => {
  it('allocates frames, translates addresses with TLB miss then hit, and deallocates cleanly', () => {
    let mem = createInitialMemoryState(8, 4, 2, 'lru');
    const alloc = allocateProcessMemory(mem, 1, 'init', 8, 0);
    expect(alloc.error).toBeUndefined();
    expect(alloc.allocatedFrames).toHaveLength(2);
    mem = alloc.state;

    // First lookup of VA 4100 (VPN 1, offset 4) -> TLB miss, present in page table
    const t1 = translateVirtualAddress(mem, 1, 4100, 1, false);
    expect(t1.error).toBeUndefined();
    expect(t1.result?.vpn).toBe(1);
    expect(t1.result?.offset).toBe(4);
    expect(t1.result?.tlbHit).toBe(false);
    expect(t1.result?.pageFault).toBe(false);
    mem = t1.state;

    // Second lookup of same VPN -> TLB hit
    const t2 = translateVirtualAddress(mem, 1, 4120, 2, true);
    expect(t2.result?.tlbHit).toBe(true);
    expect(t2.state.tlbHits).toBe(1);
    mem = t2.state;

    // Access unmapped VPN 5 -> triggers Page Fault and allocates free frame
    const t3 = translateVirtualAddress(mem, 1, 5 * 4096 + 16, 3, false);
    expect(t3.result?.pageFault).toBe(true);
    expect(t3.state.pageFaults).toBe(1);
    mem = deallocateProcessMemory(t3.state, 1);
    expect(mem.frames.every((f) => f.pid === null)).toBe(true);
  });

  it('verifies FIFO, LRU, Optimal, and Clock page replacement counts on classic reference string', () => {
    const refs = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
    const fifo = simulatePageReplacement(refs, 3, 'fifo');
    const lru = simulatePageReplacement(refs, 3, 'lru');
    const optimal = simulatePageReplacement(refs, 3, 'optimal');
    const clock = simulatePageReplacement(refs, 3, 'clock');

    // Classic Silberschatz textbook exact fault counts for 3 frames:
    expect(fifo.faults).toBe(15);
    expect(lru.faults).toBe(12);
    expect(optimal.faults).toBe(9);
    expect(clock.faults).toBeLessThanOrEqual(fifo.faults);
    expect(optimal.faults).toBeLessThanOrEqual(lru.faults);
  });
});

describe('Virtual Filesystem & Block Allocation', () => {
  it('supports nested directories, file write, copy, move, delete, FD open, and allocation rebuilds', () => {
    let vfs = createInitialVfsState('indexed', 64, 512);
    const mk = vfsCreateNode(vfs, '/projects', 'directory', 'engineer');
    expect(mk.error).toBeUndefined();
    vfs = mk.state;

    const wf = vfsWriteFile(vfs, '/projects/design.txt', 'Kernel VFS layout specification');
    expect(wf.error).toBeUndefined();
    expect(wf.node?.indexBlock).not.toBeNull();
    vfs = wf.state;

    const cp = vfsCopyFile(vfs, '/projects/design.txt', '/projects/design_copy.txt');
    expect(cp.error).toBeUndefined();
    vfs = cp.state;

    const mv = vfsMoveOrRename(vfs, '/projects/design_copy.txt', '/projects/archived.txt');
    expect(mv.error).toBeUndefined();
    vfs = mv.state;
    expect(resolvePath(vfs, '/projects/archived.txt')?.name).toBe('archived.txt');

    const fdRes = vfsOpenFile(vfs, '/projects/archived.txt', 2, 'r');
    expect(fdRes.error).toBeUndefined();
    vfs = fdRes.state;

    // Rebuild under linked and contiguous strategies
    const linked = vfsRebuildAllocation(vfs, 'linked');
    expect(linked.allocationMethod).toBe('linked');
    const contiguous = vfsRebuildAllocation(linked, 'contiguous');
    expect(contiguous.allocationMethod).toBe('contiguous');

    const del = vfsDeleteNode(contiguous, '/projects/archived.txt');
    expect(del.error).toBeUndefined();
    expect(resolvePath(del.state, '/projects/archived.txt')).toBeNull();
  });
});

describe('Disk Scheduling Algorithms', () => {
  it('matches classic textbook seek distances for FCFS, SSTF, SCAN, C-SCAN, LOOK, C-LOOK', () => {
    // Requests: [98, 183, 37, 122, 14, 124, 65, 67], Head = 53, Max = 199
    const fcfs = runDiskScheduler(DEFAULT_DISK_REQUESTS, 53, 'fcfs', 199, 'up');
    expect(fcfs.totalSeekDistance).toBe(640);

    const sstf = runDiskScheduler(DEFAULT_DISK_REQUESTS, 53, 'sstf', 199, 'up');
    expect(sstf.totalSeekDistance).toBe(236);

    const scanUp = runDiskScheduler(DEFAULT_DISK_REQUESTS, 53, 'scan', 199, 'up');
    // 53->65->67->98->122->124->183->199->37->14 = (199-53) + (199-14) = 146 + 185 = 331
    expect(scanUp.totalSeekDistance).toBe(331);

    const lookUp = runDiskScheduler(DEFAULT_DISK_REQUESTS, 53, 'look', 199, 'up');
    // (183-53) + (183-14) = 130 + 169 = 299
    expect(lookUp.totalSeekDistance).toBe(299);

    const all = compareDiskAlgorithms(DEFAULT_DISK_REQUESTS, 53, 199, 'up');
    expect(all).toHaveLength(6);
  });
});
