import type { ChapterDefinition } from '../schema';

export const chapter2Rampup: ChapterDefinition = {
  id: 'rampup',
  track: 'main',
  order: 2,
  title: '高级移动',
  subtitle: '分离 HEAD、相对引用与精准撤销变更',
  badge: 'CH-02',
  levels: [
    {
      id: 'rampup-1',
      chapterId: 'rampup',
      order: 1,
      title: '分离 HEAD',
      subtitle: '让 HEAD 直接指向具体提交而不是分支',
      optimalSteps: 1,
      setupSteps: [
        'git commit',
        'git checkout -b bugFix',
        'git commit',
        'git commit',
      ],
      goalSteps: ['git checkout C4'],
      solutionSteps: ['git checkout C4'],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: 'HEAD 的本质',
          body: '通常 HEAD 附着在某个分支名上（例如 HEAD -> bugFix）。但你也可以直接检出某个提交哈希，让 HEAD 脱离分支、直接指向该提交。',
          commandExample: 'git checkout C4',
          realGitNote:
            '真实 Git 中需输入提交哈希前缀（通常 4–7 位，如 git checkout a1b2c3d，现代写法为 git switch --detach a1b2c3d）。在分离 HEAD 状态下产生的新提交若未建分支保存（git switch -c <新分支>），切走后会成为悬空提交，最终会被 Git 垃圾回收。',
        },
        {
          title: '观察终端提示符的变化',
          body: '当 HEAD 进入分离状态时，左侧终端提示符会从 (bugFix) 变成琥珀色双括号 ((C4))，右侧画布的 HEAD 徽章也会直接连到节点上。',
          note: '本关目标：将 HEAD 从 bugFix 分离并直接指向 C4。',
        },
      ],
      hints: [
        '直接输入 git checkout C4（或者 git switch -d C4）即可让 HEAD 指向 C4 提交。',
      ],
    },
    {
      id: 'rampup-2',
      chapterId: 'rampup',
      order: 2,
      title: '相对引用 (^)',
      subtitle: '无需死记哈希，用 ^ 向上追溯父提交',
      optimalSteps: 1,
      setupSteps: [
        'git commit',
        'git checkout -b bugFix',
        'git commit',
        'git commit',
      ],
      goalSteps: ['git checkout bugFix^'],
      solutionSteps: ['git checkout bugFix^'],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: '告别繁琐的提交哈希',
          body: '在真实 Git 仓库里哈希长达 40 位。使用相对引用操作符 ^ 可以向上移动一个父提交：bugFix^ 表示 bugFix 的父节点，main^^ 表示往上两代。',
          commandExample: 'git checkout bugFix^',
          realGitNote:
            '在真实终端中，Windows CMD 会把 ^ 当作转义符（需写 bugFix^^ 或加引号 "bugFix^"），部分 zsh 配置也会把 ^ 当通配符；日常回溯第一父提交时，用 bugFix~1 或加引号更稳妥。',
          note: '本关目标：把 HEAD 移动到 bugFix 的上一个父提交（C3）。',
        },
      ],
      hints: [
        '使用 git checkout bugFix^ 或 git checkout HEAD^ 向上退一步。',
      ],
    },
    {
      id: 'rampup-3',
      chapterId: 'rampup',
      order: 3,
      title: '相对引用二 (~) 与强制移动分支',
      subtitle: '用 ~N 一次回溯多代，用 branch -f 精准定位分支',
      optimalSteps: 3,
      setupSteps: [
        'git commit',
        'git checkout -b bugFix',
        'git commit',
        'git commit',
        'git checkout main',
        'git commit',
        'git commit',
        'git checkout C6',
        'git branch -f main C2',
      ],
      goalSteps: [
        'git branch -f main C6',
        'git branch -f bugFix C0',
        'git checkout C1',
      ],
      solutionSteps: [
        'git branch -f main HEAD',
        'git branch -f bugFix HEAD~4',
        'git checkout HEAD~3',
      ],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: '波浪号 ~N 连续回溯',
          body: '想一口气向上移动多步？用 HEAD~3 就能连跳 3 个父提交，比写三个 ^^^ 清爽得多。',
          commandExample: 'git checkout HEAD~3',
        },
        {
          title: '强制移动分支：git branch -f',
          body: '你可以直接把任意分支的指针强行挪到指定提交上，非常适合整理分支位置。',
          commandExample: 'git branch -f main HEAD',
          realGitNote:
            '在真实 Git 中，git branch -f 不能移动当前正检出（HEAD 所在）的分支（会报错拒绝），必须先切到其他分支或分离 HEAD 后再执行；若要移动当前所在分支，应使用 git reset。',
          note: '本关目标：把 main 移到 C6、bugFix 移到根提交 C0，并让 HEAD 停在 C1。',
        },
      ],
      hints: [
        '把 main 移动到当前 HEAD 所在的 C6：git branch -f main HEAD（或 git branch -f main C6）。',
        '把 bugFix 移动到 C0：git branch -f bugFix HEAD~4（或 git branch -f bugFix C0）。',
        '最后把 HEAD 退 3 步到 C1：git checkout HEAD~3（或 git checkout C1）。',
      ],
    },
    {
      id: 'rampup-4',
      chapterId: 'rampup',
      order: 4,
      title: '撤销变更：Reset 与 Revert',
      subtitle: '区分本地回退与公开历史的优雅撤销',
      optimalSteps: 4,
      setupSteps: [
        'git branch local',
        'git checkout local',
        'git commit',
        'git checkout main',
        'git checkout -b pushed',
        'git commit',
      ],
      goalSteps: [
        'git checkout local',
        'git reset HEAD~1',
        'git checkout pushed',
        'git revert HEAD',
      ],
      solutionSteps: [
        'git checkout local',
        'git reset HEAD~1',
        'git checkout pushed',
        'git revert HEAD',
      ],
      compareOptions: { compareHead: false },
      introSlides: [
        {
          title: 'Reset：本地改写历史',
          body: 'git reset HEAD~1 直接把分支指针往回拨，仿佛最近一次提交从未发生过。它只适合尚未推送给队友的本地分支。',
          commandExample: 'git reset HEAD~1',
        },
        {
          title: 'Revert：安全撤销公开提交',
          body: '如果提交已经推送到远程（如 pushed 分支），不能抹除历史，应该用 git revert 新增一个反向抵消提交，把撤销动作也分享给大家。',
          commandExample: 'git revert HEAD',
          realGitNote:
            '真实 Git 中，不带参数的 git reset HEAD~1 默认是 --mixed 模式：回退分支指针并清空暂存区，但改动的代码仍会留在工作区（如需连代码一起丢弃才用 --hard）。而 git revert 会打开编辑器确认提交说明（加 --no-edit 可跳过），且新提交拥有独立哈希而非 C3\'。',
          note: '本关目标：撤销 local 和 pushed 上各自的最近一次提交——local 用 reset，pushed 用 revert。',
        },
      ],
      hints: [
        '先切到 local：git checkout local，执行 git reset HEAD~1 回退到 C1。',
        '再切到 pushed：git checkout pushed，执行 git revert HEAD 生成撤销提交 C3\'。',
      ],
    },
  ],
};
