# AGENTS.md — GitAtlas 开发与协作规范

本文件为在 **GitAtlas** 仓库中工作的 AI Agent 与开发者提供统一的工程约束、产品偏好、视觉规范与验收标准。修改代码或新增功能前，请先遵循本文档中的硬性约束；详细架构与视觉 Token 请分别查阅 `docs/ARCHITECTURE.md`、`docs/TERMINAL_COMMANDS.md` 与 `DESIGN.md`。

---

## 1. 项目概览

- **项目定位**：基于现代前端技术栈重写并超越 [Learn Git Branching](https://learngitbranching.js.org/) 的**纯前端交互式 Git 学习与仿真终端演练工作台**。
- **核心特色**：
  - 保留并扩展原版循序渐进的关卡体系（本地篇 / 远程篇 / 现代扩展篇 / 工作区与冲突实战篇 + 自由沙盒 + 自定义关卡构建器）。
  - 左侧不仅是 Git 模拟器，而是具备更高可玩性的**仿真 Unix Shell + 虚拟文件系统（VFS）+ 真实 LCS Diff / 三路合并冲突 + 内置 `nano` 编辑器**，并与右侧 DAG 提交图谱双向联动。
- **线上地址**：`https://git-atlas.booling.cn/`（Cloudflare Workers 静态资产托管，配置见 `wrangler.toml`）。

---

## 2. 技术栈与包管理

- **核心技术栈**：React 19 + TypeScript（严格模式）+ Vite 6 + Tailwind CSS v4 + Motion (`motion/react`) + Zustand 5 + Radix UI + Vitest 3。
- **包管理器**：**仅使用 `pnpm`**（已在 `package.json` 声明 `packageManager: pnpm@12.4.1`，禁止使用 `npm` 或 `yarn` 安装依赖或生成对应 lockfile）。
- **常用命令**：
  ```bash
  pnpm dev        # 本地开发服务器
  pnpm test       # 运行全量 Vitest 单元测试（含全部关卡自动通关回归）
  pnpm build      # 执行 tsc -b 类型检查 + vite build 生产构建
  pnpm preview    # 本地预览 dist 产物
  pnpm cf:deploy  # 构建并部署至 Cloudflare Workers 线上环境
  ```

---

## 3. 架构分层与代码组织

```text
src/
├── engine/      # 纯 TypeScript Git + Shell 内核（严禁引入 React / DOM 依赖）
├── layout/      # DAG 自动拓扑布局算法（纯数学计算，含单元测试）
├── levels/      # 声明式关卡配置与注册表（每关必须提供可被 Vitest 验证的 solutionSteps）
├── store/       # Zustand 状态管理与 localStorage 自动持久化
├── components/  # UI 渲染层（layout / terminal / canvas / panels / modals / ui）
├── lib/ink/     # Looseleaf 确定性种子手绘墨线与纸纹引擎
├── i18n/        # 中英双语词典与关卡翻译
└── styles/      # Design Tokens 与异步字体加载样式
```

### 架构硬性约束
1. **`src/engine/` 零 DOM 耦合**：所有 Git / Shell / VFS / Diff / Comparator 逻辑保持纯函数与不可变状态返回，确保可在 Node 环境下的 Vitest 中毫秒级全量回归。
2. **关卡必配自动化验证**：新增或修改任何关卡时，必须提供完整的 `setupSteps` / `goalSteps` / `solutionSteps`，并确保 `pnpm test` 中的关卡回归测试 100% 通过。
3. **进度与状态持久化**：关卡进度、最佳步数、当前关卡状态、终端历史、双快照撤销栈（`{ world, shell }`）及用户布局偏好（分栏宽度、目标面板停靠/悬浮状态等）均需持久化到 `localStorage`，刷新后不得丢失进度或重置回第一关。

---

## 4. 视觉设计与主题规范

一切视觉实现以 `DESIGN.md` 为准，核心不可违背规则如下：

- **设计体系**：遵循开源组件库 **[Looseleaf](https://github.com/kevintngo/looseleaf)** 的手绘活页笔记本美学（书桌垫 → 纸品分层 → 便签/胶带/印章 + 确定性种子 SVG 墨线），复用 `src/components/ui/` 中的 Looseleaf 组件。
- **字体体系**：
  - **UI 字体**：`Yozai`（[lxgw/yozai-font](https://github.com/lxgw/yozai-font)），禁止随意替换为系统默认无衬线或通用圆体。
  - **终端与代码等宽字体**：`Maple Mono NF CN`（优先本机，本地自托管 `@chinese-fonts/maple-mono-cn` 分片回退）。
- **图标与品牌**：
  - 优先使用 **`morphicons`**（`src/components/ui/morph-icon.tsx`）呈现丰富的图标微动效。
  - 品牌 Logo 保持方格纸 + 手绘风格的既有定稿（`src/components/ui/gitatlas-logo.tsx` / `public/favicon.svg`）。
- **暗色模式（Midnight Desk）**：
  - 所有新增组件与 SVG 元素必须通过语义 CSS Variables 同时适配浅色与暗色模式，禁止硬编码在暗色下不可读的浅色/深色值。
  - 保持 `<meta name="color-scheme" content="light dark">` 与首帧内联脚本的零 FOUC 机制。

---

## 5. 桌面端布局与 UX 不可违背原则

1. **主工作区分栏**：固定采用 **左侧交互终端 + 右侧 DAG 画布** 水平分栏，中间配备可拖拽调节宽度的分隔条（支持边界限制、双击复位与宽度持久化）。
2. **精简去重，拒绝冗余控件**：不要在页面上保留功能重复的按钮（例如目标树贴图已在画布区域常驻收起/展开控制，Header 中不放置重复的 Target 开关）。
3. **目标提交树（GoalPiP / Target）窗口体验**：
   - 采用类似 VS Code 的窗口管理：默认**悬浮**，支持拖拽到顶部/底部**停靠**（停靠高度需充足，不压扁内容），并记忆用户状态。
   - 保留独立**全屏/放大按钮**（点击全屏不得误触发停靠）；放大后的目标树弹窗**必须支持滚轮缩放、拖拽平移与一键居中**，确保复杂目标树清晰可读。
   - 收起目标面板时直接**收缩到右上角按钮**，展开时**原地展开**；悬浮与停靠切换、弹窗 resize 均需具备平滑过渡动画。
   - 弹窗与浮层的层级（`z-index`）不得被分栏分割线或画布容器遮挡/裁切。
4. **DAG 画布与双仓动画**：
   - `Fit`（自适应居中）计算必须精确匹配 SVG 坐标系与 `transformOrigin`，不得出现偏移出画布或裁切。
   - 远程双画布间的推送/拉取（`push` / `fetch`）跨画布动画必须位于不会被单侧 `overflow-hidden` 裁切的层级，确保动画完整跨越本地与远程画布。
5. **终端交互与可玩性**：
   - 持续保持高仿真终端体验（语法着色、Tab 补全、幽灵建议、`Ctrl+R` 反向搜索、光标零位移、Diff/Graph 结构化着色与窄栏局部横向滚动、点击提交 ID 联动画布）。
   - 保留终端内置 `next` / `prev` 命令，支持纯键盘切换前后关卡。
   - 关闭关卡引导弹窗后，**自动聚焦（focus）左侧终端输入框**。
6. **直觉一致性与动效克制**：
   - `git rebase -i` 交互式面板中的提交顺序必须与右侧 DAG 图的视觉方向保持一致，任何交互均需避免反直觉设计。
   - 点击 Header 章节列表打开关卡地图（`LevelMapModal`）时，必须**自动切换至当前关卡所属 Tab 并滚动定位到当前关卡**。
   - 通关弹窗（`VictoryModal`）必须适当 **delay**，等待 DAG 最终动效播放完毕后再弹出。
   - 严禁出现 Tab 切换闪烁、弹窗切换后大面积留白或意外横向滚动条、以及手绘描边/纸纹重渲染抖动。

---

## 6. 移动端与软键盘适配规范

- **上下分栏**：移动端采用 **上半部分 DAG 画布 + 下半部分模拟终端** 的纵向布局。
- **虚拟键盘联动**：唤起输入法时，通过 `visualViewport` 精确适配视口高度，保持 DAG 画布**紧凑显示（约占剩余高度 35%）**，确保敲命令时仍能实时观察 DAG 变化。
- **远程与目标精简**：
  - 远程关卡默认单仓视图，左上角提供 `Local / Origin / 双栏` 切换胶囊。
  - 右上角仅保留紧凑「目标」胶囊，点击弹出底部抽屉查看目标树与提示。
- **移动端终端辅助栏**：紧贴键盘上方提供终端功能键（`Tab` / `↑` / `↓` / `^C` / 收起键盘）及常用 Git 快捷命令与符号（`^` / `~` / `-` 等）。

---

## 7. i18n、性能、SEO 与 Agentic Browsing 标准

- **严格中英双语（`src/i18n/`）**：
  - 新增任何用户可见文案必须同步补全 `zh` 与 `en` 词典，并保证 `i18n.test.ts` 通过。
  - **中文模式下严禁混入未翻译的英文提示或标签**（Git 命令、分支名、提交 ID 等专有代码标识除外）。
- **性能与 Lighthouse 目标**：
  - 桌面端追求 **Performance / Accessibility / Best Practices / SEO / Agentic Browsing 全满分（100）**，同时兼顾移动端加载速度。
  - **字体无感异步加载**：字体 CSS 不得阻塞首屏渲染；对 `Yozai-Bold` 等字重采用先临时合成加粗、待 `.woff2` 下载就绪后再无缝注入的策略，避免明显的字体跳变（FOUT）。
  - 非首屏重弹窗保持 `React.lazy` 懒加载拆分；避免在渲染/动画路径中引入强制重排（Forced Reflow）；触控目标满足最小可点击尺寸无障碍规范。
- **SEO 与 Agentic Browsing 资产**：维护 `index.html` 的 `<meta name="description">`、`public/robots.txt`、`public/llms.txt` 与 `public/.well-known/ard.json` 的有效性。

---

## 8. 变更验证与部署流程

1. **提交前必跑检查**：每次代码修改完成后，必须在提交前运行并确认全部通过：
   ```bash
   pnpm test && pnpm build
   ```
   （特别注意 `tsc -b` 的严格类型检查，防止 Cloudflare CI 构建失败。）
2. **线上发布纪律**：
   - 涉及性能调优、构建配置改动或较大交互重构时，优先部署至 **Cloudflare 预览分支**（如 `wrangler versions upload` / 预览环境）并用 Lighthouse / 实际页面复测，确认无回退后再推送生产环境。
   - 涉及视觉布局、动效或响应式修改时，需兼顾浅色/暗色模式与桌面/移动端两端表现。
