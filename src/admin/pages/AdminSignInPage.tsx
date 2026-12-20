import React, { useState, useEffect, useRef } from 'react';
import { useAuth, ADMIN_EMAILS } from '../../contexts/AuthContext';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldCheck,
  ArrowLeft,
  ArrowUpRight,
  X,
  KeyRound,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DiamondDotsSpinner, ADMIN_EASE } from '../components/AdminMotion';
import { fetchJsonSafely } from '../../utils/safeFetch';
import { getLiveSiteUrl, isDedicatedAdminContext } from '../../utils/appConfig';
import { dismissAdminBootSplash } from '../../utils/adminBootSplash';

interface AdminSignInPageProps {
  onSuccess?: () => void;
}

const LAST_ADMIN_EMAIL_KEY = 'tiqsey_last_admin_email';

const WORKSPACE_CAPABILITIES = [
  {
    index: '01.',
    title: 'Bookings & Fulfillment',
    description: 'Review live orders, PNR references, passenger manifests, and instant cancellations.',
  },
  {
    index: '02.',
    title: 'Catalog & Pricing',
    description: 'Publish attractions, manage daily time slots, and sync inventory across tiqsey.com.',
  },
  {
    index: '03.',
    title: 'Storefront & Media',
    description: 'Update hero banners, editorial blog posts, favicons, and Supabase cloud assets.',
  },
];

function TiqseyWordmark({ inverted = false }: { inverted?: boolean }) {
  return (
    <span
      className={`inline-flex items-baseline text-[30px] leading-none font-black tracking-tight font-sans select-none ${
        inverted ? 'text-white' : 'text-[#0b1324]'
      }`}
    >
      T
      <span className="relative inline-block">
        ı
        <span
          aria-hidden="true"
          className="absolute top-[2px] left-1/2 -translate-x-1/2 w-[6px] h-[6px] bg-[#e3000f] rounded-full"
        />
      </span>
      qsey
    </span>
  );
}

