/**
 * 访客统计（bingling-sama/counter：Cloudflare Workers + D1、不蒜子兼容自建服务）。
 * - 站点级：动态注入 counter.js，脚本加载后由其 JSONP 请求携带 Referer 完成 PV/UV 打点。
 * - 关卡级：fetchLevelStats 显式传 path=/level/<id> 打点，响应直接返回该关最新累计。
 *
 * - 仅生产构建默认启用；本地调试可用 `VITE_COUNTER_ENABLE=true` 强制开启。
 * - 可通过 `VITE_COUNTER_BASE` 覆盖统计服务地址（默认 https://counter.booling.cn）。
 */
const COUNTER_BASE = (import.meta.env.VITE_COUNTER_BASE || 'https://counter.booling.cn').replace(
  /\/+$/,
  ''
);

const SCRIPT_ID = 'gitatlas-counter';

function counterEnabled(): boolean {
  return import.meta.env.PROD || import.meta.env.VITE_COUNTER_ENABLE === 'true';
}

export interface LevelStats {
  page_pv: number;
  page_uv: number;
}

/**
 * 为指定关卡打点并返回其最新全局累计（挑战次数 page_pv、人次 page_uv）。
 * 未启用、网络失败或响应异常时返回 null，调用方应隐藏浮层。
 */
export async function fetchLevelStats(levelId: string): Promise<LevelStats | null> {
  if (!counterEnabled()) return null;
  const params = new URLSearchParams({
    domain: window.location.hostname,
    path: `/level/${levelId}`,
  });
  try {
    const res = await fetch(`${COUNTER_BASE}/?${params}`);
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (typeof data !== 'object' || data === null) return null;
    const { page_pv, page_uv } = data as Record<string, unknown>;
    if (typeof page_pv !== 'number' || typeof page_uv !== 'number') return null;
    return { page_pv, page_uv };
  } catch {
    return null;
  }
}

function injectCounterScript(): void {
  if (document.getElementById(SCRIPT_ID)) return;
  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.async = true;
  script.referrerPolicy = 'no-referrer-when-downgrade';
  script.src = `${COUNTER_BASE}/counter.js`;
  script.dataset.api = COUNTER_BASE;
  document.head.appendChild(script);
}

/** 在页面 load 之后异步注入统计脚本，避免影响首屏渲染与 Lighthouse 指标。 */
export function initCounter(): void {
  if (!counterEnabled()) return;
  if (document.readyState === 'complete') {
    injectCounterScript();
  } else {
    window.addEventListener('load', injectCounterScript, { once: true });
  }
}
