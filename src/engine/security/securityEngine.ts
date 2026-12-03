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
  }

  const ok = node.permissions.other[operation];
  return {
    allowed: ok,
    reason: ok
      ? `Allowed by other permission bit (${operation}) on ${node.name}.`
      : `EACCES: User "${user.username}" lacks other ${operation} permission on ${node.name}.`,
  };
}

export function checkPrivilegedOperation(
  security: SecurityState,
  operation: 'MODIFY_PAGE_TABLE' | 'DIRECT_DISK_IO' | 'LOAD_KERNEL_DRIVER' | 'SEND_SIGNAL_ANY' | 'USER_READ_FILE',
  tick: number
): { state: SecurityState; allowed: boolean; reason: string } {
  const user = getUserRecord(security, security.currentUser);
  const requiresRing0 =
    operation === 'MODIFY_PAGE_TABLE' ||
    operation === 'DIRECT_DISK_IO' ||
    operation === 'LOAD_KERNEL_DRIVER';

  let allowed = false;
  let reason = '';

  if (operation === 'USER_READ_FILE') {
    allowed = true;
    reason = 'Standard user-mode syscall routed safely through System Call Interface.';
  } else if (requiresRing0) {
    if (security.currentRing === 0) {
      allowed = true;
      reason = `Permitted: CPU is executing in Kernel Mode (Ring 0) for ${operation}.`;
    } else {
      allowed = false;
      reason = `GPF / EPERM: ${operation} requires Kernel Mode (Ring 0). Blocked in User Mode (Ring 3).`;
    }
  } else if (operation === 'SEND_SIGNAL_ANY') {
    if (user?.privilegeLevel === 'root' || security.currentRing === 0) {
      allowed = true;
      reason = 'Permitted: root privilege verified for cross-user signal delivery.';
    } else {
      allowed = false;
      reason = `EPERM: User "${security.currentUser}" cannot signal processes owned by another UID.`;
    }
  }

  const entry: SecurityAuditEntry = {
    id: `sec-${tick}-${security.auditLog.length + 1}`,
    tick,
    user: security.currentUser,
    ring: security.currentRing,
    action: operation,
    target: requiresRing0 ? 'kernel_hardware_boundary' : 'process_signal_gate',
    allowed,
    reason,
  };

  return {
    state: {
      ...security,
      auditLog: [entry, ...security.auditLog].slice(0, 50),
    },
    allowed,
    reason,
  };
}

export function appendSecurityAudit(
  security: SecurityState,
  tick: number,
  action: string,
  target: string,
  allowed: boolean,
  reason: string
): SecurityState {
  const entry: SecurityAuditEntry = {
    id: `sec-${tick}-${security.auditLog.length + 1}`,
    tick,
    user: security.currentUser,
    ring: security.currentRing,
    action,
    target,
    allowed,
    reason,
  };
  return {
    ...security,
    auditLog: [entry, ...security.auditLog].slice(0, 50),
  };
}