export default function AdminSignInPage({ onSuccess }: AdminSignInPageProps) {
  const { login, claimAdminSetup, completeAgentInvite, user, logout } = useAuth();
  const [inviteToken, setInviteToken] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('invite') || params.get('reset') || '').trim();
  });
  const [inviteMeta, setInviteMeta] = useState<{
    fullName: string;
    email: string;
    roleName: string;
    jobTitle?: string;
    purpose?: string;
  } | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [email, setEmail] = useState(() => {
    try {
      return window.localStorage.getItem(LAST_ADMIN_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [setupSource, setSetupSource] = useState<'env' | 'claimed' | 'unclaimed'>('unclaimed');
  const [error, setError] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);

  const passwordInputRef = useRef<HTMLInputElement>(null);
  const isRegularUserLoggedIn = Boolean(
    user &&
      user.role !== 'admin' &&
      !user.isSuperAdmin &&
      !user.agentId &&
      !ADMIN_EMAILS.includes(user.email.toLowerCase())
  );
  const liveSiteUrl = getLiveSiteUrl();
  const dedicatedAdmin = isDedicatedAdminContext();

  // Fade out pre-React boot splash smoothly once the sign-in screen has painted
  useEffect(() => {
    dismissAdminBootSplash();
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (inviteToken) {
        const inviteRes = await fetchJsonSafely<{
          valid?: boolean;
          error?: string;
          agent?: {
            fullName: string;
            email: string;
            roleName: string;
            jobTitle?: string;
            purpose?: string;
          };
        }>(`/api/auth/agent-invite/${encodeURIComponent(inviteToken)}`, {
          method: 'GET',
          credentials: 'include',
        });
        if (!active) return;
        if (inviteRes.ok && inviteRes.data?.valid && inviteRes.data.agent) {
          setInviteMeta(inviteRes.data.agent);
          setEmail(inviteRes.data.agent.email);
          setInviteError(null);
        } else {
          setInviteMeta(null);
          setInviteError(
            inviteRes.data?.error || 'This invitation or password reset link is invalid or has expired.'
          );
        }
        setCheckingStatus(false);
        return;
      }

      const res = await fetchJsonSafely<{ configured?: boolean; source?: 'env' | 'claimed' | 'unclaimed' }>(
        '/api/auth/admin-setup-status',
        { method: 'GET', credentials: 'include' }
      );
      if (!active) return;
      if (res.ok && res.data) {
        setNeedsSetup(res.data.configured === false);
        setSetupSource(res.data.source || 'unclaimed');
      } else {
        setNeedsSetup(false);
      }
      setCheckingStatus(false);
    })();
    return () => {
      active = false;
    };
  }, [inviteToken]);

  // Close recovery modal with Escape key
  useEffect(() => {
    if (!showForgotModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowForgotModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showForgotModal]);

  const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const resolveAdminEmail = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (!trimmed.includes('@')) {
      const lower = trimmed.toLowerCase();
      if (lower === 'admin' || lower === 'administrator') return 'admin@tiqsey.com';
      if (lower === 'bigbakket') return 'bigbakket@gmail.com';
      return `${lower}@tiqsey.com`;
    }
    return trimmed;
  };

  const clearInviteMode = () => {
    setInviteToken('');
    setInviteMeta(null);
    setInviteError(null);
    setError(null);
    setPassword('');
    setConfirmPassword('');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('invite');
      url.searchParams.delete('reset');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (inviteToken && inviteMeta) {
      if (password.length < 8) {
        setError('Please choose a password with at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please re-enter to confirm.');
        return;
      }

      setIsLoading(true);
      try {
        try {
          window.localStorage.setItem(LAST_ADMIN_EMAIL_KEY, inviteMeta.email);
        } catch {
          // Ignore storage restrictions
        }
        await completeAgentInvite(inviteToken, password);
        if (onSuccess) onSuccess();
      } catch (err: any) {
        setError(err?.message || 'Unable to activate your employee account.');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const emailToUse = resolveAdminEmail(email);
    if (!emailToUse) {
      setError('Please enter your team email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    try {
      window.localStorage.setItem(LAST_ADMIN_EMAIL_KEY, emailToUse);
    } catch {
      // Ignore storage restrictions
    }

    if (needsSetup) {
      if (!ADMIN_EMAILS.includes(emailToUse.toLowerCase())) {
        setError('Please enter an authorized Super Admin email address.');
        return;
      }
      if (password.length < 8) {
        setError('Please choose a password with at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please re-enter to confirm.');
        return;
      }

      setIsLoading(true);
      try {
        await claimAdminSetup(emailToUse, password);
        if (onSuccess) onSuccess();
      } catch (err: any) {
        setError(err?.message || 'Unable to complete first-time administrator setup.');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    setIsLoading(true);
    try {
      const loggedUser = await login(emailToUse, password);
      const normalizedEmail = loggedUser.email.toLowerCase();
      const hasAdminRights =
        ADMIN_EMAILS.includes(normalizedEmail) ||
        Boolean(loggedUser.isSuperAdmin) ||
        Boolean(loggedUser.agentId) ||
        loggedUser.role === 'admin';

      if (!hasAdminRights) {
        setError('Access denied: this account does not have admin or team agent privileges.');
        setIsLoading(false);
        return;
      }

      if (onSuccess) {
        onSuccess();
      }
    } catch (err: any) {
      if (err?.needsSetup) {
        setNeedsSetup(true);
        setSetupSource('unclaimed');
      }
      setError(err?.message || 'Invalid credentials. Please check your email and password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-white text-slate-900 font-sans grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand & Editorial Operations Panel (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-5 relative bg-[#0b1324] text-white flex-col justify-between p-10 xl:p-14 overflow-hidden">
        {/* Subtle architectural grid pattern & warm crimson corner wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -right-32 w-[420px] h-[420px] rounded-full bg-[#e3000f]/15 blur-3xl"
        />

        {/* Top brand lockup */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <TiqseyWordmark inverted />
            <span aria-hidden="true" className="text-slate-600">
              /
            </span>
            <span className="text-sm font-medium text-slate-300 tracking-wide">
              Admin
            </span>
          </div>
          {dedicatedAdmin && (
            <span className="text-xs font-mono text-slate-400 tracking-tight">
              admin.tiqsey.com
            </span>
          )}
        </div>

        {/* Center editorial statement & workspace summary */}
        <div className="relative z-10 my-auto py-12 max-w-[440px]">
          <h1
            className="text-[32px] xl:text-[36px] leading-[1.15] font-bold tracking-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            Direct control over Tiqsey operations and live bookings.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300 font-normal">
            Sign in to manage attraction inventory, customer orders, editorial content, and cloud media for{' '}
            <span className="text-white font-medium">tiqsey.com</span>.
          </p>

          <div className="mt-10 divide-y divide-white/10 border-t border-b border-white/10">
            {WORKSPACE_CAPABILITIES.map((item) => (
              <div key={item.index} className="py-4 flex items-start gap-4">
                <span className="font-mono text-xs text-slate-400 tabular-nums pt-0.5 shrink-0">
                  {item.index}
                </span>
                <div>
                  <p className="text-sm font-semibold text-white tracking-wide">
                    {item.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom quiet footer */}
        <div className="relative z-10 flex items-center justify-between gap-4 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} Tiqsey · Protected Portal</span>
          <a
            href={liveSiteUrl}
            className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open live storefront</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </aside>

      {/* Right Authentication Surface */}
      <main className="lg:col-span-7 xl:col-span-7 flex flex-col min-h-[100dvh] bg-white">
        {/* Top Utility Row */}
        <header className="w-full px-6 sm:px-10 py-5 flex items-center justify-between gap-4 border-b border-slate-100 lg:border-b-0">
          <div className="flex items-center gap-2.5 lg:invisible">
            <TiqseyWordmark />
            <span aria-hidden="true" className="text-slate-300">
              /
            </span>
            <span className="text-sm font-medium text-slate-500">Admin</span>
          </div>
          <a
            href={liveSiteUrl}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 py-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Tiqsey</span>
          </a>
        </header>

        {/* Centered Form Column */}
        <div className="flex-1 flex items-center justify-center px-6 sm:px-10 py-10 sm:py-12">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: ADMIN_EASE }}
            className="w-full max-w-[400px]"
          >
            {/* Form Heading */}
            <div className="mb-8">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2.5">
                <span>{inviteMeta ? 'Team Member Invitation' : 'Administrator & Team Access'}</span>
                {dedicatedAdmin && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-600">admin.tiqsey.com</span>
                  </>
                )}
              </div>
              <h2
                className="text-2xl sm:text-[28px] leading-tight font-bold tracking-tight text-slate-950"
                style={{ textWrap: 'balance' }}
              >
                {inviteMeta
                  ? inviteMeta.purpose === 'reset'
                    ? 'Set your new password'
                    : 'Activate your agent account'
                  : needsSetup
                  ? 'Set up administrator access'
                  : 'Sign in to your workspace'}
              </h2>
              <p className="mt-2 text-sm text-slate-500 leading-relaxed">
                {inviteMeta
                  ? `Welcome, ${inviteMeta.fullName}. Choose a personal password to sign in as ${inviteMeta.roleName}.`
                  : needsSetup
                  ? 'Create your administrator password once to lock and activate the portal.'
                  : 'Enter your assigned team email and password to continue.'}
              </p>
            </div>

            {checkingStatus ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 border border-slate-200 rounded-xl bg-slate-50/50">
                <DiamondDotsSpinner size="md" tone="slate" label="Checking admin access" />
                <p className="text-xs font-medium text-slate-500">
                  Verifying portal security status...
                </p>
              </div>
            ) : inviteError ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                  <div className="leading-relaxed">
                    <p className="font-semibold text-rose-900">Invitation Link Unavailable</p>
                    <p className="mt-1">{inviteError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearInviteMode}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-slate-950 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Return to standard sign in
                </button>
              </div>
            ) : (
              <>
                {/* Employee Invitation Info */}
                {inviteMeta && (
                  <div className="mb-6 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-3">
                    <ShieldCheck className="w-4.5 h-4.5 shrink-0 text-slate-900 mt-0.5" />
                    <div className="leading-relaxed min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {inviteMeta.fullName} · {inviteMeta.roleName}
                      </p>
                      <p className="text-slate-600 mt-0.5 truncate">{inviteMeta.email}</p>
                    </div>
                  </div>
                )}

                {/* First-Time Setup Guidance */}
                {needsSetup && !inviteMeta && (
                  <div className="mb-6 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-3">
                    <ShieldCheck className="w-4.5 h-4.5 shrink-0 text-slate-900 mt-0.5" />
                    <div className="leading-relaxed">
                      <p className="font-semibold text-slate-900">First-time password setup</p>
                      <p className="text-slate-600 mt-0.5">
                        No server password is configured yet. Choose a strong password (minimum 8 characters) to secure the portal.
                      </p>
                    </div>
                  </div>
                )}

                {/* Logged in as non-admin notice */}
                {isRegularUserLoggedIn && (
                  <div className="mb-6 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
                    <div className="leading-relaxed">
                      Signed in as customer <span className="font-semibold">{user.email}</span>.{' '}
                      <button
                        type="button"
                        onClick={logout}
                        className="font-semibold underline text-amber-950 hover:opacity-80 cursor-pointer ml-1"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Error Alert */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      role="alert"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.15 }}
                      className="mb-6 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                      <div className="font-medium leading-relaxed">{error}</div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Login Form */}
                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                  {/* Email Address */}
                  <div>
                    <label
                      htmlFor="admin-email"
                      className="block text-[13px] font-semibold text-slate-800 mb-1.5"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-[17px] h-[17px]" strokeWidth={1.8} />
                      </div>
                      <input
                        id="admin-email"
                        type="text"
                        inputMode="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="name@tiqsey.com"
                        autoComplete="username"
                        disabled={isLoading || Boolean(inviteMeta)}
                        readOnly={Boolean(inviteMeta)}
                        required
                        aria-invalid={Boolean(error)}
                        className="w-full min-h-[46px] pl-10 pr-4 py-2.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xl text-sm font-medium text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition-colors disabled:opacity-60 [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#ffffff] [&:-webkit-autofill]:[-webkit-text-fill-color:#020617]"
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="admin-password"
                        className="block text-[13px] font-semibold text-slate-800"
                      >
                        {needsSetup || inviteMeta ? 'Create password' : 'Password'}
                      </label>
                      {!needsSetup && !inviteMeta && (
                        <button
                          type="button"
                          onClick={() => setShowForgotModal(true)}
                          className="text-xs font-semibold text-slate-600 hover:text-[#e3000f] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-[17px] h-[17px]" strokeWidth={1.8} />
                      </div>
                      <input
                        ref={passwordInputRef}
                        id="admin-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        onKeyUp={handlePasswordKeyEvent}
                        onKeyDown={handlePasswordKeyEvent}
                        placeholder={needsSetup || inviteMeta ? 'Minimum 8 characters' : 'Enter your password'}
                        autoComplete={needsSetup || inviteMeta ? 'new-password' : 'current-password'}
                        autoFocus={Boolean(email)}
                        disabled={isLoading}
                        required
                        aria-invalid={Boolean(error)}
                        className="w-full min-h-[46px] pl-10 pr-11 py-2.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xl text-sm font-medium text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition-colors disabled:opacity-60 [&:-webkit-autofill]:shadow-[inset_0_0_0_1000px_#ffffff] [&:-webkit-autofill]:[-webkit-text-fill-color:#020617]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer transition-colors focus-visible:outline-none focus-visible:text-slate-900"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-[17px] h-[17px]" strokeWidth={1.8} />
                        ) : (
                          <Eye className="w-[17px] h-[17px]" strokeWidth={1.8} />
                        )}
                      </button>
                    </div>
                    {capsLockOn && (
                      <p className="mt-1.5 text-xs font-medium text-amber-700 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Caps Lock is on</span>
                      </p>
                    )}
                  </div>

                  {/* Confirm Password (first-run setup or employee invite) */}
                  {(needsSetup || Boolean(inviteMeta)) && (
                    <div>
                      <label
                        htmlFor="admin-confirm-password"
                        className="block text-[13px] font-semibold text-slate-800 mb-1.5"
                      >
                        Confirm password
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <Lock className="w-[17px] h-[17px]" strokeWidth={1.8} />
                        </div>
                        <input
                          id="admin-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="Re-enter your password"
                          autoComplete="new-password"
                          disabled={isLoading}
                          required
                          className="w-full min-h-[46px] pl-10 pr-4 py-2.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xl text-sm font-medium text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition-colors disabled:opacity-60"
                        />
                      </div>
                    </div>
                  )}

                  {/* Primary Submit CTA */}
                  <div className="pt-1 space-y-2.5">
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full min-h-[48px] py-3 px-6 bg-[#e3000f] hover:bg-[#c7000d] active:scale-[0.99] text-white font-semibold rounded-xl text-sm transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e3000f] focus-visible:ring-offset-2 disabled:opacity-65 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      {isLoading ? (
                        <>
                          <DiamondDotsSpinner
                            size="xs"
                            tone="white"
                            label={inviteMeta ? 'Activating account' : needsSetup ? 'Saving password' : 'Signing in'}
                          />
                          <span>
                            {inviteMeta
                              ? 'Activating Account...'
                              : needsSetup
                              ? 'Setting Up Admin...'
                              : 'Signing In...'}
                          </span>
                        </>
                      ) : inviteMeta ? (
                        <span>Set Password & Sign In</span>
                      ) : needsSetup ? (
                        <span>Set Password & Sign In</span>
                      ) : (
                        <span>Sign In</span>
                      )}
                    </button>
                    {inviteMeta && (
                      <button
                        type="button"
                        onClick={clearInviteMode}
                        className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                      >
                        Use a different account instead
                      </button>
                    )}
                  </div>
                </form>

                {/* Subtle Security Footnote */}
                <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Signed HttpOnly session</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">TLS Encrypted</span>
                </div>
              </>
            )}
          </motion.div>
        </div>

        {/* Mobile quiet footer */}
        <footer className="lg:hidden px-6 py-4 text-center text-xs text-slate-400 border-t border-slate-100">
          © {new Date().getFullYear()} Tiqsey · Protected Admin Portal
        </footer>
      </main>

      {/* Forgot Password Modal */}
      <AnimatePresence>
        {showForgotModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setShowForgotModal(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="admin-recovery-title"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.18, ease: ADMIN_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl max-w-sm w-full max-h-[90dvh] overflow-y-auto p-6 shadow-xl border border-slate-200 relative"
            >
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                aria-label="Close modal"
                className="absolute top-4 right-4 w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                <X className="w-4.5 h-4.5" />
              </button>

              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-900 flex items-center justify-center mb-4">
                <KeyRound className="w-5 h-5" strokeWidth={1.8} />
              </div>

              <h3
                id="admin-recovery-title"
                className="text-base font-bold text-slate-950 mb-2 pr-8"
              >
                Administrator Password Recovery
              </h3>

              <p className="text-sm text-slate-600 leading-relaxed mb-5">
                {setupSource === 'env'
                  ? 'Team employees can request a password reset link from a Super Admin in Agents Management. Super Admin credentials are managed via the server ADMIN_PASSWORD environment variable.'
                  : 'Team employees can ask a Super Admin to send a fresh password reset link from Agents Management. Super Admin recovery can also be configured via ADMIN_PASSWORD on the server.'}
              </p>

              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="w-full min-h-[44px] py-2.5 px-4 bg-slate-950 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
