import { useEffect } from 'react';
import { isAdminBootSplashVisible, updateAdminBootLabel } from '../utils/adminBootSplash';

interface TiqseyAdminSplashProps {
  label?: string;
}

/**
 * Lightweight React counterpart to the pre-React #tiqsey-boot-splash overlay.
 * Kept intentionally free of heavy admin dependencies so main.tsx can render
 * it while lazy-loading AdminApp without pulling in the admin bundle.
 *
 * Background matches AdminLayout exactly (#F8F9FC light / #020617 dark) to
 * guarantee zero background color shift or white flash across transitions.
 */
export default function TiqseyAdminSplash({
  label = 'Loading Tiqsey Admin...',
}: TiqseyAdminSplashProps) {
  useEffect(() => {
    if (isAdminBootSplashVisible()) {
      updateAdminBootLabel(label);
    }
  }, [label]);

  return (
    <div
      role="status"
      aria-label={label}
      className="fixed inset-0 z-[9990] min-h-[100dvh] w-full bg-[#F8F9FC] dark:bg-slate-950 flex flex-col items-center justify-center px-6 font-sans"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="w-11 h-11 rounded-2xl bg-[#0b66f5] text-white flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(11,102,245,0.45)]">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
            <path d="M12 12l8-4.5" />
            <path d="M12 12v9" />
            <path d="M12 12L4 7.5" />
          </svg>
        </div>

        <div className="text-center space-y-1">
          <p className="text-[15px] font-semibold text-slate-900 dark:text-white tracking-tight leading-tight">
            Tiqsey Admin
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-tight">{label}</p>
        </div>

        <div className="relative w-36 h-[3px] rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
          <div className="absolute inset-0 bg-[#0b66f5] dark:bg-blue-400 rounded-full tiqsey-bar-primary" />
          <div className="absolute inset-0 bg-[#0b66f5] dark:bg-blue-400 rounded-full tiqsey-bar-secondary" />
        </div>
      </div>
    </div>
  );
}
