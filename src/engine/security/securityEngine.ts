import { SecurityAuditEntry, SecurityState, SimulatedUser, VfsNode } from '../types';

export const DEFAULT_USERS: SimulatedUser[] = [
  {
    uid: 0,
    username: 'root',
    groups: ['root', 'wheel', 'users'],
    privilegeLevel: 'root',
    homeDir: '/',
  },
  {
    uid: 1000,
    username: 'engineer',
    groups: ['users', 'dev'],
    privilegeLevel: 'standard',
    homeDir: '/home/engineer',
  },
  {
    uid: 1001,
    username: 'student',
    groups: ['users'],
    privilegeLevel: 'standard',
    homeDir: '/home',
  },
  {
    uid: 1002,
    username: 'guest',
    groups: ['guests'],
    privilegeLevel: 'restricted',
    homeDir: '/home',
  },
];

export function createInitialSecurityState(): SecurityState {
  return {
    currentUser: 'engineer',
    currentRing: 3,
    users: DEFAULT_USERS,
    auditLog: [
      {
        id: 'sec-init-1',
        tick: 0,
        user: 'root',
        ring: 0,
        action: 'KERNEL_BOOT',
        target: 'ring0_isolation',
        allowed: true,
        reason: 'Virtual kernel initialized Ring 0 / Ring 3 memory protection boundaries.',
      },
    ],
  };
}

export function getUserRecord(state: SecurityState, username: string): SimulatedUser | undefined {
  return state.users.find((u) => u.username === username);
}

export function checkVfsPermission(
  security: SecurityState,
  node: VfsNode,
  operation: 'read' | 'write' | 'execute',
  username?: string
): { allowed: boolean; reason: string } {
  const activeName = username ?? security.currentUser;
  const user = getUserRecord(security, activeName);
  if (!user) {
    return { allowed: false, reason: `Unknown user "${activeName}".` };
  }
  if (user.uid === 0 || user.privilegeLevel === 'root') {
    return { allowed: true, reason: `User "root" (UID 0) has superuser access to ${node.name}.` };
  }

  if (node.owner === user.username) {
    const ok = node.permissions.owner[operation];
    return {
      allowed: ok,
      reason: ok
        ? `Allowed by owner permission bit (${operation}) on ${node.name}.`
        : `EACCES: Owner "${user.username}" lacks ${operation} permission on ${node.name}.`,
    };
  }

  if (user.groups.includes(node.group)) {
    const ok = node.permissions.group[operation];
    return {
      allowed: ok,
      reason: ok
        ? `Allowed by group "${node.group}" permission bit (${operation}) on ${node.name}.`
        : `EACCES: Group "${node.group}" lacks ${operation} permission on ${node.name}.`,
    };
