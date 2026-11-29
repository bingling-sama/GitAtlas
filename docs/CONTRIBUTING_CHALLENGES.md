# 贡献 GitAtlas 实战挑战关卡指南（Contributing Challenges）

欢迎向 **GitAtlas** 贡献真实世界中的 Git 工作区整理、分支协作、冲突解决与事故救援挑战！

GitAtlas 采用**单文件自发现架构**：你只需要在 `src/levels/challenges/community/` 目录下新增 **1 个 `.ts` 文件**，无需修改 `registry.ts`、`levelsEn.ts` 或任何共享文件，天然零合并冲突，CI 会自动完成全量通关校验。

---

## 1. 快速开始（3 步提交你的挑战）

### 方法 A：使用脚手架命令（推荐）
```bash
pnpm challenge:new fix-leaked-env --author your-github --difficulty hard --remote
```
脚本会自动生成 `src/levels/challenges/community/ch-fix-leaked-env.ts` 模板文件。

### 方法 B：使用网页内「关卡构建器」导出
打开 GitAtlas → 关卡地图 → **新建 / 导入关卡** → 填写初始/目标命令并实时预览拓扑 → 点击顶栏 **「导出挑战 PR (.ts)」**，将生成的代码保存到 `src/levels/challenges/community/ch-<slug>.ts`。

### 本地验证
编辑完成后，运行全量测试与生产构建检查：
```bash
pnpm challenge:test
pnpm test && pnpm build
```

---

## 2. 挑战文件规范与自动门禁要求

CI 会在 PR 中自动运行 [challenges.test.ts](../src/levels/__tests__/challenges.test.ts)，必须满足以下要求：

1. **命名规范**：
   - 文件路径：`src/levels/challenges/community/ch-<slug>.ts`
   - `id` 必须匹配 `/^ch-[a-z0-9-]+$/` 且全局唯一。
2. **元数据完整**：
   - `challenge.difficulty`：`'intermediate' | 'hard' | 'expert'`
   - `challenge.tags`：1–3 个标签，可选 `'workspace' | 'remote' | 'conflict' | 'history' | 'rescue'`
   - `challenge.source`：`'community'`
   - `challenge.author`：`{ name: '你的昵称', github: 'your-github-handle' }`
3. **中英双语内联**：
   - 顶层填写中文 `title` / `subtitle` / `introSlides` / `hints`；
   - 在 `i18n.en` 中内联填写对应英文翻译（`introSlides` 页数需与中文一致）。
4. **纯数据声明**：
   - 仅 `import type { LevelDefinition } from '../../schema'`，不得引入 React、DOM 或第三方依赖。
5. **自动化可解性**：
   - 初始状态执行 `compareWorlds()` 必须为 **未通关（`false`）**；
   - 执行 `solutionSteps` 不能报错，且执行后 `compareWorlds()` 必须为 **通关（`true`）**。

---

## 3. 常用出题配方（Recipes）

### 3.1 构造「脏工作区 + 误暂存 + 远端领先」
在 `setupShellSteps` 中可以混合普通 Shell 命令与 `{ type: 'origin-shell', cmd }`：
```ts
hasRemote: true,
setupSteps: [],
setupShellSteps: [
  { type: 'origin-shell', cmd: 'echo "// teammate update" >> src/dag.ts' },
  { type: 'origin-shell', cmd: 'git add src/dag.ts' },
  { type: 'origin-shell', cmd: 'git commit -m "chore: teammate update"' },
  'echo "export const fix = true;" > src/fix.ts',
  'echo "SECRET=123" > .env.local',
  'git add src/fix.ts .env.local',
],
```

### 3.2 保护远程分支（禁止直接 push main）
```ts
{ type: 'lock-origin-branch', branch: 'main' }
```

### 3.3 在 `solutionSteps` 中使用交互式变基
```ts
{
  type: 'interactive-rebase',
  onto: 'o/main',
  instructions: [
    { commitId: 'C3', action: 'pick' },
    { commitId: 'C4', action: 'drop' },
    { commitId: 'C5', action: 'squash', message: 'feat: clean commit' },
  ],
}
```

### 3.4 面向真实工程的 `compareOptions` 验收组合
```ts
compareOptions: {
  compareHead: true,
  compareRemote: true,
  requireNoConflicts: true,
  requireCleanWorkingTree: true,
  requireEmptyStash: true,
  expectedOriginFiles: {
    main: {
      'src/fix.ts': { includes: ['fix'], excludes: ['<<<<<<<'] },
    },
  },
  forbiddenOriginFiles: {
    main: ['.env.local', 'debug.log'],
  },
  // 'exact'（默认严格拓扑同构）| 'linear-only'（允许不同命令路径但要求线性历史）| 'skip'（开放解法，按文件与分支验收）
  topologyMode: 'linear-only',
}
```

参考内置标杆示例：[src/levels/challenges/builtin/](../src/levels/challenges/builtin/)。
