import type { LevelDefinition } from '../../schema';

const challenge: LevelDefinition = {
  id: 'ch-squash-pr',
  chapterId: 'challenges-builtin',
  order: 2,
  title: '发 PR 前整理杂乱 WIP 提交',
  subtitle: '用交互式变基剔除调试提交并压合历史，变基到最新 origin/main 后推送特性分支',
  optimalSteps: 3,
  hasRemote: true,
  setupSteps: [],
  setupShellSteps: [
    { type: 'origin-shell', cmd: 'echo "// main release prep" >> README.md' },
    { type: 'origin-shell', cmd: 'git add README.md' },
    { type: 'origin-shell', cmd: 'git commit -m "chore: release prep"' },
    { type: 'lock-origin-branch', branch: 'main' },
    'git switch -c feat/search',
    'echo "export function search(q: string) { return q.trim(); }" > src/search.ts',
    'git add src/search.ts',
    'git commit -m "feat: search core"',
    'echo "console.log(\\"DEBUG_ONLY\\");" > src/debug.ts',
    'git add src/debug.ts',
    'git commit -m "debug: temporary log"',
    'echo "// handle empty query" >> src/search.ts',
    'git add src/search.ts',
    'git commit -m "fix: trim empty query"',
  ],
  goalSteps: [
    'git fetch',
    {
      type: 'interactive-rebase',
      onto: 'o/main',
      instructions: [
        { commitId: 'C3', action: 'pick' },
        { commitId: 'C4', action: 'drop' },
        { commitId: 'C5', action: 'squash', message: 'feat: search with empty query guard' },
      ],
    },
    'git push origin feat/search',
  ],
  solutionSteps: [
    'git fetch',
    {
      type: 'interactive-rebase',
      onto: 'o/main',
      instructions: [
        { commitId: 'C3', action: 'pick' },
        { commitId: 'C4', action: 'drop' },
        { commitId: 'C5', action: 'squash', message: 'feat: search with empty query guard' },
      ],
    },
    'git push origin feat/search',
  ],
  compareOptions: {
    compareHead: true,
    compareRemote: true,
    requireCleanWorkingTree: true,
    requiredExecutedSubcommands: ['rebase', 'push'],
    expectedOriginFiles: {
      'feat/search': {
        'src/search.ts': { includes: ['search', 'handle empty query'] },
        'README.md': { includes: ['main release prep'] },
      },
    },
    forbiddenOriginFiles: {
      'feat/search': ['src/debug.ts'],
    },
    topologyMode: 'linear-only',
  },
  challenge: {
    difficulty: 'intermediate',
    tags: ['history', 'remote'],
    source: 'builtin',
    author: { name: 'GitAtlas Team', github: 'gitatlas' },
  },
  introSlides: [
    {
      title: '给 Code Reviewer 一份清爽的提交历史',
      body: '你在 feat/search 分支上开发了搜索功能，但中间混进了一个临时调试提交（新增了 src/debug.ts），同时受保护的 origin/main 也推进了新提交。先 git fetch 拉取最新远端，再用 git rebase -i o/main 丢弃调试提交并整理历史，最后推送 feat/search！',
      commandExample: 'git fetch && git rebase -i o/main',
      note: '目标：将整理干净且基于最新 origin/main 的 feat/search 推送到远程，确保远端不包含 src/debug.ts。',
    },
  ],
  hints: [
    '先运行 git fetch 把远端最新的 origin/main（C2）同步到本地追踪分支 o/main。',
    '运行 git rebase -i o/main，在可视化面板中将 debug 提交（C4）设为 drop，保留或压合 C3 与 C5。',
    '变基完成后运行 git push origin feat/search 将特性分支推送至远端。',
  ],
  i18n: {
    en: {
      title: 'Polish Messy WIP Commits Before PR',
      subtitle: 'Drop debug commits via interactive rebase onto latest origin/main and push feat/search',
      introSlides: [
        {
          title: 'Give Reviewers a Clean Commit History',
          body: 'Your feat/search branch includes a stray debug commit (adding src/debug.ts), while protected origin/main has moved ahead. Fetch origin, run git rebase -i o/main to drop the debug commit and tidy your history, then push feat/search!',
          commandExample: 'git fetch && git rebase -i o/main',
          note: 'Goal: Push a clean, linear feat/search based on latest origin/main with no src/debug.ts.',
        },
      ],
      hints: [
        'Run git fetch first so o/main reflects the latest commit (C2) on origin/main.',
        'Run git rebase -i o/main, mark the debug commit (C4) as drop, and keep/squash C3 and C5.',
        'Push your polished feature branch with git push origin feat/search.',
      ],
    },
  },
};

export default challenge;
