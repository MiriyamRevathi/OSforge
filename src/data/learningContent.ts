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
