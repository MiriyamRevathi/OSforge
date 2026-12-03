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
