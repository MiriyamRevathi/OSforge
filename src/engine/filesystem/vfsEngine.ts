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
    {
      path: '/etc/fstab',
      content: '/dev/vdisk0   /        osfs   defaults  0 1\nprocfs        /proc    proc   ro        0 0\n',
      owner: 'root',
    },
    {
      path: '/etc/shadow',
      content: 'root:*:locked-sim-only\nengineer:*:local-user\nstudent:*:local-user\n',
      owner: 'root',
    },
    {
      path: '/home/engineer/readme.txt',
      content:
        'Welcome to OSForge Virtual Filesystem.\nUse the Terminal or VFS Lab to inspect inodes, permissions, and disk block allocation.\n',
      owner: 'engineer',
    },
    {
      path: '/home/engineer/scheduler_notes.md',
      content:
        '# Scheduling Notes\nSRTF minimizes average waiting time but risks starvation.\nMLFQ balances interactive responsiveness with batch throughput.\n',
      owner: 'engineer',
    },
    {
      path: '/var/log/kernel.log',
      content: '[tick 0] Virtual MMU initialized.\n[tick 0] VFS mounted at /.\n[tick 0] Init process PID 1 ready.\n',
      owner: 'root',
    },
  ];

  for (const f of seedFiles) {
    const res = vfsCreateNode(state, f.path, 'file', f.owner, f.content);
    state = res.state;
  }

  // Restrict /etc/shadow permissions to root read-only for security lab
  const shadow = resolvePath(state, '/etc/shadow');
  if (shadow) {
    state = {
      ...state,
      nodes: {
        ...state.nodes,
        [shadow.inode]: {
          ...shadow,
          permissions: {
            owner: { read: true, write: true, execute: false },
            group: { read: false, write: false, execute: false },
            other: { read: false, write: false, execute: false },
          },
        },
      },
    };
  }

  return state;
}

export function vfsCreateNode(
  state: VfsState,
  fullPath: string,
  type: 'file' | 'directory',
  owner = 'engineer',
  content = ''
): { state: VfsState; node?: VfsNode; error?: string } {
  const normalized = normalizePath('/', fullPath);
  if (normalized === '/') {
    return { state, error: 'Root directory already exists.' };
  }
  const parts = normalized.split('/').filter(Boolean);
  const name = parts[parts.length - 1];
  const parentPath = '/' + parts.slice(0, -1).join('/');
  const parent = resolvePath(state, parentPath);

  if (!parent || parent.type !== 'directory') {
    return { state, error: `Parent directory "${parentPath}" does not exist.` };
  }

  const existing = parent.children.find((id) => state.nodes[id]?.name === name);
  if (existing !== undefined) {
    return { state, error: `"${normalized}" already exists.` };
  }

  const inode = state.nextInode;
  const sizeBytes = type === 'file' ? Math.max(content.length, 64) : 0;
  let blocks = state.blocks;
  let allocated: number[] = [];
  let indexBlock: number | null = null;

  if (type === 'file') {
    const needed = Math.max(1, Math.ceil(sizeBytes / state.blockSizeBytes));
    const alloc = allocateBlocks(blocks, state.allocationMethod, inode, name, needed);
    if (alloc.error) {
      return { state, error: alloc.error };
    }
    blocks = alloc.blocks;
    allocated = alloc.allocated;
    indexBlock = alloc.indexBlock;
  }

  const now = Date.now();
  const node: VfsNode = {
    inode,
    name,
    type,
    parentInode: parent.inode,
    children: [],
    content: type === 'file' ? content : '',
    sizeBytes,
    owner,
    group: owner === 'root' ? 'root' : 'users',
    permissions: defaultPermissions(type === 'directory'),
    createdAt: now,
    modifiedAt: now,
    blocks: allocated,
    indexBlock,
  };

  return {
    state: {
      ...state,
      nextInode: inode + 1,
      blocks,
      nodes: {
        ...state.nodes,
        [parent.inode]: {
          ...parent,
          children: [...parent.children, inode],
          modifiedAt: now,
        },
        [inode]: node,
      },
    },
    node,
  };
}

