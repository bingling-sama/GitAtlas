# DESIGN.md — GitAtlas 视觉与交互设计规范（Looseleaf 手绘纸本风格）

> **设计体系来源**：提炼并直接集成开源组件库 **[Looseleaf (`kevintngo/looseleaf`)](https://github.com/kevintngo/looseleaf)**  
> **核心理念**：**Hand-Drawn Paper Notebook（手绘活页笔记本美学）× Authentic Ink Terminal（墨水终端）**  
> 将冰冷的软件控件还原为书桌上的真实纸品——鼠尾草绿桌垫上铺开的活页方格纸、钢笔手绘描边、孔版印刷（Risograph）微错位套色、便利贴、和纸胶带、荧光笔高亮与印章，同时保留 100% 现代无障碍交互与真实终端效率。

---

## 1. 核心设计原则（提取自 Looseleaf）

1. **物理纸品层级（Desk → Paper Stock → Slip / Sticky Note）**
   - **底层书桌（Desk Mat）**：柔和鼠尾草绿桌垫（`--ll-desk: #a8c8bb` / `--ll-desk-deep: #93b4a7`），作为整体背景与分栏边框基底。
   - **纸张材质分层（Paper Stocks）**：按功能区分不同纸品而非单一纯白——常规活页纸（`--ll-paper: #f8f5ee`）、方格计算纸（`--ll-graph: #f4f7ef`，用于 Git DAG 画布）、便签纸/浮层（`--ll-slip: #fbf8f1`）、索引卡（`--ll-card: #fbf6e9`）、黄色横线便笺（`--ll-pad: #f8f2de`，用于顶栏与侧栏）、牛皮纸（`--ll-kraft: #dcc8a3`）。
2. **种子驱动的手绘墨线引擎（Seeded SVG Ink Engine）**
   - 不依赖生硬的 `1px solid` 工业直线，通过 Looseleaf 的 `<InkProvider>` 与确定性种子（seeded）SVG 墨水配方在真实 DOM 元素背后绘制带自然微抖动（`--ll-wobble: 1`）、笔触粗细变化（`--ll-stroke-fine: 1.7` / `--ll-stroke-brush: 3.2`）的手绘边框。
   - **孔版套色微错位（Risograph Misregistration）**：主色填充相对墨水轮廓偏移 `3.2px ~ 6px`（`--ll-misreg-sm/md/lg`）并采用正片叠底（`--ll-blend: multiply`），呈现真实手工印刷的呼吸感。
3. **文具物理微交互（Stationery Tactility）**
   - **轻倾角（Tilt）**：卡片、便利贴、弹窗落地时自带 `-2deg ~ +2deg` 轻微手放角度，悬停微倾（`--ll-hover-tilt: -0.9deg`），按下下沉 `1px`（`--ll-press-sink: 1px`）。
   - **和纸胶带与印章（Tape & Stamp）**：重要浮层（如 Goal PiP 与弹窗）用半透明和纸胶带（`--ll-tape`）贴在方格纸上；通关结算采用实体红色/绿色手盖印章（`<Stamp>`）。
   - **克制密度支持**：天然支持 `data-density="compact"` 与 `data-density="calm"`（收敛抖动与倾角）以及 `prefers-reduced-motion`。

---

## 2. 官方色彩系统（Looseleaf Design Tokens）

### 2.1 书桌与纸品表面色
| Token | 色值 | 语义与 GitAtlas 用途 |
| :--- | :--- | :--- |
| `--ll-desk` | `#a8c8bb` | 书桌垫底色（整体外框与分栏导轨） |
| `--ll-desk-deep` | `#93b4a7` | 深桌垫色（拖拽导轨激活态） |
| `--ll-paper` | `#f8f5ee` | 标准活页纸（常规卡片、弹窗主体） |
| `--ll-paper-shade` | `#ece6da` | 纸面阴影/次级底色（Muted 区块） |
| `--ll-graph` | `#f4f7ef` | 淡绿方格计算纸（右侧 LOCAL Git DAG 画布） |
| `--ll-pad` | `#f8f2de` | 便笺纸（顶部导航控制栏、抽屉栏头） |
| `--ll-slip` | `#fbf8f1` | 浅纸条（Popover、下拉菜单、节点详情卡） |
| `--ll-card` | `#fbf6e9` | 索引卡片（关卡网格卡片） |
| `--ll-rule-blue` | `#8fb0d4` | 经典笔记本蓝格线（DAG 画布网格与横线） |
| `--ll-rule-red` | `#d9776a` | 笔记本页边红线（左侧装订参考线） |

### 2.2 墨水、铅笔与荧光笔色板
| Token | 色值 | 语义与 GitAtlas 用途 |
| :--- | :--- | :--- |
| `--ll-ink` | `#2a2420` | 主墨水色（深暖棕黑：文字、提交圆点描边、常规父边） |
| `--ll-ink-soft` | `#4a423b` | 柔墨水色（次级文案） |
| `--ll-ink-you` | `#2c4f9e` | 蓝钢笔色（“你的笔迹”：焦点环、链接、远程 `origin` 仓库色系） |
| `--ll-pencil` | `#6b6660` | 铅笔灰（辅助说明、注释） |
| `--ll-pencil-mark` | `#8e887f` | 淡铅笔线（常规细边、孤儿提交虚线） |
| `--ll-marker` | `#df6b3c` | 孔版橘红马克笔（主按钮 Primary、`HEAD` 标识、当前活跃提交） |
| `--ll-hi` | `#f8dc4c` | 亮黄荧光笔（文本高亮 `<Highlight>`、活跃提交外光环、选区） |
| `--ll-green` | `#3b7a4b` | 墨绿钢笔（通关打勾、特性分支、合并副边） |
| `--ll-red` | `#c2412d` | 朱红批改笔（Git 报错、删除分支、锁定分支警示） |
| `--ll-grape` | `#8f6fd6` | 葡萄紫彩笔（远程追踪分支 `o/main`） |
| `--ll-tape` | `rgb(246 244 236 / 0.5)` | 半透明和纸胶带 |

### 2.3 便利贴与分支色板（Sticky Notes & Crayon Accents）
| Token | 色值 | 用途 |
| :--- | :--- | :--- |
| `--ll-sticky-yellow` | `#f7e38a` | 目标树画中画（Goal PiP）便利贴底色 / Tag 标签 |
| `--ll-sticky-green` | `#cfe6a8` | 分支标签色 #1 / 通关成功状态便利贴 |
| `--ll-sticky-blue` | `#bcd8f0` | 分支标签色 #2 / 远程 `origin` 标签底色 |
| `--ll-sticky-orange` | `#f7c08e` | 分支标签色 #3 / 提示高亮 |
| `--ll-sticky-pink` | `#f6b8b0` | 分支标签色 #4 / 锁定保护分支警示 |

### 2.4 墨水终端专用扩展色（Authentic Ink-Slate Terminal）
为了让左侧高仿真终端在纸本世界里既保持真实深色 TTY 沉浸感、又不产生冰冷工业黑的割裂感，终端屏幕采用**暖深墨黑板色 + 极淡暖炭径向光晕**，与右侧纸面和谐呼应：
- `--term-bg`: `#1c1815`（深暖墨汁黑，源自 `--ll-wet-ink-from` 与 `--ll-ink` 的加深调色）
- `--term-header`: `#26201c`（暖炭木纹页眉条）
- `--term-border`: `#3a322b`（暖棕分隔线）
- `--term-fg`: `#f4efe6`（Looseleaf 活页纸米白输出字）
- `--term-prompt-user`: `#86c993`（柔草绿路径）
- `--term-prompt-branch`: `#f2885c`（暖橘马克笔分支名）
- `--term-prompt-detached`: `#f8dc4c`（荧光黄分离 HEAD）
- `--term-cursor`: `#df6b3c`（马克笔橘红平滑呼吸方块光标，输入时常亮且零位移）
- `--term-selection`: `rgba(223, 107, 60, 0.42)` + `--term-selection-fg: #fffdf6`（高对比暖橙选区）

---

## 3. 字体与排版规范

- **全站手绘 UI 字体（Yozai 悠哉字体）**：
  - 来源：[lxgw/yozai-font](https://github.com/lxgw/yozai-font)（通过 `@chinese-fonts/yozai` 本地分片引入 `Regular 400` 与 `Bold 700` 双字重）
  - `--font-hand` / `--font-script` / `--font-type` / `--font-sans`: `"Yozai", "Kevin Sans Hand", "Kevin Sans", cursive, sans-serif`（标题、按钮、关卡卡片、便利贴、教学引导统一呈现轻松灵动的手写笔记笔迹，与 Looseleaf 手绘纸本风格浑然一体）
- **终端与代码等宽字体（Maple Mono NF CN）**：
  - 来源：[subframe7536/maple-font](https://github.com/subframe7536/maple-font)（优先调用本机 `Maple Mono NF CN`，并通过 `@chinese-fonts/maple-mono-cn` 本地自托管 `Regular 400` 与 `Bold 700` 分片回退）
  - `--font-mono`: `"Maple Mono NF CN", "Maple Mono CN", ui-monospace, "SF Mono", Menlo, Consolas, "PingFang SC", "Noto Sans SC", monospace`（中英文严格 2:1 等宽对齐，圆润编程字形与 Powerline/Nerd Font 图标兼具）。

---

## 4. 组件库直接集成策略（`@looseleaf` Registry）

本项目通过 `components.json` 直接接入官方 Looseleaf shadcn registry：
```json
{
  "registries": {
    "@looseleaf": "https://kevintngo.github.io/looseleaf/r/{name}.json"
  }
}
```

### 核心复用映射表
| GitAtlas 界面模块 | 使用的真实 Looseleaf 组件 / 机制 | 视觉呈现 |
| :--- | :--- | :--- |
| **全局手绘引擎** | `<InkProvider>`（来自 `@looseleaf/ink`） | 驱动所有组件的手绘描边、种子抖动、纸纹与 Kevin Sans 字体加载 |
| **顶栏按钮与操作** | `<Button>`、`variant="default" / "outline" / "secondary" / "ghost"` | 孔版橘红主按钮 + 手绘钢笔描边次按钮 + 微倾悬停与 1px 下沉 |
| **关卡与分支徽章** | `<Badge>`、`<Kbd>`、`<Highlight>` | 手绘框徽章、键盘按键胶囊、荧光笔划重点 |
| **目标树画中画 (Goal PiP)** | `<Paper stock="slip" tape="top">` / `<StickyNote>` | 像一张用和纸胶带贴在方格纸右上角的真实目标便签 |
| **关卡地图 / 引导 / 构建器 / Rebase** | `<Dialog>`（带 `tape="both"`）、`<Tabs>`、`<Card>`、`<Input>`、`<Textarea>` | 像一页轻落在书桌上的活页纸弹窗，自带纸边阴影与胶带 |
| **通关结算勋章** | `<Stamp>`（红/绿手盖印章）+ `<Callout>` | 通关瞬间盖下「PERFECT PAR」或「CLEARED」实体纸本印章 |
| **左侧仿真终端** | 暖深墨黑板 TTY 屏幕 + 和纸贴边顶栏 + Maple Mono NF CN | 行内流式提示符、零位移方块光标、Diff 语义底纹、Graph 分色、内置 `nano` 冲突高亮与可点击提交 ID |
| **右侧 Git DAG 方格纸画布** | 方格计算纸底纹（`--ll-graph` + `--ll-rule-blue`）+ 钢笔墨水圆点 + 荧光黄 `HEAD` 光圈 + 蓝钢笔 `origin` 双页纸 | 左页本地计算纸、右页远程蓝线纸，中间折页虚线与传书飞箭 |

---

## 5. 动效物理规范（Looseleaf Motion Spec）

- **纸张落桌与回弹**：`--ll-ease-settle: cubic-bezier(0.2, 0.9, 0.25, 1.12)`
- **印章与节点弹出**：`--ll-ease-pop: cubic-bezier(0.2, 0.9, 0.3, 1.15)` / Motion 弹簧 `stiffness: 380, damping: 28, mass: 0.85`
- **无障碍动效**：严格尊重系统 `prefers-reduced-motion` 及 Looseleaf `data-motion="reduced"` 属性。

---

## 6. 暗色模式规范（Midnight Desk · 深夜台灯书桌）

- **设计隐喻**：将白天鼠尾草绿桌垫 + 米白活页纸自然切换为「深夜书桌」——深墨松绿桌垫（`--ll-desk: #151a18`）、暖炭黑卡纸（`--ll-paper: #23201d`）、深墨绿方格计算纸（`--ll-graph: #1a201d`）、深蓝工程图纸远程画布（`--dag-remote-bg: #18202b`）与暖米白银墨文字（`--ll-ink: #ebe4d8`）。
- **孔版套色与材质校准**：暗色下自动将 `--ll-blend` 从 `multiply` 切换为 `normal` 避免彩色套印发黑，并收敛纸纹噪点强度；左侧终端（`--term-bg: #12100e`）保持独立 `color-scheme: dark` 且比右侧暗色计算纸深一阶，分栏层次清晰。
- **防闪烁与跟随系统**：通过 `<meta name="color-scheme" content="light dark">` + 首帧内联脚本零 FOUC 启动，支持顶栏一键切换（恢复至系统同向时自动移除覆盖并恢复跟随 OS），并同步多标签页状态。
