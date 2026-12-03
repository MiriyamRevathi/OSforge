import { KernelArchitecture, KernelComponentId, KernelComponentSpec } from '../types';

export const KERNEL_COMPONENTS: KernelComponentSpec[] = [
  {
    id: 'syscall_interface',
    name: 'System Call Interface',
    shortName: 'Syscall Trap',
    ring: 'boundary',
    description:
      'Controlled hardware trap gateway (SVC / SYSCALL / INT 0x80) transitioning execution safely from User Mode (Ring 3) to Kernel Mode (Ring 0).',
    responsibilities: [
      'Validate user-space pointers and arguments',
      'Dispatch trap numbers to kernel service handlers',
      'Save user registers and return POSIX-style status codes',
    ],
    interfaces: ['sys_fork()', 'sys_open()', 'sys_read()', 'sys_mmap()', 'sys_kill()'],
    dependencies: ['interrupt_handler', 'security_subsystem'],
    critical: true,
    inUserSpaceForMicrokernel: false,
    ipcOverheadMs: 0.08,
  },
  {
    id: 'process_manager',
    name: 'Process Manager',
    shortName: 'Process Mgr',
    ring: 'kernel',
    description:
      'Manages process lifecycle, Process Control Blocks (PCBs), parent-child hierarchy, and context-switch state saving.',
    responsibilities: [
      'Allocate and initialize PCBs on process creation',
      'Track Ready, Running, Waiting, Suspended, and Terminated states',
      'Reap terminated children and maintain process trees',
    ],
    interfaces: ['proc_create()', 'proc_clone()', 'proc_exit()', 'proc_switch()'],
    dependencies: ['memory_manager', 'cpu_scheduler'],
    critical: true,
    inUserSpaceForMicrokernel: false,
    ipcOverheadMs: 0.12,
  },
  {
    id: 'cpu_scheduler',
    name: 'CPU Scheduler',
    shortName: 'Scheduler',
    ring: 'kernel',
    description:
      'Selects the next runnable thread/process from Ready queues according to the active scheduling policy and preempts on timer ticks.',
    responsibilities: [
      'Maintain ready queues and priority buckets',
      'Enforce time-slice quantum preemption',
      'Balance load across virtual CPU cores',
    ],
    interfaces: ['sched_pick_next()', 'sched_enqueue()', 'sched_tick()', 'sched_yield()'],
    dependencies: ['interrupt_handler', 'process_manager'],
    critical: true,
    inUserSpaceForMicrokernel: false,
    ipcOverheadMs: 0.05,
  },
  {
    id: 'memory_manager',
    name: 'Memory Manager & MMU',
    shortName: 'Memory Mgr',
    ring: 'kernel',
    description:
      'Controls physical frame allocation, virtual address translation, multi-level page tables, TLB invalidation, and page fault handling.',
    responsibilities: [
      'Map virtual pages to physical RAM frames',
      'Handle page faults via configured replacement policy',
      'Isolate process address spaces and enforce RWX page bits',
    ],
    interfaces: ['mm_alloc_frames()', 'mm_translate()', 'mm_handle_fault()', 'mm_free()'],
    dependencies: ['interrupt_handler'],
    critical: true,
    inUserSpaceForMicrokernel: false,
    ipcOverheadMs: 0.09,
  },
  {
    id: 'vfs',
    name: 'Virtual Filesystem (VFS)',
    shortName: 'VFS Layer',
    ring: 'kernel',
    description:
      'Abstracts directory hierarchies, inodes, open file descriptors, permission checks, and disk block allocation strategies.',
    responsibilities: [
      'Resolve hierarchical paths to inodes',
      'Manage per-process open file descriptor tables',
      'Allocate contiguous, linked, or indexed disk blocks',
    ],
    interfaces: ['vfs_open()', 'vfs_read()', 'vfs_write()', 'vfs_mkdir()', 'vfs_unlink()'],
    dependencies: ['device_drivers', 'security_subsystem', 'memory_manager'],
    critical: false,
    inUserSpaceForMicrokernel: true,
    ipcOverheadMs: 0.35,
  },
  {
    id: 'device_drivers',
    name: 'Device Drivers & I/O',
    shortName: 'Drivers',
    ring: 'kernel',
    description:
      'Translates generic kernel I/O requests into device-specific control registers, buffers, polling loops, and DMA descriptors.',
    responsibilities: [
      'Service keyboard, display, disk, timer, and network controllers',
      'Manage circular I/O buffers and DMA rings',
      'Register IRQ handlers with the interrupt controller',
    ],
    interfaces: ['drv_read()', 'drv_write()', 'drv_ioctl()', 'drv_dma_start()'],
    dependencies: ['interrupt_handler', 'memory_manager'],
    critical: false,
    inUserSpaceForMicrokernel: true,
    ipcOverheadMs: 0.42,
  },
  {
    id: 'interrupt_handler',
    name: 'Interrupt & Trap Controller',
    shortName: 'Interrupts',
    ring: 'kernel',
    description:
      'Routes asynchronous hardware IRQs and synchronous CPU exceptions (page faults, divide errors, syscalls) to registered ISRs.',
    responsibilities: [
      'Dispatch hardware IRQ vectors to driver ISRs',
      'Deliver timer ticks to preempt running processes',
      'Mask and prioritize nested interrupts',
    ],
    interfaces: ['irq_register()', 'irq_dispatch()', 'irq_ack()', 'trap_enter()'],
    dependencies: [],
    critical: true,
    inUserSpaceForMicrokernel: false,
    ipcOverheadMs: 0.04,
  },
  {
    id: 'ipc_subsystem',
    name: 'IPC & Synchronization',
    shortName: 'IPC Engine',
    ring: 'kernel',
    description:
      'Provides pipes, message queues, shared memory segments, semaphores, mutexes, and asynchronous signals between isolated processes.',
    responsibilities: [
      'Pass byte streams and structured messages safely across address spaces',
      'Block and wake threads waiting on locks or semaphores',
      'Deliver POSIX-like signals to target processes',
    ],
    interfaces: ['ipc_pipe()', 'ipc_msg_send()', 'ipc_shm_attach()', 'ipc_sem_wait()'],
    dependencies: ['process_manager', 'memory_manager'],
    critical: false,
    inUserSpaceForMicrokernel: false,
    ipcOverheadMs: 0.14,
  },
  {
    id: 'security_subsystem',
    name: 'Security & Permissions',
    shortName: 'Security',
    ring: 'kernel',
    description:
      'Enforces user/group credentials, rwx access control lists, capability boundaries, and Ring 0 / Ring 3 privilege isolation.',
    responsibilities: [
      'Verify UID/GID permissions before VFS and signal operations',
      'Reject privileged Ring 0 operations attempted from User Mode',
      'Record security audit events for inspection',
    ],
    interfaces: ['sec_check_perm()', 'sec_verify_ring()', 'sec_audit_log()'],
    dependencies: ['process_manager'],
    critical: false,
    inUserSpaceForMicrokernel: true,
    ipcOverheadMs: 0.18,
  },
];

