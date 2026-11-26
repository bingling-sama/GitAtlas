# GitAtlas — 交互式 Git 分支与仿真终端可视化学习工作台

**GitAtlas** 是一款融合 **Looseleaf 手绘纸本美学** 与 **高仿真暖墨终端（Maple Mono NF CN）** 的纯前端交互式 Git 学习与沙盒演练平台。

它不仅完整实现了本地 / 远程双仓库 DAG 提交图谱引擎，还内置了一套与提交历史深度绑定的**虚拟文件系统（VFS）**、**逐提交文件树快照**、**LCS 行级 Diff 与三路合并冲突状态机**以及 **Unix 仿真 Shell + 内置 `nano` 编辑器**——让你在浏览器里就能像在真实开发机上一样，一边敲命令、改代码、解冲突，一边实时观察右侧方格计算纸上的 Git 提交图谱演变。

---

## 核心特性

### 1. 9 大章节 · 43 个内置关卡 + 自定义关卡编辑器
- **本地篇（CH-01 ~ CH-05，18 关）**：基础提交与分支、分离 `HEAD`、相对引用 `^`/`~`、`reset`/`revert`、`cherry-pick`、可视化 `rebase -i`、Tag 与综合挑战。
- **远程协作篇（CH-06 ~ CH-07，16 关）**：`clone`、`fetch`、`pull`、`pull --rebase`、`push`、远程追踪分支 `o/main`、Refspec、协作冲突与锁定分支。
- **现代扩展篇（CH-08，4 关）**：`git switch`、分支安全删除与现代工作流。
- **工作区与冲突实战篇（CH-09，5 关）**：三区暂存与提交、`git reset --soft/--mixed/--hard`、`git stash` 临时救火、**真实三路合并冲突与 `nano` 手解 Conflict**、`git reflog` 时光救援。
- **自由沙盒 & 自定义关卡**：支持随时切入自由沙盒练习，并可通过「新建 / 导入关卡」创建与导出分享自定义题目。

### 2. 纯前端仿真 Git 内核与虚拟工作站
- **逐提交文件树快照（`CommitNode.tree`）**：每次提交都保存完整文件树；`checkout` / `switch` / `reset` 会真实同步工作区文件，并在未提交改动与目标分支冲突时拦截保护。
- **真实 LCS 行级 Diff 与三路合并**：支持 `git diff`、`git diff --staged`、`git show`、`git log -p` 统一补丁输出；`git merge` 遇到同文件同行冲突时生成真实 `<<<<<<< / ======= / >>>>>>>` 标记并进入 `MERGING` 状态机（支持 `git merge --abort`、未解冲突阻止 `git add`、解完提交生成双亲合并节点）。
- **进阶诊断命令**：内置 `git blame`、`git shortlog`、`git reflog`、`git stash` 与交互式 `git bisect start|bad|good|reset`。
- **Unix Shell 体验**：支持 `&&` / `;` 命令链、`|` 管道、`>` / `>>` 重定向、环境变量 `$BRANCH` / `$HEAD`、自定义 `alias`、`!!` 历史展开、Tab 补全、幽灵建议、`Ctrl+R` 反向历史搜索以及 `neofetch` / `cowsay` / `figlet` / `sl` / `matrix` 终端彩蛋。

### 3. 终端 ↔ 画布双向联动与专业终端渲染
- **Maple Mono NF CN 等宽字体**：优先使用本机 `Maple Mono NF CN`，并自托管按 `unicode-range` 切片的 `Maple Mono CN`（Regular + Bold），中英文 2:1 完美对齐。
- **结构化富文本渲染**：`git diff` / `git show` 自动呈现红/绿/青蓝语义底纹与左侧色条；`git log --graph` 图谱符号与分支标签分色渲染；提示行中的反引号命令渲染为可点击填充的代码胶囊；ASCII Art / Diff / Graph 在窄栏下自动启用局部横向滚动不折坏。
- **双向联动**：点击终端输出中的任意提交 ID（如 `C4`、`C2'`）直接选中并高亮右侧画布节点；在画布选中节点后，左下角节点检查卡会展示该提交的文件改动清单（`M/A/D` 与 `+add/-del`），点击即可在终端运行 `git show <id>`。
- **内置 `nano` 编辑器**：带同步行号槽（gutter）、冲突三区背景高亮（HEAD 绿 / 分隔金 / incoming 橙）与 `Ctrl+S` 保存 / `Esc` 退出。

### 4. 自动进度保存与中英双语
- 所有关卡通关记录、最佳步数、当前关卡状态、自定义关卡、终端历史与双快照撤销栈均自动持久化至浏览器 `localStorage`。
- 顶栏一键切换中文 / English 全站文案与关卡说明。

---

## 快速开始

本项目使用 **pnpm** 管理依赖（要求 Node.js >= 20，pnpm >= 10）：

