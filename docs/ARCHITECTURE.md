# GitAtlas 系统架构文档

本文档说明 GitAtlas 的核心状态建模、纯前端 Git / Shell 内核设计、Diff 与三路合并状态机、可视化画布架构以及关卡校验机制。

---

## 1. 总体分层架构

```mermaid
flowchart LR
  UI["React UI 层\n(AuthenticTerminal / GitCanvas / Modals)"]
  Store["Zustand 状态层\n(useWorkspaceStore / useProgressStore / useUIStore)"]
  Shell["Shell 调度层\n(shellEngine.ts / parser.ts)"]
  WT["工作区与三区桥接层\n(gitWorkingTree.ts / diffEngine.ts / vfs.ts)"]
  DAG["Git DAG 内核层\n(gitEngine.ts / remoteEngine.ts / refResolver.ts)"]
  Check["关卡与校验层\n(registry.ts / comparator.ts)"]

  UI <--> Store
  Store --> Shell
  Shell --> WT
  Shell --> DAG
  WT --> DAG
  Store --> Check
```

**设计原则**：`src/engine/` 下的全部模块均为**纯 TypeScript、零 React / DOM 依赖**，所有状态变更遵循不可变返回（输入旧状态，输出新状态与事件流），因此可以直接在 Vitest 中以毫秒级速度对全部 43 个关卡执行端到端模拟回归。

---

## 2. 双状态模型：`WorldState` × `ShellState`

GitAtlas 将“Git 提交图谱世界”与“本地工作站环境”解耦为两个协同演进的状态结构：

1. **`WorldState`（定义于 `src/engine/types.ts`）**
   - `local: RepoState`：本地仓库的 `commits` 字典、`branches`、`tags`、`head`（分支指针或分离 HEAD）、`nextCommitNum`、`lockedBranches`。
   - `origin?: RepoState`：远程协作关卡中的 `origin` 仓库镜像。
   - **逐提交文件树快照**：每个 `CommitNode` 携带可选的 `tree?: Record<string, string>`，记录该提交时刻仓库内所有文件的路径与内容。
2. **`ShellState`（定义于 `src/engine/vfs.ts`）**
   - `cwd`：当前工作目录（默认 `/`）。
   - `files`：工作区（Working Directory）当前文件树。
   - `stagedFiles`：暂存区（Index / Staging Area）快照。
   - `stashes`：`git stash` 栈（每项保存工作区、暂存区、分支与提交信息）。
   - `reflog`：`HEAD` 移动历史栈（供 `git reflog` 与误删提交救援使用）。
   - `pendingOp?: PendingGitOp`：合并冲突挂起态（记录目标分支、合并基 `baseId`、双方提交 ID 与未解决冲突文件列表）。
   - `bisect?: BisectState`：`git bisect` 二分排错会话状态。
   - `env` / `aliases` / `lastExitCode`：Shell 环境变量与别名表。

**双快照撤销栈**：`useWorkspaceStore` 中的 `undoStack` 保存的是 `UndoSnapshot = { world: WorldState; shell: ShellState }`，因此执行 `undo`（或点击顶栏撤销）时会**同时原子回退**右侧 DAG 与左侧工作区文件、暂存区、冲突状态。

---

## 3. 工作区三区同步与 Diff / 3-Way Merge 引擎

### 3.1 精确 LCS 行级 Diff（`src/engine/diffEngine.ts`）
- `diffLines(oldText, newText)` 使用动态规划构建精确最长公共子序列（LCS），输出 `context` / `add` / `del` 编辑脚本。
- `formatUnifiedDiff(path, oldText, newText)` 生成标准 Unified Diff 块（`diff --git`、`---` / `+++`、`@@ -a,b +c,d @@` + 上下文行）。
- `computeTreeDiffSummary(baseTree, targetTree)` 计算两个提交快照间的文件变更列表（`A` / `M` / `D` 及 `+add / -del` 行数统计），同时服务于终端 `git show` 和画布节点检查器。

### 3.2 三路合并与冲突状态机（`diffEngine.ts` + `gitWorkingTree.ts`）
当执行 `git merge <target>` 且双方存在共同祖先 `base` 时：
1. 计算 `baseTree`、`oursTree`（`HEAD`）与 `theirsTree`（目标提交）。
2. 对每个涉及的文件调用 `merge3WayText(base, ours, theirs)`：
   - 仅一方修改 → 自动采纳修改方；
   - 双方修改同一行且内容不同 → 标记冲突并写入标准冲突块：
     ```text
     <<<<<<< HEAD (main)
     ...ours...
     =======
     ...theirs...
     >>>>>>> feat
     ```
