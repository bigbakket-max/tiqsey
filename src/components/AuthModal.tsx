import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Eye,
  EyeOff,
  Mail,
  Lock,
  User as UserIcon,
  ArrowRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSettings } from '../contexts/SettingsContext';

const REMEMBERED_EMAIL_KEY = 'tiqsey_remembered_email';

function readRememberedEmail(): string {
  try {
    return window.localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

export default function AuthModal() {
  const { isAuthModalOpen, setAuthModalOpen, login, register } = useAuth();
  const { t } = useSettings();

  const [mode, setMode] = useState<'sign-in' | 'register'>('sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => readRememberedEmail());
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => Boolean(readRememberedEmail()));
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  useEffect(() => {
    if (!isAuthModalOpen) return;
    setError('');
    setForgotSent(false);
    setPassword('');
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isAuthModalOpen, setAuthModalOpen]);

  const handleClose = () => {
    if (!isLoading) setAuthModalOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password || (mode === 'register' && !name.trim())) {
      setError(t('fillAllFields', 'Please fill in all fields.'));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(t('enterValidEmail', 'Please enter a valid email address.'));
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setError(t('passwordMinLength', 'Password must be at least 6 characters long.'));
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      if (mode === 'sign-in') {
        await login(trimmedEmail, password);
        try {
          if (rememberMe) {
            window.localStorage.setItem(REMEMBERED_EMAIL_KEY, trimmedEmail);
          } else {
            window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
          }
        } catch {
          // Ignore storage restrictions
        }
      } else {
        await register(name.trim(), trimmedEmail, password);
      }
      setAuthModalOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setError(
        msg ||
          (mode === 'sign-in'
            ? t('invalidCredentials', 'Invalid email or password. Please try again.')
            : t('registerFailed', 'Failed to create account. Please try again.'))
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(
        t(
          'enterEmailFirst',
          'Please enter your email address first, then click Forgot password.'
        )
      );
      return;
    }
    setError('');
    try {
      const res = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      if (!res.ok) throw new Error('Reset request failed');
      setForgotSent(true);
      setTimeout(() => setForgotSent(false), 6000);
    } catch {
      setError(
        t(
          'resetRequestFailed',
          'Unable to send reset instructions right now. Please try again.'
        )
      );
    }
  };

  return (
    <AnimatePresence>
      {isAuthModalOpen && (
        <div
          className="fixed inset-0 z-[220] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'sign-in' ? 'Sign In' : 'Create an account'}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full max-w-[440px] max-h-[92dvh] overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 font-sans"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close sign in dialog"
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>

            {/* Brand Mark */}
            <div className="flex items-center gap-1.5 select-none mb-4">
              <span className="text-2xl font-extrabold text-[#e3000f] tracking-tight leading-none">
                Tiqsey
              </span>
              <svg
                className="w-5 h-5 fill-[#e3000f] -rotate-12 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
              </svg>
            </div>

            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {mode === 'sign-in'
                ? t('welcomeBack', 'Welcome back')
                : t('createAccount', 'Create an account')}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {mode === 'sign-in'
                ? t(
                    'signInHeroDesc',
                    'Sign in to manage your bookings, wishlist, and ticket vouchers.'
                  )
                : t(
                    'createAccountDesc',
                    'Join Tiqsey to start exploring and booking your next adventure.'
                  )}
            </p>

            {/* Mode Switcher Tabs */}
            <div className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => {
                  setMode('sign-in');
                  setError('');
                  setForgotSent(false);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'sign-in'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {t('signIn', 'Sign In')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setForgotSent(false);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {t('createAccount', 'Create Account')}
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {forgotSent && (
              <div
                role="status"
                className="mt-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {t(
                    'passwordResetSent',
                    `Password reset link has been sent to ${email}.`,
                    { email }
                  )}
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="modal-auth-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                  >
                    {t('fullName', 'Full name')}
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="modal-auth-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Alex Rivera"
                      className="w-full bg-[#edf3fd] dark:bg-slate-800/80 border border-[#d9e5f8] dark:border-slate-700 focus:bg-white dark:focus:bg-slate-900 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 outline-none transition-all"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="modal-auth-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  {t('emailAddress', 'Email address')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="modal-auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={t('emailPlaceholder', 'name@example.com')}
                    className="w-full bg-[#edf3fd] dark:bg-slate-800/80 border border-[#d9e5f8] dark:border-slate-700 focus:bg-white dark:focus:bg-slate-900 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="modal-auth-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  {t('password', 'Password')}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="modal-auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={
                      mode === 'sign-in'
                        ? t('enterPassword', 'Enter your password')
                        : 'At least 6 characters'
                    }
                    className="w-full bg-[#edf3fd] dark:bg-slate-800/80 border border-[#d9e5f8] dark:border-slate-700 focus:bg-white dark:focus:bg-slate-900 rounded-xl pl-10 pr-11 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer rounded-lg"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'sign-in' && (
                <div className="flex items-center justify-between gap-3 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 accent-[#e3000f] cursor-pointer"
                    />
                    <span>{t('rememberMe', 'Remember me')}</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-[#e3000f] hover:underline font-medium cursor-pointer"
                  >
                    {t('forgotPassword', 'Forgot password?')}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-11 bg-[#e3000f] hover:bg-[#c7000d] text-white font-semibold text-sm rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {mode === 'sign-in'
                        ? t('signingIn', 'Signing In...')
                        : t('creatingAccount', 'Creating Account...')}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {mode === 'sign-in'
                        ? t('signIn', 'Sign In')
                        : t('createAccount', 'Create an account')}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
