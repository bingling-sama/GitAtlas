import type { ChapterDefinition } from '../schema';

export const chapter8Modern: ChapterDefinition = {
  id: 'modern-workflow',
  track: 'modern',
  order: 8,
  title: '现代 Git 实战工作流',
  subtitle: 'switch 现代命令、误提交抢救、Hotfix 热修复与 PR 变基整理',
  badge: 'CH-08',
  levels: [
    {
      id: 'modern-1',
      chapterId: 'modern-workflow',
      order: 1,
      title: '现代分支命令 git switch',
      subtitle: '用语义更清晰的 switch 创建开发分支、合并并清理旧分支',
      optimalSteps: 5,
      setupSteps: [],
      goalSteps: [
        'git switch -c feat',
        'git commit',
        'git switch main',
        'git merge feat',
        'git branch -d feat',
      ],
      solutionSteps: [
        'git switch -c feat',
        'git commit',
        'git switch main',
        'git merge feat',
        'git branch -d feat',
      ],
      compareOptions: {
        compareHead: true,
        requiredExecutedSubcommands: ['switch'],
      },
      introSlides: [
        {
          title: '告别万能但易混淆的 checkout',
          body: 'Git 2.23 引入了职责更单一的 git switch 专门用于切换与创建分支（git switch -c <name> 等价于 git checkout -b <name>），让日常工作流更直观安全。',
          commandExample: 'git switch -c feat',
          realGitNote:
            '真实 Git 中 git branch -d 是安全删除：如果分支里还有未合并的提交会被拒绝，只有大写 -D 才会强制删除（本模拟器中 -d 与 -D 行为相同）。',
          note: '本关目标：用 git switch -c feat 新建并切换分支，提交一次，切回 main 快进合并 feat，最后用 git branch -d feat 清理已合并分支。',
        },
      ],
      hints: [
        '第 1 步：git switch -c feat，再执行 git commit。',
        '第 2 步：git switch main 切回主干，执行 git merge feat。',
        '第 3 步：执行 git branch -d feat 删除临时特性分支。',
      ],
    },
    {
      id: 'modern-2',
      chapterId: 'modern-workflow',
      order: 2,
      title: '误提交抢救：在 main 上写错了分支',
      subtitle: '零丢失地把主干误提交迁移到特性分支，并恢复 main 干净状态',
      optimalSteps: 2,
      setupSteps: [
        'git commit -m "feat: 登录表单"',
        'git commit -m "feat: 校验逻辑"',
      ],
      goalSteps: [
        'git branch feat/auth',
        'git reset HEAD~2',
        'git switch feat/auth',
      ],
      solutionSteps: [
        'git branch feat/auth',
        'git branch -f main C1',
        'git switch feat/auth',
      ],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: '每位开发者都踩过的坑',
          body: '忘记切分支，直接在 main 上连续提交了 C2 和 C3！别急着删代码——因为分支只是指针，先在当前位置创建一个 feat/auth 分支保住提交，再把 main 回退回 C1 即可无损抢救。',
          commandExample: 'git branch feat/auth && git reset HEAD~2',
          realGitNote:
            '真实使用中，默认 git reset HEAD~2（--mixed）会把改动留在工作区；确认工作区干净且 feat/auth 已保住提交后，通常用 git reset --hard HEAD~2 让 main 彻底干净。此外若改用 git branch -f main C1，真实 Git 要求必须先 git switch feat/auth 离开 main 才能强制移动它。',
          note: '本关目标：让 feat/auth 指向 C3 且 HEAD 切到 feat/auth，同时让 main 安全回到 C1。',
        },
      ],
      hints: [
        '先在当前 C3 上建分支保底：git branch feat/auth。',
        '把 main 挪回 C1：git reset HEAD~2（或 git branch -f main C1）。',
        '最后切换到新分支继续开发：git switch feat/auth！',
      ],
    },
    {
      id: 'modern-3',
      chapterId: 'modern-workflow',
      order: 3,
      title: '线上紧急热修复 (Hotfix)',
      subtitle: '基于发布标签切出热修复、打补丁版本并同步回主干',
      optimalSteps: 5,
      setupSteps: [
        'git tag v1.0 C1',
        'git commit -m "feat: 下一版本开发中 1"',
        'git commit -m "feat: 下一版本开发中 2"',
      ],
      goalSteps: [
        'git switch -c hotfix v1.0',
        'git commit -m "fix: 紧急修复支付异常"',
        'git tag v1.0.1',
        'git switch main',
        'git cherry-pick hotfix',
      ],
      solutionSteps: [
        'git switch -c hotfix v1.0',
        'git commit',
        'git tag v1.0.1',
        'git switch main',
        'git cherry-pick hotfix',
      ],
      compareOptions: { compareHead: true, compareTags: true },
      introSlides: [
        {
          title: '不能把半成品带上生产环境',
          body: '线上跑的是 v1.0（C1），而 main 已经开发到了未完成的 C3。正确做法是从标签 v1.0 切出 hotfix 分支修复并打上 v1.0.1 发版，最后把修复 cherry-pick 回 main，避免下个版本 bug 复发！',
          commandExample: 'git switch -c hotfix v1.0',
          realGitNote:
            '真实发版流程中，补丁标签推荐使用附注标签 git tag -a v1.0.1 -m "Hotfix ..."，并显式推送分支和标签（git push origin hotfix v1.0.1）；将修复 cherry-pick 回 main 时如遇与新代码冲突，需解决后再 --continue。',
          note: '本关目标：从 v1.0 创建 hotfix 提交一次并打标签 v1.0.1，再切回 main 用 cherry-pick 同步该修复。',
        },
      ],
      hints: [
        '从标签切分支：git switch -c hotfix v1.0（或 git checkout -b hotfix v1.0）。',
        '在 hotfix 上提交并打标：git commit -> git tag v1.0.1。',
        '切回主干并同步修复：git switch main -> git cherry-pick hotfix！',
      ],
    },
    {
      id: 'modern-4',
      chapterId: 'modern-workflow',
      order: 4,
      title: 'PR 整理与安全强推 (Rebase + Push -f)',
      subtitle: '在个人特性分支上与最新远程主干变基对齐，并用强推更新 PR',
      optimalSteps: 4,
      hasRemote: true,
      setupSteps: [
        'git switch -c pr/login',
        'git commit -m "feat: 登录接口"',
        'git push origin pr/login',
        'git fakeTeamwork main 1',
      ],
      goalSteps: [
        'git fetch',
        'git rebase o/main',
        'git push -f origin pr/login',
      ],
      solutionSteps: [
        'git fetch',
        'git rebase o/main',
        'git push -f origin pr/login',
      ],
      compareOptions: { compareRemote: true, compareHead: true },
      introSlides: [
        {
          title: '为什么个人 PR 分支常常需要 push -f？',
          body: '你的 pr/login 已推到远程发起 PR，此时主干 origin/main 有了新提交 C3。执行 fetch + rebase o/main 后，pr/login 的提交被重放成了新提交 C2\'，历史改写了，所以需要用 git push -f 更新远程 PR 分支。',
          commandExample: 'git push -f origin pr/login',
          realGitNote:
            '真实 Git 中远程主干写作 origin/main（非 o/main）；更重要的是，强推 PR 分支时强烈建议用 git push --force-with-lease 替代 -f，它会校验远程分支自你上次 fetch 后没有被其他人推过新提交，避免意外覆盖队友代码。',
          note: '原则：永远不要对公共 main 强推，但在你独享的 PR 特性分支上 rebase + push -f 是高频现代协作标准！',
        },
      ],
      hints: [
        '第 1 步：git fetch 拉取远程 origin/main 的最新提交 C3。',
        '第 2 步：在 pr/login 上执行 git rebase o/main，把 C2 变基成 C2\'。',
        '第 3 步：执行 git push -f origin pr/login 强制更新远程 PR 分支！',
      ],
    },
  ],
};
