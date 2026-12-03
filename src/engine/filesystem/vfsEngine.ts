import {
  DiskBlock,
  FileDescriptor,
  FilePermissions,
  FilesystemAllocationMethod,
  VfsNode,
  VfsState,
} from '../types';

export function defaultPermissions(isDir: boolean): FilePermissions {
  return {
    owner: { read: true, write: true, execute: isDir },
    group: { read: true, write: false, execute: isDir },
    other: { read: true, write: false, execute: isDir },
  };
}

export function formatPermissions(perms: FilePermissions, isDir: boolean): string {
  const seg = (p: { read: boolean; write: boolean; execute: boolean }) =>
    `${p.read ? 'r' : '-'}${p.write ? 'w' : '-'}${p.execute ? 'x' : '-'}`;
  return `${isDir ? 'd' : '-'}${seg(perms.owner)}${seg(perms.group)}${seg(perms.other)}`;
}

export function parseOctalPermissions(modeStr: string): FilePermissions | null {
  if (!/^[0-7]{3}$/.test(modeStr)) return null;
  const toBits = (d: number) => ({
    read: (d & 4) !== 0,
    write: (d & 2) !== 0,
    execute: (d & 1) !== 0,
  });
  return {
    owner: toBits(parseInt(modeStr[0], 10)),
    group: toBits(parseInt(modeStr[1], 10)),
    other: toBits(parseInt(modeStr[2], 10)),
  };
}

export function normalizePath(cwd: string, inputPath: string): string {
  const raw = inputPath.startsWith('/') ? inputPath : `${cwd === '/' ? '' : cwd}/${inputPath}`;
  const parts = raw.split('/').filter(Boolean);
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return '/' + stack.join('/');
}

export function resolvePath(state: VfsState, path: string): VfsNode | null {
  const normalized = normalizePath('/', path);
  if (normalized === '/') return state.nodes[state.rootInode] ?? null;
  const segments = normalized.split('/').filter(Boolean);
  let current: VfsNode | undefined = state.nodes[state.rootInode];
  for (const seg of segments) {
    if (!current || current.type !== 'directory') return null;
    const childId: number | undefined = current.children.find((id) => state.nodes[id]?.name === seg);
    if (childId === undefined) return null;
    current = state.nodes[childId];
  }
  return current ?? null;
}

export function getNodePath(state: VfsState, inode: number): string {
  const parts: string[] = [];
  let curr: VfsNode | undefined = state.nodes[inode];
  let guard = 0;
  while (curr && curr.parentInode !== null && guard < 64) {
    parts.unshift(curr.name);
    curr = state.nodes[curr.parentInode];
    guard++;
  }
  return '/' + parts.join('/');
}

function allocateBlocks(
  blocks: DiskBlock[],
  method: FilesystemAllocationMethod,
  inode: number,
  fileName: string,
  blocksNeeded: number
): { blocks: DiskBlock[]; allocated: number[]; indexBlock: number | null; error?: string } {
  const nextBlocks = blocks.map((b) => ({ ...b }));
  const count = Math.max(1, blocksNeeded);

  if (method === 'contiguous') {
    let runStart = -1;
    let runLen = 0;
    for (let i = 0; i < nextBlocks.length; i++) {
      if (nextBlocks[i].role === 'free') {
        if (runStart === -1) runStart = i;
        runLen++;
        if (runLen === count) break;
      } else {
        runStart = -1;
        runLen = 0;
      }
    }
    if (runStart === -1 || runLen < count) {
      return {
        blocks,
        allocated: [],
        indexBlock: null,
        error: `Contiguous allocation failed: no contiguous run of ${count} free blocks available (external fragmentation).`,
      };
    }
    const allocated: number[] = [];
    for (let i = runStart; i < runStart + count; i++) {
      nextBlocks[i] = { index: i, inode, fileName, role: 'data', nextBlock: null };
      allocated.push(i);
    }
    return { blocks: nextBlocks, allocated, indexBlock: null };
  }

  const freeIndices = nextBlocks.filter((b) => b.role === 'free').map((b) => b.index);
  if (method === 'linked') {
    if (freeIndices.length < count) {
      return { blocks, allocated: [], indexBlock: null, error: 'Insufficient free disk blocks.' };
    }
    const allocated = freeIndices.slice(0, count);
    for (let i = 0; i < allocated.length; i++) {
      const idx = allocated[i];
      nextBlocks[idx] = {
        index: idx,
        inode,
        fileName,
        role: 'data',
        nextBlock: i < allocated.length - 1 ? allocated[i + 1] : null,
      };
    }
    return { blocks: nextBlocks, allocated, indexBlock: null };
  }

  // Indexed allocation requires 1 index block + count data blocks
  if (freeIndices.length < count + 1) {
    return { blocks, allocated: [], indexBlock: null, error: 'Insufficient free disk blocks for index + data.' };
  }
  const indexBlock = freeIndices[0];
  const allocated = freeIndices.slice(1, count + 1);
  nextBlocks[indexBlock] = {
    index: indexBlock,
    inode,
    fileName,
    role: 'index',
    nextBlock: null,
  };
  for (const idx of allocated) {
    nextBlocks[idx] = { index: idx, inode, fileName, role: 'data', nextBlock: null };
  }
  return { blocks: nextBlocks, allocated, indexBlock };
}

function freeNodeBlocks(blocks: DiskBlock[], inode: number): DiskBlock[] {
  return blocks.map((b) =>
    b.inode === inode ? { index: b.index, inode: null, fileName: null, role: 'free', nextBlock: null } : { ...b }
  );
}

export function createInitialVfsState(
  allocationMethod: FilesystemAllocationMethod = 'indexed',
  totalBlocks = 64,
  blockSizeBytes = 512
): VfsState {
  const blocks: DiskBlock[] = Array.from({ length: totalBlocks }, (_, idx) => ({
    index: idx,
    inode: idx < 2 ? 0 : null,
    fileName: idx === 0 ? 'superblock' : idx === 1 ? 'inode_table' : null,
    role: idx < 2 ? 'system' : 'free',
    nextBlock: null,
  }));

  const now = 1700000000000;
  let state: VfsState = {
    rootInode: 1,
    nextInode: 2,
    nextFd: 3,
    blockSizeBytes,
    totalBlocks,
    allocationMethod,
    nodes: {
      1: {
        inode: 1,
        name: '/',
        type: 'directory',
        parentInode: null,
        children: [],
        content: '',
        sizeBytes: 0,
        owner: 'root',
        group: 'root',
        permissions: {
          owner: { read: true, write: true, execute: true },
          group: { read: true, write: false, execute: true },
          other: { read: true, write: false, execute: true },
        },
        createdAt: now,
        modifiedAt: now,
        blocks: [],
        indexBlock: null,
      },
    },
    blocks,
    fileDescriptors: [],
    mountPoint: '/dev/vdisk0 -> /',
  };

  // Seed realistic virtual OS directory layout
  const dirs = ['/bin', '/etc', '/home', '/home/engineer', '/var', '/var/log', '/proc'];
  for (const d of dirs) {
    const res = vfsCreateNode(state, d, 'directory', d.startsWith('/home/engineer') ? 'engineer' : 'root');
    state = res.state;
  }

  const seedFiles: { path: string; content: string; owner: string }[] = [
    {
      path: '/etc/os-release',
      content: 'NAME="OSForge Virtual Kernel"\nVERSION="1.0-sim"\nMODE="Virtual Educational Simulation"\n',
      owner: 'root',
    },
