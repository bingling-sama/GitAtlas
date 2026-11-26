import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MorphIcon,
  type IconInput,
  type MorphHandle,
  type MorphIconProps,
} from 'morphicons/react';

export { MorphIcon, type IconInput, type MorphHandle, type MorphIconProps };

/**
 * GitAtlas standard icon component powered by `morphicons`.
 * Automatically morphs with spring physics whenever the `icon` prop changes.
 */
export function AppIcon({
  spring = 'snappy',
  reducedMotion = 'user',
  strokeWidth = 2.1,
  size = 16,
  ...props
}: MorphIconProps) {
  return (
    <MorphIcon
      spring={spring}
      reducedMotion={reducedMotion}
      strokeWidth={strokeWidth}
      size={size}
      {...props}
    />
  );
}

/**
 * Briefly morphs an action button's icon to a feedback icon (e.g. Undo -> Check)
 * and springs back to the base icon after `durationMs`.
 */
export function useTransientIcon(
  baseIcon: IconInput,
  feedbackIcon: IconInput,
  durationMs = 520
): { icon: IconInput; trigger: () => void; active: boolean } {
  const [active, setActive] = useState(false);
  const timerRef = useRef<number | null>(null);

  const trigger = useCallback(() => {
    setActive(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setActive(false);
      timerRef.current = null;
    }, durationMs);
  }, [durationMs]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return {
    icon: active ? feedbackIcon : baseIcon,
    trigger,
    active,
  };
}
