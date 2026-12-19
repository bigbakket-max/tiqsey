import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  ArrowLeft,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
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

export default function SignInPage({
  onBackToHome,
  onNavigateToRegister,
}: {
  onBackToHome: () => void;
  onNavigateToRegister: () => void;
}) {
  const { login } = useAuth();
  const { t } = useSettings();
  const initialRemembered = readRememberedEmail();
  const [email, setEmail] = useState(initialRemembered);
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(Boolean(initialRemembered));
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError(t('fillAllFields', 'Please enter your email and password.'));
      return;
    }

    setIsLoading(true);
    setError('');

    try {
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
      onBackToHome();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '';
      setError(
        message ||
          t('invalidCredentials', 'Invalid email or password. Please try again.')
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
      if (!res.ok) {
        throw new Error('Reset request failed');
      }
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
    <div className="w-full relative bg-gradient-to-b from-[#eaf2f9] via-[#edf5fc] to-[#e4eef7] dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex items-center justify-center py-10 sm:py-16 px-4 sm:px-6 font-sans selection:bg-[#e3000f]/10 selection:text-[#e3000f]">
      {/* Compact Centered Sign-In Card */}
      <div className="relative z-10 w-full max-w-[460px] bg-white dark:bg-slate-900 rounded-[24px] shadow-[0_20px_60px_-15px_rgba(20,50,90,0.09),0_0_1px_1px_rgba(0,0,0,0.04)] border border-slate-200/70 dark:border-slate-800 px-6 py-8 sm:px-9 sm:py-10">
        {/* Back to Home */}
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>{t('backToHome', 'Back to Home')}</span>
          </button>

          <span className="inline-flex items-center gap-1 select-none">
            <span className="text-xl font-extrabold text-[#e3000f] tracking-tight leading-none">
              Tiqsey
            </span>
            <svg
              className="w-4.5 h-4.5 fill-[#e3000f] -rotate-12 shrink-0"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
            </svg>
          </span>
        </div>

        {/* Headings */}
        <div>
          <h1 className="text-2xl sm:text-[30px] font-extrabold text-[#0b1324] dark:text-white tracking-tight leading-tight">
            {t('welcomeBack', 'Welcome back')}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#3b4b66] dark:text-slate-300 leading-relaxed">
            {t(
              'signInHeroDesc',
              'Sign in to manage your bookings, wishlist, and ticket vouchers.'
            )}
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            className="mt-5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 rounded-xl text-xs sm:text-[13px] font-medium flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <p className="leading-snug">{error}</p>
          </div>
        )}

        {/* Forgot Password Confirmation */}
        {forgotSent && (
          <div
            role="status"
            className="mt-5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 px-3.5 py-2.5 rounded-xl text-xs sm:text-[13px] font-medium flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-snug">
              {t(
                'passwordResetSent',
                `Password reset link has been sent to ${email}.`,
                { email }
              )}
            </p>
          </div>
        )}

        {/* Sign In Form */}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="signin-email"
              className="block text-xs sm:text-sm font-semibold text-[#0b1324] dark:text-slate-200 mb-1.5"
            >
              {t('emailAddress', 'Email address')}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signin-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder={t('emailPlaceholder', 'name@example.com')}
                className="w-full bg-[#edf3fd] dark:bg-slate-800/80 border border-[#d9e5f8] dark:border-slate-700 hover:border-[#bccde9] dark:hover:border-slate-600 focus:bg-white dark:focus:bg-slate-900 rounded-xl pl-10 pr-4 py-3 text-sm text-[#0b1324] dark:text-white placeholder:text-slate-400 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 transition-all outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="signin-password"
              className="block text-xs sm:text-sm font-semibold text-[#0b1324] dark:text-slate-200 mb-1.5"
            >
              {t('password', 'Password')}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder={t('enterPassword', 'Enter your password')}
                className="w-full bg-[#edf3fd] dark:bg-slate-800/80 border border-[#d9e5f8] dark:border-slate-700 hover:border-[#bccde9] dark:hover:border-slate-600 focus:bg-white dark:focus:bg-slate-900 rounded-xl pl-10 pr-11 py-3 text-sm text-[#0b1324] dark:text-white placeholder:text-slate-400 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 transition-all outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-slate-500 hover:text-[#0b1324] dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer rounded-lg"
                aria-label={
                  showPassword
                    ? t('hidePassword', 'Hide password')
                    : t('showPassword', 'Show password')
                }
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
            <label className="min-h-[36px] flex items-center gap-2 cursor-pointer select-none text-[#2c3a52] dark:text-slate-300">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setRememberMe(checked);
                  if (!checked) {
                    try {
                      window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
                    } catch {
                      // Ignore storage restrictions
                    }
                  }
                }}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-[#e3000f] cursor-pointer"
              />
              <span>{t('rememberMe', 'Remember me')}</span>
            </label>

            <button
              type="button"
              onClick={handleForgotPassword}
              className="min-h-[36px] text-[#e3000f] hover:text-[#c7000d] font-medium hover:underline cursor-pointer transition-colors whitespace-nowrap"
            >
              {t('forgotPassword', 'Forgot password?')}
            </button>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full min-h-[46px] py-3 px-6 bg-[#e3000f] hover:bg-[#c7000d] active:bg-[#b0000b] text-white font-semibold text-sm sm:text-base rounded-xl transition-all shadow-[0_8px_20px_rgba(227,0,15,0.22)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>{t('signingIn', 'Signing In...')}</span>
              </>
            ) : (
              <>
                <span>{t('signIn', 'Sign In')}</span>
                <ArrowRight className="w-4 h-4 stroke-[2.25]" />
              </>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-xs sm:text-sm text-[#2c3a52] dark:text-slate-300">
          {t('dontHaveAccount', 'Don’t have an account yet?')}{' '}
          <button
            type="button"
            onClick={onNavigateToRegister}
            className="text-[#e3000f] hover:text-[#c7000d] font-semibold hover:underline cursor-pointer ml-1 whitespace-nowrap"
          >
            {t('createAccount', 'Create an account')}
          </button>
        </p>
      </div>
    </div>
  );
}
