# GitAtlas

GitAtlas 是一个纯前端的交互式 Git 学习与终端演练工作台，基于 [Learn Git Branching](https://learngitbranching.js.org/) 重制并扩展。

在线地址：**[https://git-atlas.booling.cn/](https://git-atlas.booling.cn/)**

原版聚焦于提交图的分支指针操作。GitAtlas 在此基础上补上了工作区这一层：每个提交都保存真实的文件树快照，终端里跑的是带虚拟文件系统（VFS）和 `nano` 编辑器的仿真 Shell，合并冲突会产生标准的冲突标记，右侧画布则同步画出本地与远端的 DAG 变化。

---

## 核心设计

### 双状态引擎：Git DAG + 虚拟文件系统

整套 Git 与 Shell 内核写在 `src/engine/` 下，纯 TypeScript 实现，不依赖 React、DOM 或后端服务。所有命令都返回不可变状态，支持用 Vitest 直接跑完所有关卡的自动通关回归测试。

每个提交节点都带有 `CommitNode.tree` 快照。切换分支或执行 `reset` 时，工作区文件会跟着同步；若本地未提交改动与目标提交冲突，引擎会拦截操作而不是静默覆盖。差异对比和合并采用真实的行级 LCS 算法与三路合并状态机：`git diff`、`git show`、`git log -p` 输出标准 Unified Diff；`git merge` 遇到同文件同行改动时，会在文件里写入 `<<<<<<< / ======= / >>>>>>>` 标记并进入 `MERGING` 状态，未解完冲突前无法暂存，也随时可以用 `git merge --abort` 撤回。

除了本地仓库，引擎还完整模拟了远程 `origin` 仓库（`clone`、`fetch`、`pull`、`pull --rebase`、`push`、`o/*` 远程追踪分支、Refspec、协作冲突与分支锁定），并内置 `git stash`、`git reflog`、`git blame`、`git shortlog` 和交互式 `git bisect`。

### 仿真终端与内置编辑器

左侧终端支持常见的 Shell 组合语法，包括 `&&`、`;`、`|` 管道、`>` / `>>` 重定向、`$BRANCH` / `$HEAD` 环境变量、自定义 `alias`、`!!` 历史展开，以及 Tab 补全、幽灵建议和 `Ctrl+R` 反向搜索。输出区对 `git diff`、`git show` 和 `git log --graph` 做了结构化着色，窄栏下会自动局部横向滚动，不会折行打乱图谱。

遇到需要改文件或解冲突的关卡，可以直接运行 `nano <file>` 打开内置编辑器。编辑器带同步行号槽和冲突三区背景高亮，按 `Ctrl+S` 保存、`Esc` 退出。

### 画布联动与多端工作台

工作台采用纸本手账风格，支持浅色（Daylight Desk）和暗色（Midnight Desk）两套主题。终端与右侧 DAG 画布双向联动：点终端里的提交 ID（如 `C4`、`C2'`）会选中并高亮画布上对应的节点；反过来点画布节点，可以看到该提交的文件改动清单，点一下就能在终端运行 `git show`。

辅助交互围绕常见痛点展开：目标提交树默认悬浮，可拖拽停靠在顶部或底部，也支持全屏缩放和平移；`git rebase -i` 提供与画布方向一致的拖拽重排面板；侧边速查本支持按命令或关键词检索。布局上，桌面端是可拖拽调宽的左右分栏；移动端自动切为上画布、下终端的纵向布局，软键盘弹起时通过 `visualViewport` 压缩画布高度，并在键盘上方提供常用符号与控制键栏。

### 关卡体系与扩展方式

内置课程共 10 个核心章节、49 关，另加 5 关综合实战挑战：

- **本地篇（CH-01 ~ CH-05，18 关）**：提交与分支、分离 `HEAD`、相对引用 `^`/`~`、`reset`/`revert`、`cherry-pick`、交互式 `rebase -i` 与 Tag。
- **远程协作篇（CH-06 ~ CH-07，16 关）**：`clone`、`fetch`、`pull`、`push`、远程追踪分支、Refspec 与多人协作冲突。
- **现代工作流与实战篇（CH-08 ~ CH-10，15 关）**：`git switch` / `git restore`、`--no-ff` / `--squash`、三区暂存、`reset` 三模式、`stash`、三路合并冲突手解、`reflog` 救援以及 `blame` / `bisect` 定位。
- **综合实战挑战（5 关内置 + 社区 PR）**：覆盖脏工作区推送、锁分支热修、远端冲突等复合场景。挑战目录采用单文件自发现机制，新增关卡只需提交 1 个 `.ts` 文件，具体写法见 [贡献实战挑战指南](./docs/CONTRIBUTING_CHALLENGES.md)。

随时可以切到自由沙盒演练，或者用内置关卡编辑器可视化创建、导入与导出题目。关卡进度、最佳步数、当前现场、终端历史、双快照撤销栈及分栏宽度都会自动存进 `localStorage`，顶栏支持中英双语切换。

---

## 快速开始

环境要求：Node.js >= 20，pnpm >= 10。

```bash
pnpm install      # 安装依赖
pnpm dev          # 启动本地开发服务器（默认 http://localhost:5173）
pnpm test         # 运行全量单元测试（含全部关卡自动通关回归）
pnpm test:watch   # 监听模式运行测试
pnpm build        # 类型检查（tsc -b）与生产构建
pnpm preview      # 本地预览 dist 产物
```

### 访客统计

线上环境接入自建访客统计服务 [bingling-sama/counter](https://github.com/bingling-sama/counter)（Cloudflare Workers + D1、不蒜子兼容）：

- **站点级打点**：页面 `load` 后异步注入 `counter.js` 上报 PV/UV，不影响首屏渲染与 Lighthouse 指标。
- **关卡级浮层**：进入内置/社区挑战关卡时按 `path=/level/<id>` 打点并取回该关全局累计，DAG 画布右下角（移动端左下角）以一行小字显示「⚔ 挑战次数 · 人次」。自由沙盒、关卡编辑器与自建关卡不打点；请求失败或本地开发时不渲染浮层。

| 环境变量 | 说明 |
| --- | --- |
| `VITE_COUNTER_BASE` | 统计服务地址，默认 `https://counter.booling.cn` |
| `VITE_COUNTER_ENABLE` | 设为 `true` 时在本地开发环境强制开启打点 |

---

## 目录结构

```text
GitAtlas/
├── docs/
│   ├── ARCHITECTURE.md            # 系统架构、双状态引擎、Diff/合并算法与画布设计
│   ├── TERMINAL_COMMANDS.md       # 完整终端命令、Shell 语法与快捷键参考
│   └── CONTRIBUTING_CHALLENGES.md # 社区实战挑战关卡贡献指南
├── DESIGN.md                      # 视觉体系、色彩 Token 与交互设计规范
├── scripts/
│   └── new-challenge.mjs          # 新建社区挑战关卡脚手架
├── src/
│   ├── engine/                    # 纯 TypeScript Git + Shell 内核（零 React / DOM 依赖）
│   │   ├── types.ts               # WorldState / CommitNode(含 tree) / 输出类型
│   │   ├── gitEngine.ts           # 本地 Git DAG 操作与提交快照引擎
│   │   ├── remoteEngine.ts        # 远程 origin 仓库与 clone/fetch/pull/push
│   │   ├── gitWorkingTree.ts      # 工作区同步、reset 模式、冲突状态机、blame/bisect
│   │   ├── diffEngine.ts          # 精确 LCS 行级 Diff 与 3-Way Merge 算法
│   │   ├── vfs.ts                 # 虚拟文件系统（VFS）、暂存区与 ShellState
│   │   ├── shellEngine.ts         # Unix Shell 解析执行器、管道/重定向/命令链
│   │   ├── parser.ts              # 分词器、引号转义与 Tab 自动补全
│   │   ├── refResolver.ts         # HEAD / 分支 / Tag / ^ / ~ 引用解析器
│   │   ├── comparator.ts          # DAG 同构校验 + 工作区与冲突态通关校验
│   │   └── __tests__/             # 引擎单元测试
│   ├── layout/                    # DAG 自动拓扑布局算法
│   ├── levels/                    # 10 大核心章节（49 关）+ 综合实战挑战 + 关卡注册表
│   │   ├── main/                  # CH-01 ~ CH-05 本地篇
│   │   ├── remote/                # CH-06 ~ CH-07 远程协作篇
│   │   ├── modern/                # CH-08 ~ CH-10 现代扩展、工作区实战与历史排查
│   │   ├── challenges/            # 内置与社区实战挑战（单文件自发现）
│   │   └── __tests__/             # 全量关卡自动通关回归测试
│   ├── store/                     # 状态管理与 localStorage 自动持久化
│   ├── components/
│   │   ├── terminal/              # 仿真终端、富文本输出与内置编辑器模式
│   │   ├── canvas/                # DAG 提交图谱画布与节点文件检查器
│   │   ├── panels/                # 目标提交树画中画与 Git 速查面板
│   │   ├── modals/                # 关卡地图 / 教学引导 / 通关印章 / Rebase -i / 关卡编辑器
│   │   ├── layout/                # 顶栏与桌面/移动端自适应分栏工作台
│   │   └── ui/                    # 手绘风格基础 UI 组件
│   ├── lib/ink/                   # 确定性种子 SVG 墨线与纸纹渲染引擎
│   ├── i18n/                      # 中英双语词典与关卡翻译
│   └── styles/                    # Design Tokens 与异步字体样式
├── package.json
└── vite.config.ts
```

---

## 延伸文档

- [系统架构文档 (`docs/ARCHITECTURE.md`)](./docs/ARCHITECTURE.md)
- [终端命令与快捷键手册 (`docs/TERMINAL_COMMANDS.md`)](./docs/TERMINAL_COMMANDS.md)
- [贡献实战挑战指南 (`docs/CONTRIBUTING_CHALLENGES.md`)](./docs/CONTRIBUTING_CHALLENGES.md)
- [视觉与交互设计规范 (`DESIGN.md`)](./DESIGN.md)

---

## 灵感来源与开源声明

GitAtlas 的交互式分支教学范式与经典关卡脉络重制自 [Learn Git Branching](https://github.com/pcottle/learnGitBranching)，手绘纸本视觉与确定性墨线实现参考了 [Looseleaf](https://github.com/kevintngo/looseleaf)。

本项目使用的开源软件与字体均遵循其原开源协议：

| 项目 / 库 | 用途 | 开源协议 |
| --- | --- | --- |
| [Learn Git Branching](https://github.com/pcottle/learnGitBranching) | 重制原型与教学灵感来源 | MIT |
| [Looseleaf](https://github.com/kevintngo/looseleaf) | 手绘纸本视觉与墨线组件参考 | MIT |
| [React](https://github.com/facebook/react) / `react-dom` | UI 视图层框架 | MIT |
| [TypeScript](https://github.com/microsoft/TypeScript) | 静态类型系统 | Apache-2.0 |
| [Vite](https://github.com/vitejs/vite) / `@vitejs/plugin-react` | 开发与构建工具 | MIT |
| [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) / `@tailwindcss/vite` | 原子化 CSS 框架 | MIT |
| [Zustand](https://github.com/pmndrs/zustand) | 状态管理与持久化 | MIT |
| [Motion](https://motion.dev/) | UI 过渡与弹簧动效 | MIT |
| [Radix UI](https://github.com/radix-ui/primitives) | 无障碍底层交互组件 | MIT |
| [Lucide](https://github.com/lucide-icons/lucide) | 矢量图标集 | ISC |
| [Morphicons](https://github.com/guillermolg00/morphicons) | 图标形态过渡动效 | MIT |
| [class-variance-authority](https://github.com/joe-bell/cva) | 组件样式变体管理 | Apache-2.0 |
| [clsx](https://github.com/lukeed/clsx) / [tailwind-merge](https://github.com/dcastil/tailwind-merge) / [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css) | 类名拼接、合并与动画工具 | MIT |
| [Vitest](https://github.com/vitest-dev/vitest) | 单元测试与关卡回归测试 | MIT |
| [counter](https://github.com/bingling-sama/counter) | 自建访客统计打点（不蒜子兼容） | MIT |
| [Yozai 字体](https://github.com/lxgw/yozai-font)（`@chinese-fonts/yozai`） | 界面手写体（网页分片包：MIT） | SIL OFL-1.1 |
| [Maple Mono](https://github.com/subframe7536/maple-font)（`@chinese-fonts/maple-mono-cn`） | 终端等宽字体（网页分片包：MIT） | SIL OFL-1.1 |

> 以上第三方项目与字体资源的版权归各自作者及贡献者所有。分发或二次开发时请保留对应协议要求的版权与许可声明（MIT / ISC / Apache-2.0），并遵守 SIL OFL-1.1 关于字体文件不得单独售卖、衍生字体须沿用 OFL 协议的条款。