export function vfsWriteFile(
  state: VfsState,
  fullPath: string,
  content: string,
  append = false
): { state: VfsState; node?: VfsNode; error?: string } {
  const target = resolvePath(state, fullPath);
  if (!target) {
    return vfsCreateNode(state, fullPath, 'file', 'engineer', content);
  }
  if (target.type !== 'file') {
    return { state, error: `"${fullPath}" is a directory.` };
  }

  const nextContent = append ? target.content + content : content;
  const sizeBytes = Math.max(nextContent.length, 64);
  const needed = Math.max(1, Math.ceil(sizeBytes / state.blockSizeBytes));

  const freed = freeNodeBlocks(state.blocks, target.inode);
  const alloc = allocateBlocks(freed, state.allocationMethod, target.inode, target.name, needed);
  if (alloc.error) {
    return { state, error: alloc.error };
  }

  const updated: VfsNode = {
    ...target,
    content: nextContent,
    sizeBytes,
    blocks: alloc.allocated,
    indexBlock: alloc.indexBlock,
    modifiedAt: Date.now(),
  };

  return {
    state: {
      ...state,
      blocks: alloc.blocks,
      nodes: {
        ...state.nodes,
        [target.inode]: updated,
      },
    },
    node: updated,
  };
}

export function vfsDeleteNode(
  state: VfsState,
  fullPath: string
): { state: VfsState; error?: string } {
  const target = resolvePath(state, fullPath);
  if (!target) {
    return { state, error: `Path "${fullPath}" not found.` };
  }
  if (target.inode === state.rootInode) {
    return { state, error: 'Cannot delete root directory "/".' };
  }

  const toDelete = new Set<number>();
  const collect = (id: number) => {
    toDelete.add(id);
    const n = state.nodes[id];
    if (n && n.type === 'directory') {
      for (const childId of n.children) collect(childId);
    }
  };
  collect(target.inode);

  let blocks = state.blocks;
  for (const id of toDelete) {
    blocks = freeNodeBlocks(blocks, id);
  }

  const nextNodes: Record<number, VfsNode> = {};
  for (const [k, v] of Object.entries(state.nodes)) {
    const id = Number(k);
    if (toDelete.has(id)) continue;
    if (id === target.parentInode) {
      nextNodes[id] = {
        ...v,
        children: v.children.filter((c) => c !== target.inode),
        modifiedAt: Date.now(),
      };
    } else {
      nextNodes[id] = v;
    }
  }

  return {
    state: {
      ...state,
      blocks,
      nodes: nextNodes,
      fileDescriptors: state.fileDescriptors.map((fd) =>
        toDelete.has(fd.inode) ? { ...fd, state: 'closed' as const } : fd
      ),
    },
  };
}

export function vfsMoveOrRename(
  state: VfsState,
  srcPath: string,
  destPath: string
): { state: VfsState; error?: string } {
  const src = resolvePath(state, srcPath);
  if (!src) return { state, error: `Source "${srcPath}" not found.` };
  if (src.inode === state.rootInode) return { state, error: 'Cannot move root directory.' };

  const normDest = normalizePath('/', destPath);
  const existingDest = resolvePath(state, normDest);

  let targetParent: VfsNode;
  let newName: string;

  if (existingDest && existingDest.type === 'directory') {
    targetParent = existingDest;
    newName = src.name;
  } else {
    const parts = normDest.split('/').filter(Boolean);
    newName = parts[parts.length - 1];
    const parentPath = '/' + parts.slice(0, -1).join('/');
    const parent = resolvePath(state, parentPath);
    if (!parent || parent.type !== 'directory') {
      return { state, error: `Destination parent "${parentPath}" not found.` };
    }
    targetParent = parent;
  }

  if (targetParent.children.some((id) => state.nodes[id]?.name === newName && id !== src.inode)) {
    return { state, error: `Destination "${newName}" already exists.` };
  }

  const oldParent = src.parentInode !== null ? state.nodes[src.parentInode] : null;
  const nextNodes = { ...state.nodes };

  if (oldParent && oldParent.inode !== targetParent.inode) {
    nextNodes[oldParent.inode] = {
      ...oldParent,
      children: oldParent.children.filter((id) => id !== src.inode),
      modifiedAt: Date.now(),
    };
    nextNodes[targetParent.inode] = {
      ...targetParent,
      children: [...targetParent.children, src.inode],
      modifiedAt: Date.now(),
    };
  }

  nextNodes[src.inode] = {
    ...src,
    name: newName,
    parentInode: targetParent.inode,
    modifiedAt: Date.now(),
  };

  const blocks = state.blocks.map((b) =>
    b.inode === src.inode ? { ...b, fileName: newName } : { ...b }
  );

  return { state: { ...state, nodes: nextNodes, blocks } };
}

