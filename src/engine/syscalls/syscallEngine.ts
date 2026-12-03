import {
  KernelComponentId,
  SimulationState,
  SyscallCategory,
  SyscallExecutionRecord,
  SyscallTransitionStep,
} from '../types';
import { cloneVirtualProcess, transitionProcessState } from '../process/processEngine';
import { allocateProcessMemory, deallocateProcessMemory } from '../memory/memoryEngine';
import {
  normalizePath,
  parseOctalPermissions,
  resolvePath,
  vfsCreateNode,
  vfsDeleteNode,
  vfsOpenFile,
  vfsUpdatePermissions,
  vfsWriteFile,
} from '../filesystem/vfsEngine';
import { checkVfsPermission, appendSecurityAudit } from '../security/securityEngine';
import { pipeWrite } from '../ipc/ipcEngine';
import { triggerDeviceIo } from '../devices/deviceEngine';

export interface SyscallSpec {
  name: string;
  category: SyscallCategory;
  signature: string;
  description: string;
  defaultArgs: Record<string, string | number>;
}

export const SYSCALL_CATALOG: SyscallSpec[] = [
  {
    name: 'fork',
    category: 'process',
    signature: 'pid_t fork(pid_t parent_pid)',
    description: 'Clones an existing process PCB and address space metadata into a new child process.',
    defaultArgs: { parent_pid: 3 },
  },
  {
    name: 'kill',
    category: 'process',
    signature: 'int kill(pid_t pid, int sig)',
    description: 'Delivers a termination or control signal to a target virtual process.',
    defaultArgs: { pid: 4, sig: 'SIGTERM' },
  },
  {
    name: 'open',
    category: 'file',
    signature: 'int open(const char *path, const char *mode)',
    description: 'Checks VFS permissions and allocates a new file descriptor for the target file.',
    defaultArgs: { path: '/home/engineer/readme.txt', mode: 'r' },
  },
  {
    name: 'write',
    category: 'file',
    signature: 'ssize_t write(const char *path, const char *data)',
    description: 'Writes bytes to a VFS file after verifying write permissions and allocating blocks.',
    defaultArgs: { path: '/home/engineer/notes.txt', data: 'OSForge syscall write test' },
  },
  {
    name: 'unlink',
    category: 'file',
    signature: 'int unlink(const char *path)',
    description: 'Removes a file entry and releases its allocated disk blocks.',
    defaultArgs: { path: '/home/engineer/notes.txt' },
  },
  {
    name: 'mmap',
    category: 'memory',
    signature: 'void* mmap(pid_t pid, size_t size_kb)',
    description: 'Allocates virtual pages and maps physical frames into a process page table.',
    defaultArgs: { pid: 3, size_kb: 16 },
  },
  {
    name: 'munmap',
    category: 'memory',
    signature: 'int munmap(pid_t pid)',
    description: 'Releases physical frames and invalidates TLB entries for the process.',
    defaultArgs: { pid: 4 },
  },
  {
    name: 'dev_io',
    category: 'device',
    signature: 'int ioctl(const char *device_id, const char *payload)',
    description: 'Submits an I/O buffer request to a virtual hardware driver and raises an IRQ or DMA cycle.',
    defaultArgs: { device_id: 'dev-disk', payload: 'READ_SECTOR_42' },
  },
  {
    name: 'pipe_write',
    category: 'ipc',
    signature: 'ssize_t write(int pipe_id, const char *msg)',
    description: 'Writes a message payload into a kernel IPC pipe ring buffer.',
    defaultArgs: { pipe_id: 'pipe-1', msg: 'hello_from_syscall' },
  },
  {
    name: 'chmod',
    category: 'security',
    signature: 'int chmod(const char *path, const char *octal_mode)',
    description: 'Updates rwx permissions on a VFS inode (requires owner or root credentials).',
    defaultArgs: { path: '/home/engineer/readme.txt', octal_mode: '644' },
  },
  {
    name: 'getuid',
    category: 'security',
    signature: 'uid_t getuid(void)',
    description: 'Returns the numeric UID of the active simulated user context.',
    defaultArgs: {},
  },
];

