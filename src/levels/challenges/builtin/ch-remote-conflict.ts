import type { LevelDefinition } from '../../schema';

const challenge: LevelDefinition = {
  id: 'ch-remote-conflict',
  chapterId: 'challenges-builtin',
  order: 3,
  title: '双线冲突：半成品现场 × 远程撞车',
  subtitle: '先 stash 保护工作区半成品，拉取并手解真实远程冲突后恢复现场并推送',
  optimalSteps: 8,
  hasRemote: true,
  setupSteps: [],
  setupShellSteps: [
    {
      type: 'origin-shell',
      cmd: 'echo "export const API_URL = \\"https://api.prod.gitatlas.dev\\";" > src/config.ts',
    },
    { type: 'origin-shell', cmd: 'git add src/config.ts' },
    { type: 'origin-shell', cmd: 'git commit -m "ops: switch to prod api"' },
    'echo "export const API_URL = \\"https://api.staging.gitatlas.dev\\";" > src/config.ts',
    'git add src/config.ts',
    'git commit -m "feat: staging api endpoint"',
    'echo "// release notes draft" >> src/app.ts',
  ],
  goalSteps: [
    'git stash',
    'git fetch',
    'git merge o/main',
    'echo "export const API_URL = \\"https://api.prod.gitatlas.dev\\";" > src/config.ts',
    'git add src/config.ts',
    'git commit -m "merge: adopt prod api url"',
    'git stash pop',
    'git add src/app.ts',
    'git commit -m "docs: add release notes"',
    'git push',
  ],
  solutionSteps: [
    'git stash',
    'git fetch',
    'git merge o/main',
    'echo "export const API_URL = \\"https://api.prod.gitatlas.dev\\";" > src/config.ts',
    'git add src/config.ts',
    'git commit -m "merge: adopt prod api url"',
    'git stash pop',
    'git add src/app.ts',
    'git commit -m "docs: add release notes"',
    'git push',
  ],
  compareOptions: {
    compareHead: true,
    compareRemote: true,
    requireNoConflicts: true,
    requireCleanWorkingTree: true,
    requireEmptyStash: true,
    expectedOriginFiles: {
      main: {
        'src/config.ts': {
          includes: ['api.prod.gitatlas.dev'],
          excludes: ['<<<<<<<', '=======', '>>>>>>>'],
        },
        'src/app.ts': {
          includes: ['release notes draft'],
        },
      },
    },
    topologyMode: 'skip',
  },
  challenge: {
    difficulty: 'hard',
    tags: ['workspace', 'conflict', 'remote'],
    source: 'builtin',
    author: { name: 'GitAtlas Team', github: 'gitatlas' },
  },
  introSlides: [
    {
      title: '远程撞车时，工作区还有未提交的改动',
      body: '你本地提交了 src/config.ts（指向 staging），同时工作区里还在改 src/app.ts；此时同事已向 origin/main 推送了指向生产环境（api.prod.gitatlas.dev）的 src/config.ts。先用 git stash 收好半成品，再拉取合并并解决冲突（保留生产地址），最后恢复 stash 提交并推送！',
      commandExample: 'git stash && git fetch && git merge o/main',
      note: '目标：解决 src/config.ts 冲突保留 api.prod.gitatlas.dev、恢复并提交 stash 中的 src/app.ts 改动，全部推送至 origin/main。',
    },
  ],
  hints: [
    '第 1 步：先执行 git stash 把未提交的 src/app.ts 改动安全收起。',
    '第 2 步：执行 git fetch && git merge o/main 触发冲突，用 nano src/config.ts 保留 api.prod.gitatlas.dev 并删掉冲突标记，随后 git add src/config.ts && git commit。',
    '第 3 步：执行 git stash pop 恢复 src/app.ts，git add src/app.ts && git commit，最后 git push！',
  ],
  i18n: {
    en: {
      title: 'Two-Front Collision: Dirty Tree × Remote Conflict',
      subtitle: 'Stash half-finished work, resolve a real remote merge conflict, restore stash, and push',
      introSlides: [
        {
          title: 'Remote Conflict While Your Tree Is Dirty',
          body: 'You committed a staging URL in src/config.ts and have uncommitted edits in src/app.ts, while a teammate pushed the production URL (api.prod.gitatlas.dev) to origin/main. Stash your draft, fetch & merge, resolve the conflict keeping the prod URL, pop your stash, commit, and push!',
          commandExample: 'git stash && git fetch && git merge o/main',
          note: 'Goal: Resolve src/config.ts keeping api.prod.gitatlas.dev, pop & commit src/app.ts, and push everything to origin/main.',
        },
      ],
      hints: [
        'Step 1: Run git stash to safely shelter your uncommitted src/app.ts edits.',
        'Step 2: Run git fetch && git merge o/main, edit src/config.ts with nano to keep api.prod.gitatlas.dev without conflict markers, then git add src/config.ts && git commit.',
        'Step 3: Run git stash pop, commit src/app.ts, and run git push!',
      ],
    },
  },
};

export default challenge;