export function vfsCopyFile(
  state: VfsState,
  srcPath: string,
  destPath: string
): { state: VfsState; error?: string } {
  const src = resolvePath(state, srcPath);
  if (!src) return { state, error: `Source "${srcPath}" not found.` };
  if (src.type !== 'file') return { state, error: 'Copy currently supports files.' };

  const normDest = normalizePath('/', destPath);
  const existingDest = resolvePath(state, normDest);
  const finalPath =
    existingDest && existingDest.type === 'directory'
      ? normalizePath(normDest, src.name)
      : normDest;

  return vfsCreateNode(state, finalPath, 'file', src.owner, src.content);
}

export function vfsUpdatePermissions(
  state: VfsState,
  inode: number,
  permissions: FilePermissions,
  owner?: string
): VfsState {
  const node = state.nodes[inode];
  if (!node) return state;
  return {
    ...state,
    nodes: {
      ...state.nodes,
      [inode]: {
        ...node,
        permissions,
        owner: owner ?? node.owner,
        modifiedAt: Date.now(),
      },
    },
  };
}

export function vfsOpenFile(
  state: VfsState,
  fullPath: string,
  pid: number,
  mode: 'r' | 'w' | 'rw' = 'r'
): { state: VfsState; fd?: FileDescriptor; error?: string } {
  const node = resolvePath(state, fullPath);
  if (!node) return { state, error: `File "${fullPath}" not found.` };
  if (node.type !== 'file') return { state, error: `"${fullPath}" is a directory.` };

  const fd: FileDescriptor = {
    fd: state.nextFd,
    pid,
    inode: node.inode,
    path: getNodePath(state, node.inode),
    mode,
    offset: 0,
    state: 'open',
  };

  return {
    state: {
      ...state,
      nextFd: state.nextFd + 1,
      fileDescriptors: [fd, ...state.fileDescriptors].slice(0, 40),
    },
    fd,
  };
}

export function vfsCloseFd(state: VfsState, fdNum: number): VfsState {
  return {
    ...state,
    fileDescriptors: state.fileDescriptors.map((fd) =>
      fd.fd === fdNum ? { ...fd, state: 'closed' as const } : fd
    ),
  };
}

export function vfsRebuildAllocation(
  state: VfsState,
  method: FilesystemAllocationMethod
): VfsState {
  let blocks: DiskBlock[] = Array.from({ length: state.totalBlocks }, (_, idx) => ({
    index: idx,
    inode: idx < 2 ? 0 : null,
    fileName: idx === 0 ? 'superblock' : idx === 1 ? 'inode_table' : null,
    role: idx < 2 ? 'system' : 'free',
    nextBlock: null,
  }));

  const nextNodes: Record<number, VfsNode> = {};
  for (const node of Object.values(state.nodes)) {
    if (node.type === 'file') {
      const needed = Math.max(1, Math.ceil(node.sizeBytes / state.blockSizeBytes));
      const alloc = allocateBlocks(blocks, method, node.inode, node.name, needed);
      if (!alloc.error) {
        blocks = alloc.blocks;
        nextNodes[node.inode] = {
          ...node,
          blocks: alloc.allocated,
          indexBlock: alloc.indexBlock,
        };
      } else {
        nextNodes[node.inode] = { ...node, blocks: [], indexBlock: null };
      }
    } else {
      nextNodes[node.inode] = { ...node };
    }
  }

  return {
    ...state,
    allocationMethod: method,
    blocks,
    nodes: nextNodes,
  };
}

export function getVfsDiskStats(state: VfsState) {
  const usedBlocks = state.blocks.filter((b) => b.role !== 'free').length;
  const freeBlocks = state.totalBlocks - usedBlocks;
  const usedPercent = Number(((usedBlocks / state.totalBlocks) * 100).toFixed(1));

  // Count free fragments (number of separate contiguous free runs)
  let freeRuns = 0;
  let inRun = false;
  for (const b of state.blocks) {
    if (b.role === 'free' && !inRun) {
      freeRuns++;
      inRun = true;
    } else if (b.role !== 'free') {
      inRun = false;
    }
  }

  return {
    totalBlocks: state.totalBlocks,
    usedBlocks,
    freeBlocks,
    usedPercent,
    freeFragments: freeRuns,
    fileCount: Object.values(state.nodes).filter((n) => n.type === 'file').length,
    dirCount: Object.values(state.nodes).filter((n) => n.type === 'directory').length,
  };
}
