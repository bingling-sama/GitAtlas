import { useEffect, useState } from 'react';

const MOBILE_QUERY = '(max-width: 767px)';
const COARSE_POINTER_QUERY = '(pointer: coarse)';

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(MOBILE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isMobile;
}

export function useIsCoarsePointer(): boolean {
  const [isCoarse, setIsCoarse] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(COARSE_POINTER_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(COARSE_POINTER_QUERY);
    const update = () => setIsCoarse(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isCoarse;
}

export interface VisualViewportState {
  /** Exact visible height in px (follows soft keyboard on iOS Safari & Android Chrome) */
  viewportHeight: number | null;
  /** Top offset when iOS Safari shifts the visual viewport under an open keyboard */
  offsetTop: number;
  /** True when a virtual/soft keyboard is actively shrinking the visual viewport */
  isKeyboardOpen: boolean;
}

/**
 * Tracks window.visualViewport to keep the mobile layout anchored above the soft keyboard
 * across both iOS Safari (visualViewport shrinks while layout viewport stays fixed) and
 * Android Chrome (interactive-widget=resizes-content shrinks layout viewport directly).
 */
export function useVisualViewport(enabled: boolean): VisualViewportState {
  const [state, setState] = useState<VisualViewportState>({
    viewportHeight: null,
    offsetTop: 0,
    isKeyboardOpen: false,
  });

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      if (typeof document !== 'undefined') {
        document.documentElement.style.removeProperty('--app-vvh');
      }
      setState({ viewportHeight: null, offsetTop: 0, isKeyboardOpen: false });
      return;
    }

    const vv = window.visualViewport;
    let maxHeightForOrientation = Math.max(window.innerHeight, vv?.height ?? 0);
    let lastOrientation = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
    let rafId: number | null = null;

    const measure = () => {
      rafId = null;
      const orientation = window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
      const currentHeight = vv ? Math.round(vv.height) : window.innerHeight;
      const offsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;

      if (orientation !== lastOrientation) {
        lastOrientation = orientation;
        maxHeightForOrientation = Math.max(window.innerHeight, currentHeight);
      } else if (currentHeight > maxHeightForOrientation) {
        maxHeightForOrientation = currentHeight;
      }

      // Detect soft keyboard: either visualViewport shrunk relative to layout innerHeight (iOS)
      // or layout viewport itself shrunk substantially from full orientation height (Android resizes-content)
      const layoutDiff = window.innerHeight - currentHeight;
      const orientationDiff = maxHeightForOrientation - currentHeight;
      const activeEl = document.activeElement;
      const hasFocusedInput =
        activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement;

      const isKeyboardOpen =
        layoutDiff > 120 || (hasFocusedInput && orientationDiff > 140);

      document.documentElement.style.setProperty('--app-vvh', `${currentHeight}px`);

      // Prevent iOS Safari from leaving outer window scrolled down when keyboard closes or shifts
      if (window.scrollY > 0 && offsetTop === 0) {
        window.scrollTo(0, 0);
      }

      setState((prev) => {
        if (
          prev.viewportHeight === currentHeight &&
          prev.offsetTop === offsetTop &&
          prev.isKeyboardOpen === isKeyboardOpen
        ) {
          return prev;
        }
        return { viewportHeight: currentHeight, offsetTop, isKeyboardOpen };
      });
    };

    const scheduleMeasure = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    vv?.addEventListener('resize', scheduleMeasure);
    vv?.addEventListener('scroll', scheduleMeasure);
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('orientationchange', scheduleMeasure);
    document.addEventListener('focusin', scheduleMeasure);
    document.addEventListener('focusout', scheduleMeasure);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      vv?.removeEventListener('resize', scheduleMeasure);
      vv?.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('orientationchange', scheduleMeasure);
      document.removeEventListener('focusin', scheduleMeasure);
      document.removeEventListener('focusout', scheduleMeasure);
      document.documentElement.style.removeProperty('--app-vvh');
    };
  }, [enabled]);

  return state;
}
