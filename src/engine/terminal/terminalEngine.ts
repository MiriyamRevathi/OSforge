import { OSProject, SimulationState } from '../types';
import {
  formatPermissions,
  getVfsDiskStats,
  normalizePath,
  parseOctalPermissions,
  resolvePath,
  vfsCopyFile,
  vfsCreateNode,
  vfsDeleteNode,
  vfsMoveOrRename,
  vfsUpdatePermissions,
  vfsWriteFile,
} from '../filesystem/vfsEngine';
import { calculateMemoryStats, deallocateProcessMemory } from '../memory/memoryEngine';
import { transitionProcessState } from '../process/processEngine';
import { checkVfsPermission } from '../security/securityEngine';

export interface TerminalCommandResult {
  output: string;
  isError: boolean;
  clear?: boolean;
  state: SimulationState;
}

export const TERMINAL_COMMANDS = [
  'help',
  'ls',
  'cd',
  'pwd',
  'mkdir',
  'touch',
  'cat',
  'write',
  'rm',
  'cp',
  'mv',
  'ps',
  'kill',
  'free',
  'memmap',
  'mount',
  'status',
  'chmod',
  'whoami',
  'uname',
  'echo',
  'clear',
];

function tokenizeCommand(raw: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inQuotes: '"' | "'" | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === inQuotes) {
        inQuotes = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      inQuotes = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

export function getTerminalSuggestions(input: string, sim: SimulationState): string[] {
  const trimmed = input.trimStart();
  if (!trimmed.includes(' ')) {
    return TERMINAL_COMMANDS.filter((c) => c.startsWith(trimmed)).slice(0, 6);
  }
  const parts = trimmed.split(/\s+/);
  const last = parts[parts.length - 1] ?? '';
  const dirPath = last.includes('/')
    ? normalizePath(sim.currentWorkingDir, last.slice(0, last.lastIndexOf('/') + 1))
    : sim.currentWorkingDir;
  const prefix = last.includes('/') ? last.slice(last.lastIndexOf('/') + 1) : last;
  const dir = resolvePath(sim.vfs, dirPath);
  if (!dir || dir.type !== 'directory') return [];

  return dir.children
    .map((id) => sim.vfs.nodes[id])
    .filter((n): n is NonNullable<typeof n> => Boolean(n && n.name.startsWith(prefix)))
    .map((n) => (last.includes('/') ? `${last.slice(0, last.lastIndexOf('/') + 1)}${n.name}` : n.name))
    .slice(0, 6);
}

export function executeTerminalCommand(
  rawInput: string,
  sim: SimulationState,
  project: OSProject
): TerminalCommandResult {
  const tokens = tokenizeCommand(rawInput.trim());
  if (tokens.length === 0) {
    return { output: '', isError: false, state: sim };
  }

  const [cmd, ...args] = tokens;
  const cwd = sim.currentWorkingDir;
  const user = sim.security.currentUser;

  if (cmd === 'clear') {
    return { output: '', isError: false, clear: true, state: sim };
  }

  if (cmd === 'help') {
    return {
      isError: false,
      state: sim,
      output: [
        'OSForge Virtual Shell (Safe Local Simulator — no host OS access)',
        '',
        'Filesystem:  ls [path], cd <dir>, pwd, mkdir <dir>, touch <file>, cat <file>,',
        '             write <file> <text>, rm <path>, cp <src> <dst>, mv <src> <dst>, chmod <octal> <path>',
        'Processes:   ps, kill <pid>',
        'Memory:      free, memmap',
        'System:      mount, status, whoami, uname, echo <text>, clear, help',
      ].join('\n'),
    };
  }

  if (cmd === 'pwd') {
    return { output: cwd, isError: false, state: sim };
  }

  if (cmd === 'whoami') {
    const u = sim.security.users.find((usr) => usr.username === user);
    return {
      output: `${user} (uid=${u?.uid ?? 1000}, groups=${u?.groups.join(',') ?? 'users'}, ring=${sim.security.currentRing})`,
      isError: false,
      state: sim,
    };
  }

  if (cmd === 'uname') {
    const cfg = project.config;
    return {
      output: `${project.name} OSForge-Sim ${cfg.kernelArchitecture} ${cfg.cpuArchitecture}-${cfg.wordSize}bit (${cfg.cpuCores} cores, ${cfg.endianness}-endian)`,
      isError: false,
      state: sim,
    };
  }

  if (cmd === 'echo') {
    return { output: args.join(' '), isError: false, state: sim };
  }

  if (cmd === 'ls') {
    const targetPath = args[0] ? normalizePath(cwd, args[0]) : cwd;
    const node = resolvePath(sim.vfs, targetPath);
    if (!node) {
      return { output: `ls: cannot access '${targetPath}': No such file or directory`, isError: true, state: sim };
    }
    if (node.type === 'file') {
      return {
        output: `${formatPermissions(node.permissions, false)}  ${node.owner.padEnd(8)} ${String(node.sizeBytes).padStart(6)}B  ${node.name}`,
        isError: false,
        state: sim,
      };
    }
    const entries = node.children
      .map((id) => sim.vfs.nodes[id])
      .filter((n): n is NonNullable<typeof n> => Boolean(n))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'directory' ? -1 : 1));
    if (entries.length === 0) {
      return { output: '(empty directory)', isError: false, state: sim };
    }
    const lines = entries.map(
      (e) =>
        `${formatPermissions(e.permissions, e.type === 'directory')}  ${e.owner.padEnd(9)} ${String(e.sizeBytes).padStart(6)}B  ${e.name}${e.type === 'directory' ? '/' : ''}`
    );
    return { output: lines.join('\n'), isError: false, state: sim };
  }

  if (cmd === 'cd') {
    const targetPath = args[0] ? normalizePath(cwd, args[0]) : '/home/engineer';
    const node = resolvePath(sim.vfs, targetPath);
    if (!node) {
      return { output: `cd: ${targetPath}: No such directory`, isError: true, state: sim };
    }
    if (node.type !== 'directory') {
      return { output: `cd: ${targetPath}: Not a directory`, isError: true, state: sim };
    }
    return {
      output: '',
      isError: false,
      state: { ...sim, currentWorkingDir: targetPath },
    };
  }

  if (cmd === 'mkdir') {
    if (!args[0]) return { output: 'usage: mkdir <directory>', isError: true, state: sim };
    const path = normalizePath(cwd, args[0]);
    const res = vfsCreateNode(sim.vfs, path, 'directory', user);
    if (res.error) return { output: `mkdir: ${res.error}`, isError: true, state: sim };
    return { output: `Created directory ${path}`, isError: false, state: { ...sim, vfs: res.state } };
  }

  if (cmd === 'touch') {
    if (!args[0]) return { output: 'usage: touch <file>', isError: true, state: sim };
    const path = normalizePath(cwd, args[0]);
    const existing = resolvePath(sim.vfs, path);
    if (existing) return { output: `Updated timestamp for ${path}`, isError: false, state: sim };
    const res = vfsCreateNode(sim.vfs, path, 'file', user, '');
    if (res.error) return { output: `touch: ${res.error}`, isError: true, state: sim };
    return { output: `Created file ${path}`, isError: false, state: { ...sim, vfs: res.state } };
  }

  if (cmd === 'cat') {
    if (!args[0]) return { output: 'usage: cat <file>', isError: true, state: sim };
    const path = normalizePath(cwd, args[0]);
    const node = resolvePath(sim.vfs, path);
    if (!node) return { output: `cat: ${path}: No such file`, isError: true, state: sim };
    if (node.type !== 'file') return { output: `cat: ${path}: Is a directory`, isError: true, state: sim };
    const perm = checkVfsPermission(sim.security, node, 'read');
    if (!perm.allowed) return { output: `cat: ${perm.reason}`, isError: true, state: sim };
    return { output: node.content || '(empty file)', isError: false, state: sim };
  }

  if (cmd === 'write') {
    if (args.length < 2) return { output: 'usage: write <file> <content...>', isError: true, state: sim };
    const path = normalizePath(cwd, args[0]);
    const content = args.slice(1).join(' ');
    const existing = resolvePath(sim.vfs, path);
    if (existing) {
      const perm = checkVfsPermission(sim.security, existing, 'write');
      if (!perm.allowed) return { output: `write: ${perm.reason}`, isError: true, state: sim };
    }
    const res = vfsWriteFile(sim.vfs, path, content, false);
    if (res.error) return { output: `write: ${res.error}`, isError: true, state: sim };
    return {
      output: `Wrote ${content.length} bytes to ${path} (${res.node?.blocks.length ?? 0} disk block(s))`,
      isError: false,
      state: { ...sim, vfs: res.state, totalIoOperations: sim.totalIoOperations + 1 },
    };
  }

  if (cmd === 'rm') {
    if (!args[0]) return { output: 'usage: rm <path>', isError: true, state: sim };
    const path = normalizePath(cwd, args[0]);
    const existing = resolvePath(sim.vfs, path);
    if (!existing) return { output: `rm: ${path}: No such file or directory`, isError: true, state: sim };
    const perm = checkVfsPermission(sim.security, existing, 'write');
    if (!perm.allowed) return { output: `rm: ${perm.reason}`, isError: true, state: sim };
    const res = vfsDeleteNode(sim.vfs, path);
    if (res.error) return { output: `rm: ${res.error}`, isError: true, state: sim };
    return { output: `Removed ${path}`, isError: false, state: { ...sim, vfs: res.state } };
  }

  if (cmd === 'cp') {
    if (args.length < 2) return { output: 'usage: cp <source> <destination>', isError: true, state: sim };
    const src = normalizePath(cwd, args[0]);
    const dst = normalizePath(cwd, args[1]);
    const res = vfsCopyFile(sim.vfs, src, dst);
    if (res.error) return { output: `cp: ${res.error}`, isError: true, state: sim };
    return { output: `Copied ${src} -> ${dst}`, isError: false, state: { ...sim, vfs: res.state } };
  }

  if (cmd === 'mv') {
    if (args.length < 2) return { output: 'usage: mv <source> <destination>', isError: true, state: sim };
    const src = normalizePath(cwd, args[0]);
    const dst = normalizePath(cwd, args[1]);
    const res = vfsMoveOrRename(sim.vfs, src, dst);
    if (res.error) return { output: `mv: ${res.error}`, isError: true, state: sim };
    return { output: `Moved ${src} -> ${dst}`, isError: false, state: { ...sim, vfs: res.state } };
  }

  if (cmd === 'chmod') {
    if (args.length < 2) return { output: 'usage: chmod <octal> <path>', isError: true, state: sim };
    const perms = parseOctalPermissions(args[0]);
    if (!perms) return { output: `chmod: invalid mode '${args[0]}' (expected 3 octal digits e.g. 644)`, isError: true, state: sim };
    const path = normalizePath(cwd, args[1]);
    const node = resolvePath(sim.vfs, path);
    if (!node) return { output: `chmod: ${path}: No such file or directory`, isError: true, state: sim };
    if (node.owner !== user && user !== 'root') {
      return { output: `chmod: Operation not permitted (owner is ${node.owner})`, isError: true, state: sim };
    }
    return {
      output: `Changed mode of ${path} to ${args[0]}`,
      isError: false,
      state: { ...sim, vfs: vfsUpdatePermissions(sim.vfs, node.inode, perms) },
    };
  }

  if (cmd === 'ps') {
    const header = 'PID   PPID  USER       STATE        PRI  REM  MEM(KB)  NAME';
    const rows = sim.processes.map(
      (p) =>
        `${String(p.pid).padEnd(5)} ${String(p.ppid).padEnd(5)} ${p.owner.padEnd(10)} ${p.state.padEnd(12)} ${String(p.priority).padEnd(4)} ${String(p.remainingBurst).padEnd(4)} ${String(p.memoryKB).padEnd(8)} ${p.name}`
    );
    return { output: [header, ...rows].join('\n'), isError: false, state: sim };
  }

  if (cmd === 'kill') {
    if (!args[0]) return { output: 'usage: kill <pid>', isError: true, state: sim };
    const pid = Number(args[0]);
    if (!Number.isInteger(pid)) return { output: `kill: invalid PID '${args[0]}'`, isError: true, state: sim };
    const proc = sim.processes.find((p) => p.pid === pid);
    if (!proc) return { output: `kill: (${pid}) - No such process`, isError: true, state: sim };
    if (proc.owner !== user && user !== 'root') {
      return { output: `kill: (${pid}) - Operation not permitted (owned by ${proc.owner})`, isError: true, state: sim };
    }
    const trans = transitionProcessState(proc, 'Terminated', sim.tick, 'Terminated from OS Terminal');
    if (trans.error) return { output: `kill: ${trans.error}`, isError: true, state: sim };
    return {
      output: `Terminated process PID ${pid} (${proc.name}) and reclaimed its frames.`,
      isError: false,
      state: {
        ...sim,
        processes: sim.processes.map((p) => (p.pid === pid ? trans.process : p)),
        processHistory: trans.event ? [trans.event, ...sim.processHistory].slice(0, 100) : sim.processHistory,
        memory: deallocateProcessMemory(sim.memory, pid),
      },
    };
  }

  if (cmd === 'free') {
    const stats = calculateMemoryStats(sim.memory);
    const totalKB = (sim.memory.totalFrames * sim.memory.pageSizeBytes) / 1024;
    const usedKB = (stats.occupiedFrames * sim.memory.pageSizeBytes) / 1024;
    const freeKB = (stats.freeFrames * sim.memory.pageSizeBytes) / 1024;
    return {
      output: [
        '              total        used        free    page_faults   tlb_hit%',
        `Frames:       ${String(sim.memory.totalFrames).padStart(5)}       ${String(stats.occupiedFrames).padStart(5)}       ${String(stats.freeFrames).padStart(5)}    ${String(sim.memory.pageFaults).padStart(11)}   ${String(stats.tlbHitRate).padStart(7)}%`,
        `Memory(KB):   ${String(totalKB).padStart(5)}       ${String(usedKB).padStart(5)}       ${String(freeKB).padStart(5)}    policy=${sim.memory.replacementAlgorithm.toUpperCase()}`,
      ].join('\n'),
      isError: false,
      state: sim,
    };
  }

  if (cmd === 'memmap') {
    const entries = Object.values(sim.memory.processMaps);
    if (entries.length === 0) {
      return { output: 'No process address spaces currently mapped.', isError: false, state: sim };
    }
    const lines = entries.map((m) => {
      const frames = m.pageTable
        .filter((p) => p.present && p.frameIndex !== null)
        .map((p) => `VPN${p.vpn}->F${p.frameIndex}`)
        .join(', ');
      return `PID ${String(m.pid).padEnd(3)} (${m.processName.padEnd(14)}) ${String(m.allocatedKB).padStart(4)}KB  [${frames || 'unmapped'}]`;
    });
    return { output: lines.join('\n'), isError: false, state: sim };
  }

  if (cmd === 'mount') {
    const stats = getVfsDiskStats(sim.vfs);
    return {
      output: [
        `${sim.vfs.mountPoint} type ${project.config.filesystemType} (allocation=${sim.vfs.allocationMethod}, blocks=${stats.usedBlocks}/${stats.totalBlocks}, blockSize=${sim.vfs.blockSizeBytes}B)`,
        'procfs on /proc type proc (virtual, read-only)',
      ].join('\n'),
      isError: false,
      state: sim,
    };
  }

  if (cmd === 'status') {
    const mem = calculateMemoryStats(sim.memory);
    const disk = getVfsDiskStats(sim.vfs);
    const running = sim.processes.filter((p) => p.state === 'Running').length;
    const ready = sim.processes.filter((p) => p.state === 'Ready').length;
    return {
      output: [
        `OS Project:      ${project.name} (${project.config.kernelArchitecture} / ${project.config.cpuArchitecture} ${project.config.wordSize}-bit)`,
        `Sim Clock Tick:  ${sim.tick}  |  Scheduler: ${project.config.defaultScheduler.toUpperCase()} (q=${project.config.timeQuantum})`,
        `Processes:       ${sim.processes.length} total (${running} Running, ${ready} Ready)  |  Context Switches: ${sim.totalContextSwitches}`,
        `Memory:          ${mem.occupiedFrames}/${sim.memory.totalFrames} frames (${mem.usedPercent}%)  |  Page Faults: ${sim.memory.pageFaults}`,
        `Virtual Disk:    ${disk.usedBlocks}/${disk.totalBlocks} blocks (${disk.usedPercent}%)  |  Method: ${sim.vfs.allocationMethod}`,
        `Active Context:  user=${sim.security.currentUser}, ring=${sim.security.currentRing}, cwd=${cwd}`,
      ].join('\n'),
      isError: false,
      state: sim,
    };
  }

  return {
    output: `${cmd}: command not found. Type "help" for supported virtual OS commands.`,
    isError: true,
    state: sim,
  };
}
