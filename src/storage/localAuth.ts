export type UserRole = 'Student' | 'Educator' | 'Systems Engineer' | 'Researcher';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: number;
  lastLoginAt: number;
}

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  salt: string;
  passwordHash: string;
  createdAt: number;
  lastLoginAt: number;
}

const ACCOUNTS_KEY = 'osforge_local_accounts_v1';
const SESSION_KEY = 'osforge_local_session_v1';

export const DEMO_CREDENTIALS = {
  email: 'demo@osforge.local',
  password: 'osforge2026',
  name: 'Alex Rivera',
  role: 'Systems Engineer' as UserRole,
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for restricted non-secure environments
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function createSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `salt-${Date.now().toString(36)}`;
}

function readAccounts(): StoredAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredAccount[]) : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: StoredAccount[]): void {
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Storage quota or restricted mode
  }
}

function toPublicUser(account: StoredAccount): AuthUser {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    createdAt: account.createdAt,
    lastLoginAt: account.lastLoginAt,
  };
}

function saveSession(user: AuthUser): void {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage error
  }
}

async function ensureDemoAccount(): Promise<StoredAccount[]> {
  const accounts = readAccounts();
  const hasDemo = accounts.some(
    (a) => a.email.toLowerCase() === DEMO_CREDENTIALS.email.toLowerCase()
  );
  if (hasDemo) return accounts;

  const salt = 'osforge-demo-salt-2026';
  const passwordHash = await hashPassword(DEMO_CREDENTIALS.password, salt);
  const now = Date.now();
  const demo: StoredAccount = {
    id: 'usr-demo-engineer',
    name: DEMO_CREDENTIALS.name,
    email: DEMO_CREDENTIALS.email,
    role: DEMO_CREDENTIALS.role,
    salt,
    passwordHash,
    createdAt: now,
    lastLoginAt: now,
  };