3. **存在冲突时**：
   - 将带冲突标记的文件写入工作区 `shell.files`，同时设置 `shell.pendingOp = { kind: 'merge', ... }`；
   - 终端顶栏点亮 `MERGE!` 红色徽章，提示符变为 `~/repo (main)|MERGE* $`；
   - 若用户未清理冲突标记直接执行 `git add`，内核会明确拦截并提示先修复冲突；
   - 若执行 `git merge --abort`，立即还原冲突前的工作区与暂存区并清除 `pendingOp`；
   - 清理标记并 `git add` + `git commit` 后，自动生成双亲合并提交并清除 `pendingOp`。

### 3.3 `checkout` / `switch` / `reset` 的三区行为
- `checkout` / `switch`：计算当前 `HEAD` 与目标提交的 `tree` 差异；若某文件在工作区有未提交改动且在目标提交中也被改动，则阻止切换以防丢代码；安全时同步更新工作区文件与暂存区基线。
- `git reset --soft <ref>`：仅移动 `HEAD` / 当前分支指针，保留暂存区与工作区。
- `git reset --mixed <ref>`（默认）：移动指针并将暂存区重置为目标提交的 `tree`，保留工作区文件。
- `git reset --hard <ref>`：移动指针并将暂存区与工作区同步重置为目标提交的 `tree`。

---

## 4. 终端渲染与交互架构

- **`AuthenticTerminal.tsx`**：
  - 使用单段内联文本流渲染 prompt 与命令行，配合 `splitHighlightedAtCaret()` 对完整输入一次性词法着色后再按光标位置切分，避免光标移入词中时语法高亮断裂。
  - 光标采用 `box-shadow: inset` 保证聚焦/失焦零像素位移，并在输入期间保持常亮。
  - 智能滚动跟踪：仅当新输出到达或用户处于底部附近时自动滚底；用户上翻历史时显示悬浮「`↓ 回到底部`」按钮。
- **`TerminalOutputBlock.tsx`**：
  - 自动将连续的 Diff、Graph、盒绘字符/ASCII Art 行归组为 `overflow-x-auto` 横向滚动容器，防止窄栏折行破坏排版；普通提示文本保持自动换行。
  - 内置 Diff 底纹着色、`git log --graph` 符号与分支标签着色、`git status` 状态前缀高亮、可点击提交 ID（联动选中右侧画布节点）以及可点击反引号代码胶囊。
- **`TerminalModes.tsx`**：
  - `InlineNanoEditor`：内置同步滚动的行号槽（gutter）与冲突三区背景高亮镜像层，支持 `Ctrl+S` 保存到虚拟工作区与 `Esc` / `Ctrl+X` 退出。
  - `MatrixRainOverlay` / `SteamTrainOverlay`：Canvas 与 Motion 驱动的终端彩蛋浮层。

---

## 5. 画布布局、Looseleaf 视觉系统与关卡校验

- **DAG 布局（`src/layout/dagLayout.ts`）**：按拓扑层级与分支轨道计算提交圆点坐标与贝塞尔连线路径，支持本地单页纸与本地/远程双页纸分栏渲染。
- **Looseleaf 手绘引擎（`src/lib/ink/`）**：使用确定性种子（seeded PRNG）在组件背后生成手绘墨线与纸张纹理；已对纹理缓存、`<InkProvider>` 配置稳定化及标签页边框做零闪烁优化。
- **关卡定义与校验（`src/levels/schema.ts`、`src/engine/comparator.ts`）**：
  - 支持 `setupSteps`（DAG 初始态）与 `setupShellSteps`（含真实文件改动/冲突准备的 Shell 初始脚本）。
  - `compareWorlds(actual, goal, options, shell)` 同时支持：
    - 提交图谱结构同构比对（忽略内部时间戳，精确校验父子拓扑、分支指向、`HEAD` 指向与 Tag）；
    - 工作区校验：`requireNoConflicts`、`requireCleanWorkingTree`、`expectedHeadFiles`（按文件包含/排除规则校验最终提交内容）。
- **持久化（`src/store/`）**：通过 Zustand `persist` 中间件将进度、当前关卡工作区、终端日志与自定义关卡持久化到 `localStorage`，并对旧版撤销栈快照提供向后兼容升级。
