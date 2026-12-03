import { WorkspaceId } from '../engine/types';

export interface GuidedLesson {
  id: string;
  title: string;
  difficulty: 'Foundations' | 'Intermediate' | 'Systems Engineer';
  estimatedMinutes: number;
  targetWorkspace: WorkspaceId;
  summary: string;
  steps: string[];
  keyTakeaway: string;
  quiz: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

export interface PracticalChallenge {
  id: string;
  title: string;
  difficulty: 'Foundations' | 'Intermediate' | 'Systems Engineer';
  targetWorkspace: WorkspaceId;
  objective: string;
  hint: string;
  explanation: string;
}

export const GUIDED_LESSONS: GuidedLesson[] = [
  {
    id: 'lesson-kernel-rings',
    title: '01. Kernel Architectures & Privilege Rings',
    difficulty: 'Foundations',
    estimatedMinutes: 6,
    targetWorkspace: 'kernel',
    summary:
      'Compare monolithic, microkernel, and hybrid designs and understand why CPUs separate User Mode (Ring 3) from Kernel Mode (Ring 0).',
    steps: [
      'Open Kernel Architecture Lab and inspect the Ring 3 / Ring 0 boundary.',
      'Switch your active OS project architecture between Monolithic and Microkernel.',
      'Observe how VFS and Device Drivers relocate to User Space in a Microkernel, raising fault isolation while adding IPC latency.',
    ],
    keyTakeaway:
      'Monolithic kernels maximize direct-call speed; microkernels minimize the trusted computing base (TCB) for superior driver fault isolation.',
    quiz: {
      question: 'Why does a microkernel typically have slightly higher system-call latency than a monolithic kernel?',
      options: [
        'Because microkernels cannot use hardware interrupts',
        'Because user-space OS servers require extra IPC message passing across privilege boundaries',
        'Because microkernels disable virtual memory paging',
        'Because microkernels only support single-core CPUs',
      ],
      correctIndex: 1,
      explanation:
        'Moving drivers and filesystems into isolated user-space processes means requests traverse IPC boundaries instead of direct Ring 0 function calls.',
    },
  },
  {
    id: 'lesson-cpu-scheduling',
    title: '02. CPU Scheduling Trade-Offs & Convoy Effect',
    difficulty: 'Foundations',
    estimatedMinutes: 8,
    targetWorkspace: 'scheduler',
    summary:
      'Analyze how FCFS suffers from the convoy effect, how SJF/SRTF minimize average waiting time, and how Round Robin and MLFQ improve responsiveness.',
    steps: [
      'Open CPU Scheduling Simulator with the default 5-process workload.',
      'Run FCFS and record the Average Waiting Time and Response Time.',
      'Run the full Comparison Matrix to contrast SRTF, Round Robin, and MLFQ on the identical workload.',
    ],
    keyTakeaway:
      'SRTF achieves theoretically minimal average waiting time, while MLFQ balances low response time for interactive tasks with high batch throughput.',
    quiz: {
      question: 'Which scheduling algorithm is provably optimal for minimizing average waiting time when arrival and burst times are known?',
      options: [
        'First Come First Served (FCFS)',
        'Round Robin with Quantum = 1',
        'Shortest Remaining Time First (SRTF)',
        'Static Priority Non-Preemptive',
      ],
      correctIndex: 2,
      explanation:
        'SRTF (preemptive SJF) always executes the job with the smallest remaining CPU time, minimizing total waiting time across all processes.',
    },
  },
  {
    id: 'lesson-virtual-memory',
    title: '03. Virtual Memory, TLB & Page Replacement',
    difficulty: 'Intermediate',
    estimatedMinutes: 10,
    targetWorkspace: 'memory',
    summary:
      'Trace virtual-to-physical address translation through a 2-level page table and TLB, then compare FIFO, LRU, Optimal, and Clock eviction.',
    steps: [
      'Open Memory Management Lab and translate a virtual address twice for the same process.',
      'Notice the first access misses the TLB and populates it; the second access hits the TLB immediately.',
      'Compare FIFO vs LRU vs Optimal on the reference string to observe Belady’s anomaly and locality benefits.',
    ],
    keyTakeaway:
      'Hardware TLBs cache recent VPN-to-Frame mappings so most memory accesses avoid costly multi-level page table walks.',
    quiz: {
      question: 'What happens immediately when a process accesses a virtual page whose Present bit is 0?',
      options: [
        'The CPU terminates the process immediately without kernel intervention',
        'The MMU raises a Page Fault exception so the OS can load the page into a physical frame',
        'The TLB automatically allocates a contiguous disk sector',
        'The scheduler switches the CPU to polling mode',
      ],
      correctIndex: 1,
      explanation:
        'A missing Present bit triggers a synchronous Page Fault trap to the kernel memory manager, which allocates or evicts a physical frame and updates the page table.',
    },
  },
  {
    id: 'lesson-deadlocks-banker',
    title: '04. Synchronization, Race Conditions & Deadlocks',
    difficulty: 'Systems Engineer',
    estimatedMinutes: 10,
    targetWorkspace: 'ipc',
    summary:
      'Observe lost updates in an unsynchronized producer-consumer buffer, detect cycles in a Wait-For Graph, and test safety with Banker’s Algorithm.',
    steps: [
      'Open IPC & Synchronization Lab and switch Producer-Consumer to Unsynchronized.',
      'Trigger a Concurrent Access step to observe a lost-update race condition on the shared counter.',
      'Inspect the Resource Allocation Graph, inject a circular deadlock, and verify safety sequences in Banker’s Algorithm.',
    ],
    keyTakeaway:
      'Deadlock requires four simultaneous Coffman conditions (mutual exclusion, hold-and-wait, no preemption, circular wait); breaking any one prevents deadlock.',
    quiz: {
      question: 'In Banker’s Algorithm, what defines a SAFE system state?',
      options: [
        'Every process currently holds zero resources',
        'There exists at least one execution sequence where every process can obtain its remaining Need and finish',
        'CPU utilization stays below 50%',
        'No two processes share the same priority level',
      ],
      correctIndex: 1,
      explanation:
        'A state is safe if the OS can order all processes so each one can satisfy its maximum remaining resource need using currently available + previously released resources.',
    },
  },
];

export const PRACTICAL_CHALLENGES: PracticalChallenge[] = [
  {
    id: 'challenge-reduce-wait',
    title: 'Reduce Average Waiting Time',
    difficulty: 'Foundations',
    targetWorkspace: 'scheduler',
    objective:
      'In the CPU Scheduling Simulator, select a scheduling algorithm that achieves an average waiting time strictly lower than FCFS on the active workload.',
    hint: 'Try Shortest Job First (SJF) or Shortest Remaining Time First (SRTF) on the default workload, then click Verify Challenge.',
    explanation:
      'By scheduling shorter bursts ahead of long CPU-bound jobs, SJF/SRTF eliminate the FCFS convoy effect and sharply reduce average waiting time.',
  },
  {
    id: 'challenge-resolve-deadlock',
    title: 'Resolve a Simulated Deadlock',
    difficulty: 'Intermediate',
    targetWorkspace: 'ipc',
    objective:
      'Ensure the IPC Resource Allocation Graph has active assignments/requests with zero circular deadlocks (if deadlocked, break the cycle!).',
    hint: 'Open IPC Lab -> Deadlock & Banker tab. If a cycle exists (P1 -> P2 -> P3 -> P1), remove the cycle-closing request edge or click "Resolve Cycle".',
    explanation:
      'Breaking circular wait (one of the four Coffman conditions) immediately restores progress in the Wait-For Graph.',
  },
  {
    id: 'challenge-page-replacement',
    title: 'Configure an Locality-Aware Page Replacement Policy',
    difficulty: 'Intermediate',
    targetWorkspace: 'memory',
    objective:
      'Configure the virtual Memory Manager to use LRU or Clock replacement and perform at least one address translation that results in a TLB Hit.',
    hint: 'In Memory Management Lab, choose LRU or Clock policy, then translate the exact same Virtual Address (e.g., 4096) twice for PID 1.',
    explanation:
      'The first translation caches the VPN->Frame mapping in the TLB; the second translation hits the TLB without walking the page table.',
  },
  {
    id: 'challenge-race-condition',
    title: 'Identify & Fix a Race Condition',
    difficulty: 'Systems Engineer',
    targetWorkspace: 'ipc',
    objective:
      'Trigger at least one race condition in the Producer-Consumer sandbox while unsynchronized, then re-enable Mutex synchronization to protect the critical section.',
    hint: 'In IPC Lab -> Producer-Consumer, toggle Synchronization OFF, click "Simulate Concurrent Step", then turn Synchronization back ON.',
    explanation:
      'Without mutual exclusion, interleaved read-modify-write instructions lose updates. Re-enabling locks restores atomic state transitions.',
  },
  {
    id: 'challenge-fs-layout',
    title: 'Design a Filesystem Layout',
    difficulty: 'Foundations',
    targetWorkspace: 'filesystem',
    objective:
      'Switch the Virtual Filesystem to Indexed allocation and create a custom directory "/projects" containing at least one file inside it.',
    hint: 'Use either the Virtual Filesystem Lab or the OS Terminal: run "mkdir /projects" and "write /projects/spec.txt hello", and make sure Allocation Method is Indexed.',
    explanation:
      'Indexed allocation stores all data block pointers in a dedicated index block, eliminating external fragmentation while allowing fast random access.',
  },
];

export const OS_GLOSSARY: { term: string; category: string; definition: string }[] = [
  {
    term: 'Process Control Block (PCB)',
    category: 'Processes',
    definition:
      'Kernel data structure storing a process’s PID, state, saved CPU registers, priority, memory page table pointer, and open file descriptors.',
  },
  {
    term: 'Context Switch',
    category: 'CPU Scheduling',
    definition:
      'Saving the CPU register state of the currently running process into its PCB and loading the saved context of the next scheduled process.',
  },
  {
    term: 'Convoy Effect',
    category: 'CPU Scheduling',
    definition:
      'Performance degradation in FCFS scheduling when short interactive jobs wait behind one long CPU-bound process.',
  },
  {
    term: 'Translation Lookaside Buffer (TLB)',
    category: 'Memory',
    definition:
      'Small, ultra-fast associative hardware cache inside the MMU storing recent virtual-to-physical page frame translations.',
  },
  {
    term: 'Page Fault',
    category: 'Memory',
    definition:
      'Synchronous hardware exception raised when a program accesses a virtual page not currently mapped in physical RAM.',
  },
  {
    term: 'Inode',
    category: 'Filesystem',
    definition:
      'Filesystem metadata structure storing file size, owner, rwx permissions, timestamps, and pointers to allocated disk blocks.',
  },
  {
    term: 'Direct Memory Access (DMA)',
    category: 'Devices & I/O',
    definition:
      'Hardware mechanism allowing peripheral devices to transfer data directly to/from RAM without tying up CPU cycles for every byte.',
  },
  {
    term: 'Banker’s Algorithm',
    category: 'IPC & Deadlocks',
    definition:
      'Deadlock avoidance algorithm that simulates resource grants ahead of time and only approves requests that leave the system in a safe state.',
  },
  {
    term: 'Ring 0 / Ring 3',
    category: 'Security',
    definition:
      'Hardware privilege levels separating unrestricted kernel execution (Ring 0) from isolated user-space applications (Ring 3).',
  },
  {
    term: 'System Call (Syscall)',
    category: 'Kernel',
    definition:
      'Controlled trap interface enabling user-mode programs to request privileged kernel services such as file I/O, process creation, or memory mapping.',
  },
];

export const KEYBOARD_SHORTCUTS: { keys: string; action: string }[] = [
  { keys: 'Ctrl + K / Cmd + K', action: 'Open Command Palette' },
  { keys: 'Space (when not typing)', action: 'Play / Pause Global Simulation Clock' },
  { keys: 'Shift + S', action: 'Step Simulation Clock by 1 Tick' },
  { keys: 'Ctrl + B', action: 'Toggle Left Navigation Sidebar' },
  { keys: 'Ctrl + I', action: 'Toggle Right Live Inspector' },
  { keys: 'Esc', action: 'Close Command Palette or Modal Dialog' },
];
