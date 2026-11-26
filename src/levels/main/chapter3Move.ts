import type { ChapterDefinition } from '../schema';

export const chapter3Move: ChapterDefinition = {
  id: 'move',
  track: 'main',
  order: 3,
  title: '移动提交记录',
  subtitle: '像拼装积木一样精选与重排历史提交',
  badge: 'CH-03',
  levels: [
    {
      id: 'move-1',
      chapterId: 'move',
      order: 1,
      title: 'Cherry-pick 精选提交',
      subtitle: '精准摘取散落在各分支上的目标提交',
      optimalSteps: 1,
      setupSteps: [
        'git checkout -b bugFix',
        'git commit',
        'git commit',
        'git checkout main',
        'git checkout -b side',
        'git commit',
        'git commit',
        'git checkout main',
        'git checkout -b another',
        'git commit',
        'git commit',
        'git checkout main',
      ],
      goalSteps: ['git cherry-pick C3 C5 C7'],
      solutionSteps: ['git cherry-pick C3 C5 C7'],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: '只拿你想要的那几个提交',
          body: 'git cherry-pick 可以把任意分支上的一个或多个提交按顺序复制到当前 HEAD 下方，非常适合把分散的修复挑出来合入主干。',
          commandExample: 'git cherry-pick C3 C5 C7',
          note: '本关目标：把 C3、C5、C7 三个提交按顺序复制到 main 分支上。',
        },
      ],
      hints: [
        '确保当前 HEAD 在 main 分支上。',
        '一条命令即可完成：git cherry-pick C3 C5 C7。',
      ],
    },
    {
      id: 'move-2',
      chapterId: 'move',
      order: 2,
      title: '交互式 Rebase (-i)',
      subtitle: '可视化重排顺序并丢弃调试提交',
      optimalSteps: 1,
      setupSteps: [
        'git commit -m "feat: 布局结构"',
        'git commit -m "debug: 临时日志"',
        'git commit -m "feat: 核心引擎"',
        'git commit -m "fix: 边界修复"',
      ],
      goalSteps: [
        {
          type: 'interactive-rebase',
          onto: 'C1',
          picks: ['C2', 'C5', 'C4'],
          sourceBranch: 'main',
        },
      ],
      solutionSteps: [
        {
          type: 'interactive-rebase',
          onto: 'C1',
          picks: ['C2', 'C5', 'C4'],
          sourceBranch: 'main',
        },
      ],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: '交互式变基的威力',
          body: '在整理提交准备提 PR 时，经常需要删掉临时调试提交并调整提交顺序。执行 git rebase -i HEAD~4 会弹出可视化编辑器让你直观勾选与排序。',
          commandExample: 'git rebase -i HEAD~4',
          note: '本关目标：基于 C1 进行交互式变基，丢弃 C3，并按 C2 -> C5 -> C4 的顺序重新排列提交。',
        },
      ],
      hints: [
        '在终端输入 git rebase -i HEAD~4（或 git rebase -i C1）打开交互式变基面板。',
        '在弹窗中点击 C3 右侧的垃圾桶图标将其设为 drop，再把 C5 移到 C4 上方，点击确认！',
      ],
    },
  ],
};
