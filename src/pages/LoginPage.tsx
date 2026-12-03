import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  AuthUser,
  DEMO_CREDENTIALS,
  UserRole,
  loginAsDemo,
  loginUser,
  registerUser,
} from '../storage/localAuth';

interface LoginPageProps {
  initialMode?: 'login' | 'signup';
  redirectMessage?: string | null;
  onAuthSuccess: (user: AuthUser) => void;
  onBackToLanding: () => void;
}

const LOGIN_BACKDROP = '/src/assets/images/login_studio_backdrop_1795674398771.jpg';
const ROLES: UserRole[] = ['Student', 'Educator', 'Systems Engineer', 'Researcher'];

export const LoginPage: React.FC<LoginPageProps> = ({
  initialMode = 'login',
  redirectMessage,
  onAuthSuccess,
  onBackToLanding,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('Systems Engineer');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleModeChange = (next: 'login' | 'signup') => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await loginUser(email, password);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onAuthSuccess(res.user);
      } else {
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          return;
        }
        const res = await registerUser({ name, email, password, role });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onAuthSuccess(res.user);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const demoUser = await loginAsDemo();
      onAuthSuccess(demoUser);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFBF5] dark:bg-[#171210] text-[#1F1612] dark:text-[#FFF7ED] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Studio Visual Column */}
      <aside className="hidden lg:flex lg:col-span-5 relative overflow-hidden border-r border-[#F2DFCE] dark:border-[#3D302A] bg-[#FFF3E6] dark:bg-[#221B18] flex-col justify-between">
        {!imgFailed ? (
          <img
            src={LOGIN_BACKDROP}
            alt="Minimalist architectural studio desk with brushed copper blocks, fluted terracotta, and frosted glass prisms"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-orange-600 via-rose-600 to-amber-500" />
        )}

        {/* Measured readability scrim */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#1F1612]/90 via-[#1F1612]/35 to-[#1F1612]/25"
          aria-hidden="true"
        />

        <div className="relative z-10 p-10">
          <button
            type="button"
            onClick={onBackToLanding}
            className="font-display text-xl font-bold tracking-tight text-white hover:opacity-90 transition-opacity focus-visible:outline-2 focus-visible:outline-white rounded"
          >
            OSForge
          </button>
        </div>

        <div className="relative z-10 p-10 space-y-4">
          <div className="text-xs font-medium text-orange-200">
            Operating System Engineering Laboratory
          </div>
          <h2
            className="font-display text-3xl font-bold text-white leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Your virtual kernels, schedulers, and snapshots—kept privately in your browser.
          </h2>
          <p className="text-sm text-orange-50/90 leading-relaxed max-w-md">
            OSForge runs deterministically offline with IndexedDB persistence. Sign in to access all
            17 interactive systems workspaces and resume saved experiments.
          </p>
          <div className="pt-4 border-t border-white/20 flex items-center gap-4 text-xs text-orange-100/90 tabular-nums">
            <span>17 Workspaces</span>
            <span aria-hidden="true">·</span>
            <span>8 CPU Schedulers</span>
            <span aria-hidden="true">·</span>
            <span>Zero Cloud Lock-in</span>
          </div>
        </div>
      </aside>

      {/* Right Authentication Workspace */}
      <main className="lg:col-span-7 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#5C473C] dark:text-[#E7D2C3] hover:text-[#1F1612] dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Landing Page</span>
          </button>
          <span className="lg:hidden font-display font-bold text-base text-[#1F1612] dark:text-[#FFF7ED]">
            OSForge
          </span>
        </div>

        <div className="w-full max-w-[440px] mx-auto my-10">
          {/* Contextual Auth Gate Banner when redirected from Landing Page */}
          {redirectMessage && (
            <div
              role="status"
              className="mb-6 px-4 py-3 rounded-xl bg-[#FFF3E6] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] flex items-start gap-3"
            >
              <Lock className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed text-[#5C473C] dark:text-[#E7D2C3]">
                <strong className="font-semibold text-[#1F1612] dark:text-[#FFF7ED] block mb-0.5">
                  Sign in required
                </strong>
                {redirectMessage}
              </div>
            </div>
          )}

          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#1F1612] dark:text-[#FFF7ED]">
              {mode === 'login' ? 'Sign in to OSForge' : 'Create your local account'}
            </h1>
            <p className="mt-2 text-sm text-[#5C473C] dark:text-[#E7D2C3]">
              {mode === 'login'
                ? 'Enter your local workstation credentials to open your operating-system lab.'
                : 'Register a local browser profile to store OS architectures, snapshots, and learning progress.'}
            </p>
          </div>

          {/* Functional Segmented Switch */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mt-6 grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#FFF3E6] dark:bg-[#2E241F] border border-[#F2DFCE] dark:border-[#3D302A]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => handleModeChange('login')}
              className={`py-2 px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#171210] text-orange-700 dark:text-orange-300 shadow-xs'
                  : 'text-[#5C473C] dark:text-[#E7D2C3] hover:text-[#1F1612]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => handleModeChange('signup')}
              className={`py-2 px-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white dark:bg-[#171210] text-orange-700 dark:text-orange-300 shadow-xs'
                  : 'text-[#5C473C] dark:text-[#E7D2C3] hover:text-[#1F1612]'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {mode === 'signup' && (
              <>
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED] mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Maya Patel"
                    autoComplete="name"
                    className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#221B18] border border-[#E6C7AD] dark:border-[#57453C] text-sm text-[#1F1612] dark:text-[#FFF7ED] placeholder:text-[#A08476] focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-role"
                    className="block text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED] mb-1.5"
                  >
                    Role
                  </label>
                  <select
                    id="auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#221B18] border border-[#E6C7AD] dark:border-[#57453C] text-sm text-[#1F1612] dark:text-[#FFF7ED] focus:outline-none focus:ring-2 focus:ring-orange-500"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED] mb-1.5"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="engineer@osforge.local"
                autoComplete="email"
                className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#221B18] border border-[#E6C7AD] dark:border-[#57453C] text-sm text-[#1F1612] dark:text-[#FFF7ED] placeholder:text-[#A08476] focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-white dark:bg-[#221B18] border border-[#E6C7AD] dark:border-[#57453C] text-sm text-[#1F1612] dark:text-[#FFF7ED] placeholder:text-[#A08476] focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#856B5E] hover:text-[#1F1612] dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED] mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  className="w-full h-11 px-3.5 rounded-xl bg-white dark:bg-[#221B18] border border-[#E6C7AD] dark:border-[#57453C] text-sm text-[#1F1612] dark:text-[#FFF7ED] placeholder:text-[#A08476] focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              <span>
                {submitting
                  ? 'Authenticating...'
                  : mode === 'login'
                    ? 'Sign In & Open Workstation'
                    : 'Create Account & Enter Lab'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Divider + Quick Demo Engineer Sign-In */}
          <div className="mt-6 pt-6 border-t border-[#F2DFCE] dark:border-[#3D302A]">
            <div className="flex items-center justify-between text-xs text-[#5C473C] dark:text-[#E7D2C3] mb-3">
              <span className="font-semibold text-[#1F1612] dark:text-[#FFF7ED] inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-orange-600" />
                Instant Demo Access
              </span>
              <span className="font-mono text-[11px] text-[#856B5E] dark:text-[#B89D8B]">
                {DEMO_CREDENTIALS.email}
              </span>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleDemoSignIn}
              className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl bg-white dark:bg-[#221B18] border border-[#E6C7AD] dark:border-[#57453C] hover:border-orange-500 text-sm font-semibold text-[#1F1612] dark:text-[#FFF7ED] transition-colors whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4 text-orange-600" />
              <span>Continue as Demo Engineer ({DEMO_CREDENTIALS.name})</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs text-[#856B5E] dark:text-[#B89D8B]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Local-only credentials hashed with SHA-256 in your browser. No external servers.</span>
        </div>
      </main>
    </div>
  );
};