```bash
# 安装依赖
pnpm install

# 启动本地开发服务器（默认 http://localhost:5173）
pnpm dev

# 运行全量单元测试（Vitest）
pnpm test

# 监听模式运行测试
pnpm test:watch

# 类型检查与生产构建
pnpm build

# 本地预览生产构建产物
pnpm preview
```

---

## 项目目录结构

```text
git-branching/
├── docs/
│   ├── ARCHITECTURE.md          # 系统架构、双状态引擎、Diff/合并算法与画布设计
│   └── TERMINAL_COMMANDS.md     # 完整终端命令、Shell 语法与快捷键参考
├── DESIGN.md                    # Looseleaf 手绘纸本视觉与交互设计规范
├── package.json                 # 依赖与脚本配置（pnpm）
├── pnpm-workspace.yaml          # pnpm v12 构建脚本白名单（esbuild）
├── vite.config.ts               # Vite 6 + Tailwind v4 + 手动分包配置
└── src/
    ├── engine/                  # 纯 TypeScript Git + Shell 内核（零 React 依赖）
    │   ├── types.ts             # WorldState / CommitNode(含 tree) / Output 类型
    │   ├── gitEngine.ts         # 本地 Git DAG 操作与提交快照引擎
    │   ├── remoteEngine.ts      # 远程 origin 仓库与 clone/fetch/pull/push
    │   ├── gitWorkingTree.ts    # 工作区同步、reset 模式、冲突状态机、blame/bisect
    │   ├── diffEngine.ts        # 精确 LCS 行级 Diff 与 3-Way Merge 算法
    │   ├── vfs.ts               # 虚拟文件系统（VFS）、暂存区与 ShellState
    │   ├── shellEngine.ts       # Unix Shell 解析执行器、管道/重定向/彩蛋
    │   ├── parser.ts            # 分词器、引号转义与 Tab 自动补全
    │   ├── refResolver.ts       # HEAD / 分支 / Tag / ^ / ~ 引用解析器
    │   ├── comparator.ts        # DAG 同构校验 + 工作区与冲突态通关校验
    │   └── __tests__/           # 引擎核心单元测试
    ├── layout/                  # DAG 自动拓扑布局引擎
    │   └── dagLayout.ts
    ├── levels/                  # 9 大章节 43 关内置题库与注册表
    │   ├── schema.ts
    │   ├── registry.ts
    │   ├── main/                # CH-01 ~ CH-05 本地篇
    │   ├── remote/              # CH-06 ~ CH-07 远程协作篇
    │   ├── modern/              # CH-08 现代扩展 & CH-09 工作区与冲突实战
    │   └── __tests__/           # 全 43 关自动通关回归测试
    ├── store/                   # Zustand 状态管理与 localStorage 持久化
    │   ├── useWorkspaceStore.ts # 工作区核心状态 + {world, shell} 双快照撤销栈
    │   ├── useProgressStore.ts  # 通关记录与完美步数统计
    │   ├── useCustomLevelsStore.ts
    │   └── useUIStore.ts        # 弹窗、画布选中节点与交互 UI 状态
    ├── components/
    │   ├── terminal/            # AuthenticTerminal / TerminalOutputBlock / TerminalModes
    │   ├── canvas/              # GitCanvas（方格纸 DAG 画布 + 节点文件检查器）与 MiniDagSvg
    │   ├── panels/              # GoalPiP 目标便利贴画中画
    │   ├── modals/              # 关卡地图 / 引导 / 结算印章 / Rebase -i / 关卡编辑器
    │   ├── layout/              # AppShell 顶栏与可拖拽双栏布局
    │   └── ui/                  # Looseleaf 手绘组件库
    ├── lib/ink/                 # Looseleaf 确定性种子 SVG 墨线与纸纹引擎
    ├── i18n/                    # 中英双语词典与关卡翻译
    └── styles/tokens.css        # 色彩、纸张材质与字体 Design Tokens
```

---

## 技术栈

- **框架与语言**：React 19 + TypeScript 5.9 + Vite 6
- **样式与视觉**：Tailwind CSS v4 (`@tailwindcss/vite`) + Looseleaf 手绘墨线组件体系 + Motion (`motion/react`) + Radix UI + `morphicons`
- **字体系统**：`@chinese-fonts/yozai`（手绘 UI 字体）+ `Maple Mono NF CN` / `@chinese-fonts/maple-mono-cn`（终端等宽字体）
- **状态与测试**：Zustand 5 + Vitest 3（9 个测试套件 / 75 项测试全覆盖）

---

## 延伸文档

- [系统架构文档 (docs/ARCHITECTURE.md)](./docs/ARCHITECTURE.md)
- [终端命令与快捷键手册 (docs/TERMINAL_COMMANDS.md)](./docs/TERMINAL_COMMANDS.md)
- [视觉与交互设计规范 (DESIGN.md)](./DESIGN.md)
