/**
 * 访客统计打点（bingling-sama/counter：Cloudflare Workers + D1、不蒜子兼容自建服务）。
 * 仅打点不展示：动态注入 counter.js，脚本加载后由其 JSONP 请求携带 Referer 完成 PV/UV 记录，
 * 页面上不渲染任何统计数字。
 *
 * - 仅生产构建默认启用；本地调试可用 `VITE_COUNTER_ENABLE=true` 强制开启。
 * - 可通过 `VITE_COUNTER_BASE` 覆盖统计服务地址（默认 https://counter.booling.cn）。
 */
const COUNTER_BASE = (import.meta.env.VITE_COUNTER_BASE || 'https://counter.booling.cn').replace(
  /\/+$/,
  ''
);

const SCRIPT_ID = 'gitatlas-counter';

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
  const enabled = import.meta.env.PROD || import.meta.env.VITE_COUNTER_ENABLE === 'true';
  if (!enabled) return;
  if (document.readyState === 'complete') {
    injectCounterScript();
  } else {
    window.addEventListener('load', injectCounterScript, { once: true });
  }
}
