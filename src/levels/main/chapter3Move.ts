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
          realGitNote:
            '真实使用中参数是提交哈希（如 git cherry-pick a1b2c3d f4e5d6c），也支持区间写法 A..B。若复制某个提交时与当前分支代码冲突，Git 会暂停，解决冲突并 git add 后执行 git cherry-pick --continue（或 --abort 取消）。',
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
          realGitNote:
            '本工作台用可视化弹窗且“上新下旧”与画布对齐，仅演示 pick / drop。真实 Git 执行 rebase -i 会在终端编辑器（Vim/Nano/VS Code）打开纯文本待办清单，列表顺序恰好相反（上旧下新，自上而下重放），且还支持 squash/fixup（合并提交）、reword（改说明）、edit（暂停修改文件）等指令。',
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
