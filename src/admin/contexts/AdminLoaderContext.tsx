import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface AdminLoaderContextType {
  isLoading: boolean;
  showLoader: () => void;
  hideLoader: () => void;
}

type LoaderPhase = 'idle' | 'loading' | 'finishing';

const AdminLoaderContext = createContext<AdminLoaderContextType | undefined>(undefined);

/**
 * Smart Top Progress Bar Provider.
 * Waits 140ms before showing so instant transitions never flash, uses pure
 * GPU-composited dual indeterminate sweeps in the admin #0b66f5 accent, and
 * smoothly completes across the top edge before fading out.
 */
export function AdminLoaderProvider({ children }: { children: React.ReactNode }) {
  const [loadingCount, setLoadingCount] = useState(0);
  const [phase, setPhase] = useState<LoaderPhase>('idle');
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isLoading = loadingCount > 0;
  const showLoader = useCallback(() => setLoadingCount((prev) => prev + 1), []);
  const hideLoader = useCallback(() => setLoadingCount((prev) => Math.max(0, prev - 1)), []);

  useEffect(() => {
    if (isLoading) {
      if (finishTimerRef.current) {
        clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      if (!safetyTimerRef.current) {
        safetyTimerRef.current = setTimeout(() => {
          setLoadingCount(0);
          safetyTimerRef.current = null;
        }, 15000);
      }
      if (phase === 'finishing') {
        setPhase('loading');
      } else if (phase === 'idle' && !delayTimerRef.current) {
        delayTimerRef.current = setTimeout(() => {
          setPhase('loading');
          delayTimerRef.current = null;
        }, 140);
      }
    } else {
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
      if (safetyTimerRef.current) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
      if (phase === 'loading') {
        setPhase('finishing');
        finishTimerRef.current = setTimeout(() => {
          setPhase('idle');
          finishTimerRef.current = null;
        }, 260);
      }
    }

    return () => {
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
      if (finishTimerRef.current) {
        clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      if (safetyTimerRef.current && !isLoading) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    };
  }, [isLoading, phase]);

  return (
    <AdminLoaderContext.Provider value={{ isLoading, showLoader, hideLoader }}>
      {children}
      <AnimatePresence>
        {phase !== 'idle' && (
          <motion.div
            key="admin-top-loader"
            role="progressbar"
            aria-label="Loading"
            aria-valuetext={phase === 'finishing' ? 'Complete' : 'Loading'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-0 left-0 right-0 z-[999999] pointer-events-none select-none h-[2.5px] bg-[#0b66f5]/12 dark:bg-blue-400/15 overflow-hidden"
          >
            {phase === 'finishing' ? (
              <motion.div
                key="finish-sweep"
                className="h-full w-full bg-[#0b66f5] dark:bg-blue-400 origin-left"
                initial={{ scaleX: 0.72, opacity: 1 }}
                animate={{ scaleX: 1, opacity: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              />
            ) : (
              <>
                <div className="absolute inset-0 bg-[#0b66f5] dark:bg-blue-400 rounded-full tiqsey-bar-primary" />
                <div className="absolute inset-0 bg-[#0b66f5] dark:bg-blue-400 rounded-full tiqsey-bar-secondary" />
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </AdminLoaderContext.Provider>
  );
}

export function useAdminLoader() {
  const context = useContext(AdminLoaderContext);
  if (context === undefined) {
    throw new Error('useAdminLoader must be used within an AdminLoaderProvider');
  }
  return context;
}