function buildTransitionSteps(
  syscallName: string,
  handlerDetail: string,
  returnDetail: string
): SyscallTransitionStep[] {
  return [
    {
      phase: 'User Mode',
      detail: `Process places syscall "${syscallName}" arguments into registers and invokes TRAP instruction.`,
      ring: 3,
    },
    {
      phase: 'Trap / Interrupt',
      detail: 'CPU switches privilege level Ring 3 -> Ring 0, saves user PC/SP, and jumps to syscall vector.',
      ring: 0,
    },
    {
      phase: 'Kernel Dispatcher',
      detail: `Syscall table resolves sys_${syscallName}() and validates caller credentials and parameters.`,
      ring: 0,
    },
    {
      phase: 'Subsystem Execution',
      detail: handlerDetail,
      ring: 0,
    },
    {
      phase: 'Return to User',
      detail: `${returnDetail}. Restores Ring 3 execution context.`,
      ring: 3,
    },
  ];
}

export function executeSyscall(
  sim: SimulationState,
  name: string,
  args: Record<string, string | number>,
  callerPid = 3,
  disabledKernelComponents: KernelComponentId[] = []
): { state: SimulationState; record: SyscallExecutionRecord } {
  const tick = sim.tick;
  const user = sim.security.currentUser;
  const disabledSet = new Set(disabledKernelComponents);

  const makeRecord = (
    category: SyscallCategory,
    returnValue: number | string,
    errno: string | null,
    summary: string,
    handlerDetail: string
  ): SyscallExecutionRecord => ({
    id: `sys-${tick}-${sim.syscalls.length + 1}`,
    tick,
    name,
    category,
    callerPid,
    callerUser: user,
    args,
    returnValue,
    errno,
    summary,
    steps: buildTransitionSteps(
      name,
      handlerDetail,
      errno ? `Returned -1 (${errno})` : `Returned ${returnValue}`
    ),
  });

  if (disabledSet.has('syscall_interface')) {
    const rec = makeRecord(
      'process',
      -1,
      'ENOSYS',
      'System Call Interface is disabled in Kernel Architecture Lab.',
      'Trap vector unavailable.'
    );
    return { state: { ...sim, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
  }

  let next = { ...sim };

  if (name === 'fork') {
    const parentPid = Number(args.parent_pid ?? callerPid);
    const parent = sim.processes.find((p) => p.pid === parentPid && p.state !== 'Terminated');
    if (!parent) {
      const rec = makeRecord('process', -1, 'ESRCH', `Parent PID ${parentPid} not found or terminated.`, 'Process table lookup failed.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const newPid = sim.nextPid;
    const cloned = cloneVirtualProcess(parent, newPid, tick);
    const alloc = allocateProcessMemory(sim.memory, newPid, cloned.process.name, cloned.process.memoryKB, tick);
    next = {
      ...next,
      nextPid: newPid + 1,
      processes: [...sim.processes, cloned.process],
      processHistory: [cloned.event, ...sim.processHistory].slice(0, 100),
      memory: alloc.state,
    };
    const rec = makeRecord(
      'process',
      newPid,
      null,
      `Forked PID ${parentPid} into child PID ${newPid} (${cloned.process.name}).`,
      `Allocated PCB #${newPid} and mapped ${alloc.allocatedFrames.length} physical RAM frame(s).`
    );
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'kill') {
    const targetPid = Number(args.pid);
    const target = sim.processes.find((p) => p.pid === targetPid);
    if (!target) {
      const rec = makeRecord('process', -1, 'ESRCH', `Target PID ${targetPid} does not exist.`, 'PID lookup returned null.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    if (target.owner !== user && user !== 'root' && !disabledSet.has('security_subsystem')) {
      next.security = appendSecurityAudit(
        sim.security,
        tick,
        'SYSCALL_KILL',
        `PID ${targetPid}`,
        false,
        `User "${user}" cannot signal process owned by "${target.owner}".`
      );
      const rec = makeRecord('process', -1, 'EPERM', `Permission denied: PID ${targetPid} is owned by ${target.owner}.`, 'Security subsystem rejected signal.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const trans = transitionProcessState(target, 'Terminated', tick, `Terminated via kill(${targetPid})`);
    next = {
      ...next,
      processes: sim.processes.map((p) => (p.pid === targetPid ? trans.process : p)),
      processHistory: trans.event ? [trans.event, ...sim.processHistory].slice(0, 100) : sim.processHistory,
      memory: deallocateProcessMemory(sim.memory, targetPid),
    };
    const rec = makeRecord('process', 0, null, `Terminated PID ${targetPid} and freed its memory frames.`, 'PCB transitioned to Terminated and frames reclaimed.');
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'open') {
    if (disabledSet.has('vfs')) {
      const rec = makeRecord('file', -1, 'ENOSYS', 'VFS subsystem is disabled.', 'VFS call rejected.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const path = normalizePath(sim.currentWorkingDir, String(args.path ?? ''));
    const mode = (String(args.mode ?? 'r') as 'r' | 'w' | 'rw') || 'r';
    const node = resolvePath(sim.vfs, path);
    if (!node) {
      const rec = makeRecord('file', -1, 'ENOENT', `File "${path}" does not exist.`, 'Path walk returned ENOENT.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const op = mode === 'r' ? 'read' : 'write';
    const perm = disabledSet.has('security_subsystem')
      ? { allowed: true, reason: 'Security bypassed' }
      : checkVfsPermission(sim.security, node, op);
    if (!perm.allowed) {
      next.security = appendSecurityAudit(sim.security, tick, 'SYSCALL_OPEN', path, false, perm.reason);
      const rec = makeRecord('file', -1, 'EACCES', perm.reason, 'Permission check failed on inode.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const opened = vfsOpenFile(sim.vfs, path, callerPid, mode);
    if (opened.error || !opened.fd) {
      const rec = makeRecord('file', -1, 'EISDIR', opened.error ?? 'Unable to open.', 'VFS open failed.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    next = { ...next, vfs: opened.state, totalIoOperations: sim.totalIoOperations + 1 };
    const rec = makeRecord('file', opened.fd.fd, null, `Opened "${path}" as FD ${opened.fd.fd} (mode ${mode}).`, `Allocated FD ${opened.fd.fd} pointing to inode #${node.inode}.`);
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'write') {
    if (disabledSet.has('vfs')) {
      const rec = makeRecord('file', -1, 'ENOSYS', 'VFS subsystem is disabled.', 'VFS call rejected.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const path = normalizePath(sim.currentWorkingDir, String(args.path ?? ''));
    const data = String(args.data ?? '');
    const existing = resolvePath(sim.vfs, path);
    if (existing && !disabledSet.has('security_subsystem')) {
      const perm = checkVfsPermission(sim.security, existing, 'write');
      if (!perm.allowed) {
        next.security = appendSecurityAudit(sim.security, tick, 'SYSCALL_WRITE', path, false, perm.reason);
        const rec = makeRecord('file', -1, 'EACCES', perm.reason, 'Inode write permission denied.');
        return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
      }
    }
    const res = existing
      ? vfsWriteFile(sim.vfs, path, data, false)
      : vfsCreateNode(sim.vfs, path, 'file', user, data);
    if (res.error) {
      const rec = makeRecord('file', -1, 'ENOSPC', res.error, 'Block allocation or parent lookup failed.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    next = { ...next, vfs: res.state, totalIoOperations: sim.totalIoOperations + 1 };
    const rec = makeRecord('file', data.length, null, `Wrote ${data.length} bytes to "${path}".`, `Updated inode #${res.node?.inode} and disk block map.`);
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'unlink') {
    const path = normalizePath(sim.currentWorkingDir, String(args.path ?? ''));
    const existing = resolvePath(sim.vfs, path);
    if (!existing) {
      const rec = makeRecord('file', -1, 'ENOENT', `Path "${path}" not found.`, 'Inode lookup failed.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    if (!disabledSet.has('security_subsystem')) {
      const perm = checkVfsPermission(sim.security, existing, 'write');
      if (!perm.allowed) {
        const rec = makeRecord('file', -1, 'EACCES', perm.reason, 'Unlink permission check failed.');
        return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
      }
    }
    const del = vfsDeleteNode(sim.vfs, path);
    if (del.error) {
      const rec = makeRecord('file', -1, 'EBUSY', del.error, 'Unlink rejected.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    next = { ...next, vfs: del.state, totalIoOperations: sim.totalIoOperations + 1 };
    const rec = makeRecord('file', 0, null, `Unlinked "${path}" and freed its disk blocks.`, 'Removed directory entry and reclaimed blocks.');
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'mmap') {
    const pid = Number(args.pid ?? callerPid);
    const sizeKB = Math.max(4, Number(args.size_kb ?? 16));
    const proc = sim.processes.find((p) => p.pid === pid);
    if (!proc) {
      const rec = makeRecord('memory', -1, 'ESRCH', `Process PID ${pid} not found.`, 'Memory manager lookup failed.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const alloc = allocateProcessMemory(sim.memory, pid, proc.name, sizeKB, tick);
    if (alloc.error) {
      const rec = makeRecord('memory', -1, 'ENOMEM', alloc.error, 'No free physical RAM frames.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    next = { ...next, memory: alloc.state };
    const rec = makeRecord(
      'memory',
      `0x${(alloc.allocatedFrames[0] * sim.memory.pageSizeBytes).toString(16).padStart(4, '0')}`,
      null,
      `Mapped ${sizeKB} KB (${alloc.allocatedFrames.length} frames) for PID ${pid}.`,
      `Updated page table for PID ${pid} with frame(s) [${alloc.allocatedFrames.join(', ')}].`
    );
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'munmap') {
    const pid = Number(args.pid ?? callerPid);
    next = { ...next, memory: deallocateProcessMemory(sim.memory, pid) };
    const rec = makeRecord('memory', 0, null, `Released memory frames and flushed TLB for PID ${pid}.`, 'Physical frames returned to free pool.');
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'dev_io') {
    if (disabledSet.has('device_drivers')) {
      const rec = makeRecord('device', -1, 'ENODEV', 'Device Drivers subsystem is disabled.', 'Driver dispatch rejected.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const devId = String(args.device_id ?? 'dev-disk');
    const payload = String(args.payload ?? 'IO_REQ');
    const io = triggerDeviceIo(sim.devices, sim.interrupts, devId, payload, tick);
    next = {
      ...next,
      devices: io.devices,
      interrupts: io.interrupts,
      totalIoOperations: sim.totalIoOperations + 1,
    };
    const rec = makeRecord('device', 0, null, io.message, io.message);
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'pipe_write') {
    if (disabledSet.has('ipc_subsystem')) {
      const rec = makeRecord('ipc', -1, 'ENOSYS', 'IPC subsystem is disabled.', 'Pipe write rejected.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const pipeId = String(args.pipe_id ?? 'pipe-1');
    const msg = String(args.msg ?? 'ping');
    const res = pipeWrite(sim.ipc, pipeId, msg);
    if (res.error) {
      const rec = makeRecord('ipc', -1, 'EAGAIN', res.error, 'Pipe write buffer full or missing.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    next = { ...next, ipc: res.state };
    const rec = makeRecord('ipc', msg.length, null, `Wrote "${msg}" into pipe ${pipeId}.`, 'Appended message to kernel pipe buffer.');
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'chmod') {
    const path = normalizePath(sim.currentWorkingDir, String(args.path ?? ''));
    const modeStr = String(args.octal_mode ?? '644');
    const node = resolvePath(sim.vfs, path);
    if (!node) {
      const rec = makeRecord('security', -1, 'ENOENT', `Path "${path}" not found.`, 'Inode lookup failed.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    if (node.owner !== user && user !== 'root') {
      const rec = makeRecord('security', -1, 'EPERM', `Only owner "${node.owner}" or root may chmod "${path}".`, 'Ownership check failed.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    const perms = parseOctalPermissions(modeStr);
    if (!perms) {
      const rec = makeRecord('security', -1, 'EINVAL', `Invalid octal mode "${modeStr}". Use 3 octal digits like 644 or 755.`, 'Mode parser failed.');
      return { state: { ...next, syscalls: [rec, ...sim.syscalls].slice(0, 60) }, record: rec };
    }
    next = { ...next, vfs: vfsUpdatePermissions(sim.vfs, node.inode, perms) };
    const rec = makeRecord('security', 0, null, `Updated permissions of "${path}" to ${modeStr}.`, `Inode #${node.inode} mode bits updated.`);
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  if (name === 'getuid') {
    const u = sim.security.users.find((usr) => usr.username === user);
    const uid = u?.uid ?? 1000;
    const rec = makeRecord('security', uid, null, `Current user "${user}" has UID ${uid}.`, 'Read credential structure from active task.');
    return { state: { ...next, syscalls: [rec, ...next.syscalls].slice(0, 60) }, record: rec };
  }

  const unknown = makeRecord('process', -1, 'ENOSYS', `Unknown system call "${name}".`, 'Syscall number not mapped.');
  return { state: { ...next, syscalls: [unknown, ...sim.syscalls].slice(0, 60) }, record: unknown };
}
