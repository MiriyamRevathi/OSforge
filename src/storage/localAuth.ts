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
  const updated = [demo, ...accounts];
  writeAccounts(updated);
  return updated;
}

export function getCurrentSession(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    return {
      id: parsed.id,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'Engineer',
      email: parsed.email,
      role: (parsed.role as UserRole) || 'Systems Engineer',
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
      lastLoginAt: typeof parsed.lastLoginAt === 'number' ? parsed.lastLoginAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function loginUser(
  emailInput: string,
  password: string
): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
  const email = emailInput.trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (!password || password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }

  const accounts = await ensureDemoAccount();
  const found = accounts.find((a) => a.email.toLowerCase() === email);
  if (!found) {
    return {
      ok: false,
      error: 'No local account found for this email. Create an account or use the demo profile.',
    };
  }

  const candidateHash = await hashPassword(password, found.salt);
  if (candidateHash !== found.passwordHash) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }

  found.lastLoginAt = Date.now();
  writeAccounts(accounts);
  const publicUser = toPublicUser(found);
  saveSession(publicUser);
  return { ok: true, user: publicUser };
}

export async function registerUser(params: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
  const name = params.name.trim();
  const email = params.email.trim().toLowerCase();

  if (name.length < 2) {
    return { ok: false, error: 'Please enter your name (at least 2 characters).' };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (params.password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }

  const accounts = await ensureDemoAccount();
  if (accounts.some((a) => a.email.toLowerCase() === email)) {
    return { ok: false, error: 'An account with this email already exists. Sign in instead.' };
  }

  const salt = createSalt();
  const passwordHash = await hashPassword(params.password, salt);
  const now = Date.now();
  const newAccount: StoredAccount = {
    id: `usr-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    email,
    role: params.role,
    salt,
    passwordHash,
    createdAt: now,
    lastLoginAt: now,
  };

  writeAccounts([newAccount, ...accounts]);
  const publicUser = toPublicUser(newAccount);
  saveSession(publicUser);
  return { ok: true, user: publicUser };
}

export async function loginAsDemo(): Promise<AuthUser> {
  const accounts = await ensureDemoAccount();
  const demo = accounts.find(
    (a) => a.email.toLowerCase() === DEMO_CREDENTIALS.email.toLowerCase()
  )!;
  demo.lastLoginAt = Date.now();
  writeAccounts(accounts);
  const publicUser = toPublicUser(demo);
  saveSession(publicUser);
  return publicUser;
}

export function logoutUser(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage error
  }
}
