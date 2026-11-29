import type { LevelDefinition } from '../../schema';

const challenge: LevelDefinition = {
  id: 'ch-reflog-sync',
  chapterId: 'challenges-builtin',
  order: 5,
  title: '深夜误 reset --hard 后的救援与同步',
  subtitle: '通过 reflog 找回被误删的关键提交，整合远端同事更新后安全推送上线',
  optimalSteps: 4,
  hasRemote: true,
  setupSteps: [],
  setupShellSteps: [
    { type: 'origin-shell', cmd: 'echo "// teammate security header" >> src/dag.ts' },
    { type: 'origin-shell', cmd: 'git add src/dag.ts' },
    { type: 'origin-shell', cmd: 'git commit -m "sec: add header"' },
    'echo "export const migrationReady = true;" > src/rescue.ts',
    'git add src/rescue.ts',
    'git commit -m "feat: critical migration"',
    'git reset --hard HEAD~1',
  ],
  goalSteps: [
    'git reflog',
    'git reset --hard C3',
    'git pull --rebase',
    'git push',
  ],
  solutionSteps: [
    'git reflog',
    'git reset --hard C3',
    'git pull --rebase',
    'git push',
  ],
  compareOptions: {
    compareHead: true,
    compareRemote: true,
    requireCleanWorkingTree: true,
    requiredExecutedSubcommands: ['reflog', 'push'],
    expectedOriginFiles: {
      main: {
        'src/rescue.ts': { includes: ['migrationReady'] },
        'src/dag.ts': { includes: ['teammate security header'] },
      },
    },
    topologyMode: 'skip',
  },
  challenge: {
    difficulty: 'expert',
    tags: ['rescue', 'remote'],
    source: 'builtin',
    author: { name: 'GitAtlas Team', github: 'gitatlas' },
  },
  introSlides: [
    {
      title: '凌晨 2 点的惊魂：代码被 reset --hard 抹掉了',
      body: '你刚刚把关键迁移代码提交到 main，却误操作了一次 git reset --hard HEAD~1，提交从分支上消失了！更棘手的是，同事也在 origin/main 推送了安全修复。用 git reflog 找回失踪提交，整合远端提交后把两边代码一起安全推送到 origin/main！',
      commandExample: 'git reflog && git reset --hard C3 && git pull --rebase && git push',
      note: '目标：通过 reflog 找回包含 migrationReady 的提交，与 origin/main 的安全修复整合后推送上线。',
    },
  ],
  hints: [
    '输入 git reflog 查看 HEAD 历史足迹，找到 "feat: critical migration" 对应的提交 ID（C3）。',
    '运行 git reset --hard C3（或先 git pull 再 git cherry-pick C3）把丢失的提交救回 main。',
    '运行 git pull --rebase 整合远端安全提交，最后 git push 完成同步！',
  ],
  i18n: {
    en: {
      title: '2 AM Rescue: Reflog Recovery & Remote Sync',
      subtitle: 'Recover a hard-reset commit via reflog, integrate remote updates, and push safely',
      introSlides: [
        {
          title: '2 AM Panic After an Accidental reset --hard',
          body: 'You accidentally ran git reset --hard HEAD~1 right after committing critical migration code, and a teammate also pushed a security commit to origin/main. Use git reflog to locate your lost commit, integrate it with origin/main, and push both changes safely!',
          commandExample: 'git reflog && git reset --hard C3 && git pull --rebase && git push',
          note: 'Goal: Rescue the lost commit containing migrationReady, integrate origin/main, and push cleanly.',
        },
      ],
      hints: [
        'Run git reflog to inspect HEAD movements and find the commit ID (C3) for "feat: critical migration".',
        'Restore it with git reset --hard C3 (or pull first and git cherry-pick C3).',
        'Integrate remote commits via git pull --rebase, then push with git push!',
      ],
    },
  },
};

export default challenge;