export interface ArchitectureComparisonRow {
  architecture: KernelArchitecture;
  label: string;
  kernelSpaceServices: string;
  userSpaceServices: string;
  syscallLatencyRelative: string;
  faultIsolation: string;
  extensibility: string;
  examples: string;
}

export const ARCHITECTURE_COMPARISON: ArchitectureComparisonRow[] = [
  {
    architecture: 'monolithic',
    label: 'Monolithic Kernel',
    kernelSpaceServices: 'Scheduler, Memory, VFS, Drivers, IPC, Security all in Ring 0',
    userSpaceServices: 'Applications, Shell, System Libraries',
    syscallLatencyRelative: 'Lowest (direct function calls inside Ring 0)',
    faultIsolation: 'Lower — a driver fault can panic the kernel',
    extensibility: 'Requires kernel rebuild or careful in-kernel hooks',
    examples: 'Classic UNIX, early Linux, FreeBSD core',
  },
  {
    architecture: 'microkernel',
    label: 'Microkernel',
    kernelSpaceServices: 'Minimal IPC, Interrupts, Basic Scheduling, Address Spaces',
    userSpaceServices: 'VFS Server, Device Drivers, Security Server, Network Stack',
    syscallLatencyRelative: 'Higher (extra user/kernel IPC message hops)',
    faultIsolation: 'Highest — crashed driver restarts in user space',
    extensibility: 'Very High — add or restart OS servers without rebooting',
    examples: 'seL4, QNX Neutrino, MINIX 3, Mach',
  },
  {
    architecture: 'hybrid',
    label: 'Hybrid Kernel',
    kernelSpaceServices: 'Scheduler, Memory, VFS, Core Drivers, Security Manager',
    userSpaceServices: 'Auxiliary Drivers, Windowing/Subsystems, User Daemons',
    syscallLatencyRelative: 'Low-Moderate (hot paths stay in Ring 0)',
    faultIsolation: 'Moderate-High — critical paths protected, user servers isolated',
    extensibility: 'High — balances performance and modular servers',
    examples: 'Windows NT, XNU (macOS / Darwin)',
  },
  {
    architecture: 'modular',
    label: 'Modular Monolithic',
    kernelSpaceServices: 'Core kernel + dynamically loadable Ring 0 kernel modules',
    userSpaceServices: 'Applications, Daemons, Shell',
    syscallLatencyRelative: 'Low (modules execute natively in Ring 0)',
    faultIsolation: 'Moderate — hot-swappable modules still share Ring 0',
    extensibility: 'High — load/unload drivers and filesystems at runtime',
    examples: 'Modern Linux (LKM), NetBSD, Solaris',
  },
];

