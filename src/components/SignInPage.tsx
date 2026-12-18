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
import travelHeroImg from '../assets/images/tiqsey_login_travel_hero_1797604211444.jpg';

const REMEMBERED_EMAIL_KEY = 'tiqsey_remembered_email';

function readRememberedEmail(): string {
  try {
    return window.localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

function TiqseyBrandMark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const textClasses =
    size === 'lg'
      ? 'text-[34px] sm:text-[40px] lg:text-[44px]'
      : 'text-[28px] sm:text-[32px]';
  const iconClasses =
    size === 'lg'
      ? 'w-7 h-7 sm:w-8 sm:h-8'
      : 'w-6 h-6';

  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap select-none">
      <span
        className={`${textClasses} font-extrabold text-[#e3000f] tracking-tight leading-none`}
      >
        Tiqsey
      </span>
      <svg
        className={`${iconClasses} fill-[#e3000f] -rotate-12 -translate-y-[1px] shrink-0`}
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
      </svg>
    </span>
  );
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);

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
      const message =
        err instanceof Error ? err.message : '';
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
    <div className="min-h-[100dvh] w-full bg-white dark:bg-slate-950 font-sans grid grid-cols-1 lg:grid-cols-2 selection:bg-[#e3000f]/10 selection:text-[#e3000f]">
      {/* Left Split Panel: Full-Height Editorial Travel Photography + Brand Tagline */}
      <div className="relative h-[270px] sm:h-[320px] lg:h-auto lg:min-h-[100dvh] overflow-hidden bg-gradient-to-br from-sky-200 via-sky-100 to-emerald-100">
        {!heroImgFailed && (
          <img
            src={travelHeroImg}
            alt={t(
              'loginHeroAlt',
              'Traveler standing on a sunlit mountain summit overlooking a scenic lake valley'
            )}
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-[center_22%] lg:object-center select-none"
          />
        )}

        {/* Soft sky readability wash so top branding & navy tagline hold strong contrast */}
        <div
          className="absolute inset-x-0 top-0 h-[68%] lg:h-[58%] bg-gradient-to-b from-white/80 via-sky-50/40 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Brand Lockup & Tagline */}
        <div className="relative z-10 flex flex-col items-center text-center pt-5 sm:pt-8 lg:pt-14 px-6">
          <button
            type="button"
            onClick={onBackToHome}
            className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e3000f] rounded-lg px-1"
            aria-label={t('backToHome', 'Back to Home')}
          >
            <TiqseyBrandMark size="lg" />
          </button>

          <p className="mt-2.5 sm:mt-3.5 font-serif italic font-semibold text-[21px] sm:text-[26px] lg:text-[32px] text-[#142d52] tracking-wide leading-tight drop-shadow-[0_1px_2px_rgba(255,255,255,0.65)]">
            {t('loginHeroTagline', 'Explore · Book · Travel')}
          </p>
          <p className="mt-1 text-xs sm:text-sm lg:text-[17px] font-medium text-[#1b365d] tracking-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.5)]">
            {t('loginHeroSubtagline', 'Your journey, our priority')}
          </p>
        </div>
      </div>

      {/* Right Split Panel: Minimal White Sign-In Surface */}
      <div className="relative flex flex-col justify-between bg-white dark:bg-slate-950 px-6 sm:px-12 lg:px-16 xl:px-24 py-6 sm:py-9 lg:py-10 min-h-[calc(100dvh-250px)] sm:min-h-[calc(100dvh-310px)] lg:min-h-[100dvh] overflow-hidden">
        {/* Top-Right Subtle Blush Curved Ribbon Accent */}
        <svg
          className="pointer-events-none select-none absolute -top-6 -right-6 w-56 h-56 sm:w-72 sm:h-72 text-[#e3000f]/[0.06] dark:text-[#e3000f]/[0.12]"
          viewBox="0 0 240 240"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M40 0C105 22 182 95 240 190V0H40Z"
            fill="currentColor"
          />
          <path
            d="M92 0C148 25 204 78 240 142V0H92Z"
            fill="currentColor"
          />
        </svg>

        {/* Bottom-Left Subtle Blush Curved Ribbon Accent */}
        <svg
          className="pointer-events-none select-none hidden lg:block absolute -bottom-8 -left-8 w-64 h-64 text-[#e3000f]/[0.06] dark:text-[#e3000f]/[0.12]"
          viewBox="0 0 240 240"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M0 40C52 128 118 194 210 240H0V40Z"
            fill="currentColor"
          />
          <path
            d="M0 95C42 156 96 202 162 240H0V95Z"
            fill="currentColor"
          />
        </svg>

        {/* Top Utility Navigation Bar */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 min-h-[40px] text-sm font-medium text-slate-500 hover:text-[#0b1324] dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer group whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span>{t('backToHome', 'Back to Home')}</span>
          </button>

          <button
            type="button"
            onClick={onBackToHome}
            className="hidden lg:inline-flex items-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e3000f] rounded-lg px-1"
            aria-label="Tiqsey Home"
          >
            <TiqseyBrandMark size="md" />
          </button>
        </div>

        {/* Centered Form Column */}
        <div className="relative z-10 w-full max-w-[420px] mx-auto my-auto py-7 sm:py-10">
          {/* Headings */}
          <div>
            <h1 className="text-[32px] sm:text-[38px] font-extrabold text-[#0b1324] dark:text-white tracking-tight leading-[1.12]">
              {t('welcomeBack', 'Welcome back')}
            </h1>
            <p className="mt-2.5 text-[15px] sm:text-base text-[#3b4b66] dark:text-slate-300 leading-relaxed font-normal">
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
              className="mt-6 bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 px-4 py-3 rounded-xl text-sm font-medium flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <p className="leading-snug">{error}</p>
            </div>
          )}

          {/* Forgot Password Confirmation */}
          {forgotSent && (
            <div
              role="status"
              className="mt-6 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 px-4 py-3 rounded-xl text-sm font-medium flex items-start gap-2.5"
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
          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            {/* Email Address */}
            <div>
              <label
                htmlFor="signin-email"
                className="block text-sm font-semibold text-[#0b1324] dark:text-slate-200 mb-2"
              >
                {t('emailAddress', 'Email address')}
              </label>
              <div className="relative">
                <Mail className="w-[18px] h-[18px] text-slate-500 dark:text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className="w-full bg-[#edf3fd] dark:bg-slate-900 border border-[#d9e5f8] dark:border-slate-700 hover:border-[#bccde9] dark:hover:border-slate-600 focus:bg-white dark:focus:bg-slate-900 rounded-xl pl-11 pr-4 py-3.5 text-[15px] text-[#0b1324] dark:text-white placeholder:text-slate-400 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 transition-all outline-none font-normal"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="signin-password"
                className="block text-sm font-semibold text-[#0b1324] dark:text-slate-200 mb-2"
              >
                {t('password', 'Password')}
              </label>
              <div className="relative">
                <Lock className="w-[18px] h-[18px] text-slate-500 dark:text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className="w-full bg-[#edf3fd] dark:bg-slate-900 border border-[#d9e5f8] dark:border-slate-700 hover:border-[#bccde9] dark:hover:border-slate-600 focus:bg-white dark:focus:bg-slate-900 rounded-xl pl-11 pr-12 py-3.5 text-[15px] text-[#0b1324] dark:text-white placeholder:text-slate-400 focus:border-[#e3000f] focus:ring-2 focus:ring-[#e3000f]/15 transition-all outline-none font-normal"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-slate-500 hover:text-[#0b1324] dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer rounded-lg"
                  aria-label={
                    showPassword
                      ? t('hidePassword', 'Hide password')
                      : t('showPassword', 'Show password')
                  }
                  title={
                    showPassword
                      ? t('hidePassword', 'Hide password')
                      : t('showPassword', 'Show password')
                  }
                >
                  {showPassword ? (
                    <EyeOff className="w-[18px] h-[18px]" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
            </div>

            {/* Remember Me & Forgot Password Row */}
            <div className="flex items-center justify-between gap-3 text-sm pt-0.5">
              <label className="min-h-[40px] flex items-center gap-2.5 cursor-pointer select-none text-[#2c3a52] dark:text-slate-300 hover:text-[#0b1324] dark:hover:text-white transition-colors">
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
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-[#e3000f] text-[#e3000f] focus:ring-[#e3000f] cursor-pointer"
                />
                <span className="font-normal">
                  {t('rememberMe', 'Remember me')}
                </span>
              </label>

              <button
                type="button"
                onClick={handleForgotPassword}
                className="min-h-[40px] text-[#e3000f] hover:text-[#c7000d] font-medium hover:underline cursor-pointer transition-colors whitespace-nowrap"
              >
                {t('forgotPassword', 'Forgot password?')}
              </button>
            </div>

            {/* Sign In Primary CTA */}
            <div className="pt-1.5">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[50px] py-3.5 px-6 bg-[#e3000f] hover:bg-[#c7000d] active:bg-[#b0000b] text-white font-semibold text-base rounded-xl transition-all shadow-[0_8px_22px_rgba(227,0,15,0.28)] hover:shadow-[0_10px_26px_rgba(227,0,15,0.36)] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin text-white" />
                    <span>{t('signingIn', 'Signing In...')}</span>
                  </>
                ) : (
                  <>
                    <span>{t('signIn', 'Sign In')}</span>
                    <ArrowRight className="w-5 h-5 stroke-[2.25]" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Footer: Create Account Link */}
          <p className="mt-7 text-center text-sm text-[#2c3a52] dark:text-slate-300 font-normal">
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

        {/* Bottom Balance Spacer on Desktop */}
        <div className="hidden lg:block h-6" aria-hidden="true" />
      </div>
    </div>
  );
}
