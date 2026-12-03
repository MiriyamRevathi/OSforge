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