export interface KernelImpactAnalysis {
  activeCount: number;
  disabledCount: number;
  userSpaceServiceCount: number;
  kernelSpaceServiceCount: number;
  estimatedSyscallOverheadUs: number;
  faultIsolationScore: number; // deterministic architectural metric derived from placement
  degradedCapabilities: string[];
  brokenDependencies: { component: KernelComponentId; missingDependency: KernelComponentId }[];
}

export function getComponentPlacement(
  component: KernelComponentSpec,
  architecture: KernelArchitecture
): 'user' | 'kernel' | 'boundary' {
  if (component.ring === 'boundary') return 'boundary';
  if (architecture === 'microkernel' && component.inUserSpaceForMicrokernel) {
    return 'user';
  }
  if (architecture === 'hybrid' && component.id === 'device_drivers') {
    return 'user';
  }
  return 'kernel';
}

export function analyzeKernelConfiguration(
  architecture: KernelArchitecture,
  disabled: KernelComponentId[]
): KernelImpactAnalysis {
  const disabledSet = new Set(disabled);
  const brokenDependencies: { component: KernelComponentId; missingDependency: KernelComponentId }[] = [];
  const degradedCapabilities: string[] = [];

  let userSpaceServiceCount = 0;
  let kernelSpaceServiceCount = 0;
  let overheadUs = 1.2;

  for (const comp of KERNEL_COMPONENTS) {
    const isDisabled = disabledSet.has(comp.id);
    const placement = getComponentPlacement(comp, architecture);

    if (!isDisabled) {
      if (placement === 'user') {
        userSpaceServiceCount++;
        overheadUs += comp.ipcOverheadMs * 10;
      } else if (placement === 'kernel') {
        kernelSpaceServiceCount++;
        overheadUs += comp.ipcOverheadMs * 2.5;
      } else {
        overheadUs += comp.ipcOverheadMs * 3;
      }

      for (const dep of comp.dependencies) {
        if (disabledSet.has(dep)) {
          brokenDependencies.push({ component: comp.id, missingDependency: dep });
        }
      }
    } else {
      if (comp.id === 'vfs') {
        degradedCapabilities.push('File operations (open, read, write, ls) are unavailable while VFS is disabled.');
      } else if (comp.id === 'device_drivers') {
        degradedCapabilities.push('Hardware I/O and DMA transfers halt without Device Drivers.');
      } else if (comp.id === 'ipc_subsystem') {
        degradedCapabilities.push('Pipes, shared memory, semaphores, and signals cannot be created.');
      } else if (comp.id === 'security_subsystem') {
        degradedCapabilities.push('Permission enforcement and Ring 0/3 checks are bypassed in simulation.');
      } else {
        degradedCapabilities.push(`${comp.name} is critical — disabling it halts normal kernel execution.`);
      }
    }
  }

  const baseIsolation =
    architecture === 'microkernel'
      ? 92
      : architecture === 'hybrid'
        ? 76
        : architecture === 'modular'
          ? 64
          : 55;
  const securityPenalty = disabledSet.has('security_subsystem') ? 25 : 0;
  const brokenPenalty = Math.min(30, brokenDependencies.length * 8);

  return {
    activeCount: KERNEL_COMPONENTS.length - disabledSet.size,
    disabledCount: disabledSet.size,
    userSpaceServiceCount,
    kernelSpaceServiceCount,
    estimatedSyscallOverheadUs: Number(overheadUs.toFixed(2)),
    faultIsolationScore: Math.max(10, baseIsolation - securityPenalty - brokenPenalty),
    degradedCapabilities,
    brokenDependencies,
  };
}
