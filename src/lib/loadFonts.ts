/**
 * Two-stage web font loading:
 * 1. Immediately load primary fonts (Yozai-Regular + MapleMono-CN Regular/Bold)
 *    as a single async stylesheet so FCP/LCP are never render-blocked.
 *    Bold Yozai text renders immediately via browser faux-bold (Yozai 400).
 * 2. After page load/idle, fetch Yozai-Bold CSS as an inline string without
 *    injecting it yet, preload the exact .woff2 chunks needed for visible text
 *    via FontFace.load(), and only inject the stylesheet once those chunks are
 *    decoded — achieving a zero-flash upgrade from faux-bold to true Yozai-Bold.
 */
let fontsLoaded = false;

function parseUnicodeRanges(rangeStr: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const part of rangeStr.split(',')) {
    const trimmed = part.trim().replace(/^U\+/i, '');
    if (!trimmed) continue;
    if (trimmed.includes('?')) {
      const start = parseInt(trimmed.replace(/\?/g, '0'), 16);
      const end = parseInt(trimmed.replace(/\?/g, 'F'), 16);
      if (!Number.isNaN(start) && !Number.isNaN(end)) ranges.push([start, end]);
    } else if (trimmed.includes('-')) {
      const [a, b] = trimmed.split('-');
      const start = parseInt(a, 16);
      const end = parseInt(b, 16);
      if (!Number.isNaN(start) && !Number.isNaN(end)) ranges.push([start, end]);
    } else {
      const cp = parseInt(trimmed, 16);
      if (!Number.isNaN(cp)) ranges.push([cp, cp]);
    }
  }
  return ranges;
}

function hasMatchingCodePoint(codePoints: Set<number>, ranges: Array<[number, number]>): boolean {
  for (const cp of codePoints) {
    for (let i = 0; i < ranges.length; i++) {
      if (cp >= ranges[i][0] && cp <= ranges[i][1]) return true;
    }
  }
  return false;
}

async function loadYozaiBoldSeamlessly(): Promise<void> {
  if (typeof document === 'undefined' || document.querySelector('style[data-yozai-bold]')) return;

  try {
    const { default: cssText } = await import('@chinese-fonts/yozai/dist/Yozai-Bold/result.css?inline');

    if (typeof FontFace !== 'undefined' && document.fonts) {
      // Collect unique code points currently visible on the page
      const text = document.body?.innerText ?? '';
      const codePoints = new Set<number>();
      for (const ch of text) {
        const cp = ch.codePointAt(0);
        if (cp !== undefined) codePoints.add(cp);
      }

      const faceRegex = /@font-face\s*\{([^}]+)\}/g;
      const preloadTasks: Array<Promise<FontFace>> = [];
      let match: RegExpExecArray | null;

      while ((match = faceRegex.exec(cssText)) !== null) {
        const body = match[1];
        const srcMatch = body.match(/src\s*:\s*((?:[^;()]|\([^)]*\))+)/);
        const rangeMatch = body.match(/unicode-range\s*:\s*([^;]+)/);
        if (!srcMatch) continue;

        const unicodeRange = rangeMatch?.[1]?.trim();
        if (unicodeRange && codePoints.size > 0) {
          const ranges = parseUnicodeRanges(unicodeRange);
          if (!hasMatchingCodePoint(codePoints, ranges)) continue;
        }

        const face = new FontFace('Yozai', srcMatch[1].trim(), {
          weight: '700',
          style: 'normal',
          display: 'swap',
          ...(unicodeRange ? { unicodeRange } : {}),
        });
        preloadTasks.push(face.load());
      }

      if (preloadTasks.length > 0) {
        const results = await Promise.allSettled(preloadTasks);
        for (const res of results) {
          if (res.status === 'fulfilled') {
            document.fonts.add(res.value);
          }
        }
      }
    }

    // Inject full stylesheet after visible chunks are decoded so future text loads on demand
    const style = document.createElement('style');
    style.setAttribute('data-yozai-bold', '');
    style.textContent = cssText;
    document.head.appendChild(style);
  } catch {
    // Non-fatal: browser faux-bold on Yozai-Regular remains active
  }
}

function scheduleYozaiBold(): void {
  const trigger = () => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(() => {
        void loadYozaiBoldSeamlessly();
      }, { timeout: 2500 });
    } else {
      setTimeout(() => {
        void loadYozaiBoldSeamlessly();
      }, 300);
    }
  };

  if (document.readyState === 'complete') {
    trigger();
  } else {
    window.addEventListener('load', trigger, { once: true });
  }
}

export function loadWebFonts(): void {
  if (fontsLoaded || typeof window === 'undefined') return;
  fontsLoaded = true;
  // Wait for the initial paint frame to commit so injecting the 226 KB
  // fonts.css stylesheet never delays FCP/LCP, then start fetching immediately (~16ms).
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      void import('@/styles/fonts.css');
    });
  });
  scheduleYozaiBold();
}
