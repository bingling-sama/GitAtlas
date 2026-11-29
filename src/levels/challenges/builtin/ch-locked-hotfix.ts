import type { LevelDefinition } from '../../schema';

const challenge: LevelDefinition = {
  id: 'ch-locked-hotfix',
  chapterId: 'challenges-builtin',
  order: 4,
  title: '保护分支事故：安全回滚 + 精准热修',
  subtitle: 'origin/main 锁定禁止强推，通过新分支 revert 故障提交并 cherry-pick 独立热修后推送',
  optimalSteps: 4,
  hasRemote: true,
  setupSteps: [],
  setupShellSteps: [
    'echo "export const brokenPayment = true;" > src/payment.ts',
    'git add src/payment.ts',
    'git commit -m "feat: faulty payment patch"',
    'git push',
    'git switch -c dev',
    'echo "export const unstable = true;" > src/experimental.ts',
    'git add src/experimental.ts',
    'git commit -m "wip: unfinished experiment"',
    'echo "export const retryLimit = 3;" > src/hotfix.ts',
    'git add src/hotfix.ts',
    'git commit -m "fix: payment retry guard"',
    'git switch main',
    { type: 'lock-origin-branch', branch: 'main' },
  ],
  goalSteps: [
    'git switch -c hotfix/payment',
    'git revert C2',
    'git cherry-pick C4',
    'git push origin hotfix/payment',
  ],
  solutionSteps: [
    'git switch -c hotfix/payment',
    'git revert C2',
    'git cherry-pick C4',
    'git push origin hotfix/payment',
  ],
  compareOptions: {
    compareRemote: true,
    requireCleanWorkingTree: true,
    requiredExecutedSubcommands: ['revert', 'cherry-pick', 'push'],
    branchesToCompare: ['main', 'dev', 'hotfix/payment'],
    expectedOriginFiles: {
      'hotfix/payment': {
        'src/hotfix.ts': { includes: ['retryLimit'] },
      },
    },
    forbiddenOriginFiles: {
      'hotfix/payment': ['src/experimental.ts'],
    },
    topologyMode: 'linear-only',
  },
  challenge: {
    difficulty: 'hard',
    tags: ['remote', 'rescue'],
    source: 'builtin',
    author: { name: 'GitAtlas Team', github: 'gitatlas' },
  },
  introSlides: [
    {
      title: '线上故障，且主干受保护禁止强推',
      body: 'origin/main 上刚合入了有缺陷的 C2 且已开启分支保护（无法直接 push 到 main）。同时 dev 分支上有一个未完成的实验提交（C3）和一个独立热修提交（C4）。请基于 main 新建 hotfix/payment 分支，用 git revert C2 安全撤销故障，用 git cherry-pick C4 只摘取热修，再推送 hotfix/payment 发起 PR！',
      commandExample: 'git switch -c hotfix/payment && git revert C2 && git cherry-pick C4',
      note: '目标：推送 hotfix/payment 到 origin，包含热修 src/hotfix.ts 且不含实验文件 src/experimental.ts。',
    },
  ],
  hints: [
    '先从 main 切出新热修分支：git switch -c hotfix/payment。',
    '安全回滚已推送的故障提交：git revert C2，再用 git cherry-pick C4 只带回热修（跳过 C3）。',
    '最后执行 git push origin hotfix/payment 将热修分支推送到远端。',
  ],
  i18n: {
    en: {
      title: 'Protected Branch Incident: Safe Revert + Hotfix',
      subtitle: 'Branch off locked origin/main, safely revert the faulty commit, cherry-pick the fix, and push',
      introSlides: [
        {
          title: 'Production Incident on a Protected Main Branch',
          body: 'Faulty commit C2 is already on locked origin/main (direct pushes are rejected). Meanwhile dev has an unfinished experiment (C3) and an isolated hotfix (C4). Create branch hotfix/payment from main, safely undo C2 with git revert C2, cherry-pick only C4, and push hotfix/payment!',
          commandExample: 'git switch -c hotfix/payment && git revert C2 && git cherry-pick C4',
          note: 'Goal: Push hotfix/payment to origin containing src/hotfix.ts while excluding src/experimental.ts.',
        },
      ],
      hints: [
        'Create the hotfix branch from main: git switch -c hotfix/payment.',
        'Safely undo C2 with git revert C2, then pick only the fix with git cherry-pick C4 (skipping C3).',
        'Push the branch for PR review: git push origin hotfix/payment.',
      ],
    },
  },
};

export default challenge;
