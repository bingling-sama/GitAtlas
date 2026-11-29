import type { LevelDefinition } from '../../schema';

const challenge: LevelDefinition = {
  id: 'ch-dirty-push',
  chapterId: 'challenges-builtin',
  order: 1,
  title: '上线前的脏工作区大扫除',
  subtitle: '剔除误暂存的密钥与调试文件、还原误改文档，与远端同步后干净推送',
  optimalSteps: 5,
  hasRemote: true,
  setupSteps: [],
  setupShellSteps: [
    { type: 'origin-shell', cmd: 'echo "// teammate perf fix" >> src/dag.ts' },
    { type: 'origin-shell', cmd: 'git add src/dag.ts' },
    { type: 'origin-shell', cmd: 'git commit -m "perf: optimize dag lookup"' },
    'echo "export function verifyToken(t: string) { return t.length > 0; }" > src/auth.ts',
    'echo "CORRUPTED_DRAFT" >> README.md',
    'echo "API_SECRET=super-secret-key" > .env.local',
    'echo "debug trace 123" > debug.log',
    'git add src/auth.ts .env.local',
  ],
  goalSteps: [
    'git restore --staged .env.local',
    'git restore README.md',
    'git commit -m "feat: add auth token check"',
    'git pull --rebase',
    'git push',
  ],
  solutionSteps: [
    'git restore --staged .env.local',
    'git restore README.md',
    'git commit -m "feat: add auth token check"',
    'git pull --rebase',
    'git push',
  ],
  compareOptions: {
    compareHead: true,
    compareRemote: true,
    requireCleanWorkingTree: true,
    expectedOriginFiles: {
      main: {
        'src/auth.ts': { includes: ['verifyToken'] },
        'src/dag.ts': { includes: ['teammate perf fix'] },
        'README.md': { excludes: ['CORRUPTED_DRAFT'] },
      },
    },
    forbiddenOriginFiles: {
      main: ['.env.local', 'debug.log'],
    },
    topologyMode: 'linear-only',
  },
  challenge: {
    difficulty: 'intermediate',
    tags: ['workspace', 'remote'],
    source: 'builtin',
    author: { name: 'GitAtlas Team', github: 'gitatlas' },
  },
  introSlides: [
    {
      title: '上线前 5 分钟的混乱工作区',
      body: '你写完了 src/auth.ts 的鉴权修复，但手快把敏感文件 .env.local 也 git add 进了暂存区，还顺手在 README.md 里敲进了乱码，目录里也残留了 debug.log。更糟的是，同事刚刚往 origin/main 推了新提交！',
      commandExample: 'git status && git restore --staged .env.local && git restore README.md',
      note: '目标：只提交干净的 src/auth.ts，拉取并线性整合 origin/main 后推送上线，绝不泄露 .env.local 或 debug.log。',
    },
  ],
  hints: [
    '先执行 git status 看清暂存区（.env.local、src/auth.ts）和工作区（README.md、debug.log）状态。',
    '用 git restore --staged .env.local 把密钥撤出暂存区，用 git restore README.md 丢弃文档误改。',
    '提交 src/auth.ts 后执行 git pull --rebase 线性整合同事提交，最后 git push 推送到 origin/main。',
  ],
  i18n: {
    en: {
      title: 'Pre-Release Dirty Workspace Cleanup',
      subtitle: 'Unstage leaked secrets, revert accidental doc edits, sync linearly with origin, and push',
      introSlides: [
        {
          title: 'Five Minutes Before Release',
          body: 'You finished the auth fix in src/auth.ts, but accidentally staged .env.local, scribbled junk into README.md, and left debug.log lying around. Meanwhile a teammate pushed a new commit to origin/main!',
          commandExample: 'git status && git restore --staged .env.local && git restore README.md',
          note: 'Goal: Commit only clean src/auth.ts, integrate origin/main linearly, and push without leaking .env.local or debug.log.',
        },
      ],
      hints: [
        'Run git status first to inspect staged (.env.local, src/auth.ts) and unstaged (README.md, debug.log) files.',
        'Unstage the secret with git restore --staged .env.local and discard README edits with git restore README.md.',
        'Commit src/auth.ts, run git pull --rebase to integrate origin/main linearly, then git push.',
      ],
    },
  },
};

export default challenge;
