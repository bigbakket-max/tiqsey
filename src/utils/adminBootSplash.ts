/**
 * Controls the pre-React persistent HTML boot overlay (#tiqsey-boot-splash)
 * so the Tiqsey Admin Panel stays visually continuous from byte 0 of HTML
 * parsing through React hydration, auth restore, and lazy route loading,
 * fading out smoothly only once the destination screen has painted.
 */

const BOOT_SPLASH_ID = 'tiqsey-boot-splash';
const BOOT_LABEL_ID = 'tiqsey-boot-label';
const HIDDEN_CLASS = 'tiqsey-boot-hidden';
const BOOT_HTML_CLASS = 'tiqsey-admin-boot';

let dismissScheduled = false;
let removed = false;

function getSplashElement(): HTMLElement | null {
  if (typeof document === 'undefined' || removed) return null;
  return document.getElementById(BOOT_SPLASH_ID);
}

/**
 * Returns true while the pre-React HTML boot splash is still present and visible.
 */
export function isAdminBootSplashVisible(): boolean {
  const el = getSplashElement();
  return Boolean(el && !el.classList.contains(HIDDEN_CLASS));
}

/**
 * Updates the status caption on the persistent boot overlay without restarting
 * its animation or resetting the progress bar.
 */
export function updateAdminBootLabel(label: string): void {
  if (typeof document === 'undefined') return;
  const labelEl = document.getElementById(BOOT_LABEL_ID);
  if (labelEl && labelEl.textContent !== label) {
    labelEl.textContent = label;
  }
}

/**
 * Smoothly fades out and removes the persistent boot overlay once the browser
 * has painted the destination screen beneath it. Safe to call multiple times.
 */
export function dismissAdminBootSplash(immediate = false): void {
  if (typeof document === 'undefined' || removed) return;

  const el = getSplashElement();
  if (!el) {
    removed = true;
    document.documentElement.classList.remove(BOOT_HTML_CLASS);
    return;
  }

  if (immediate) {
    removed = true;
    el.remove();
    document.documentElement.classList.remove(BOOT_HTML_CLASS);
    return;
  }

  if (dismissScheduled) return;
  dismissScheduled = true;

  const finalize = () => {
    if (removed) return;
    removed = true;
    el.remove();
    document.documentElement.classList.remove(BOOT_HTML_CLASS);
  };

  // Wait for two animation frames so the rendered admin UI is painted beneath
  // the overlay before starting the opacity fade — zero blank frames, no artificial delay.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      el.classList.add(HIDDEN_CLASS);
      const onEnd = () => finalize();
      el.addEventListener('transitionend', onEnd, { once: true });
      // Safety fallback in case transitions are disabled (e.g., prefers-reduced-motion)
      window.setTimeout(finalize, 360);
    });
  });
}
