import type { ChapterDefinition } from '../schema';

export const chapter6PushPull: ChapterDefinition = {
  id: 'remote-push-pull',
  track: 'remote',
  order: 6,
  title: 'Push & Pull — 远程基础',
  subtitle: '克隆、远程追踪分支、拉取、团队协作与推送',
  badge: 'CH-06',
  levels: [
    {
      id: 'remote-1',
      chapterId: 'remote-push-pull',
      order: 1,
      title: 'Git Clone 克隆',
      subtitle: '建立本地仓库与远程 origin 仓库的镜像连接',
      optimalSteps: 1,
      hasRemote: false,
      setupSteps: ['git commit'],
      goalSteps: ['git clone'],
      solutionSteps: ['git clone'],
      compareOptions: { compareRemote: true, compareHead: true },
      introSlides: [
        {
          title: '欢迎进入远程仓库双画布模式',
          body: '从这一章开始，右侧画布将在本地仓库之外展开一个远程仓库（origin）。执行 git clone 会创建远程仓库的本地副本，并自动生成远程追踪分支 o/main。',
          commandExample: 'git clone',
          realGitNote:
            '真实使用中 git clone 必须提供远程仓库地址（如 git clone https://github.com/user/repo.git 或 SSH 地址），会在当前目录下新建仓库文件夹；并且远程追踪分支的完整名称是 origin/main（本工作台为节省画布空间简写为 o/main）。',
          note: '本关目标：执行 git clone，观察画布切换为「本地 | origin 远程」双区域视图！',
        },
      ],
      hints: ['在左侧终端直接输入 git clone 并按回车即可通关。'],
    },
    {
      id: 'remote-2',
      chapterId: 'remote-push-pull',
      order: 2,
      title: '远程分支 (o/main)',
      subtitle: '理解远程追踪分支的只读特性与分离 HEAD',
      optimalSteps: 3,
      hasRemote: true,
      setupSteps: [],
      goalSteps: [
        'git commit',
        'git checkout o/main',
        'git commit',
      ],
      solutionSteps: [
        'git commit',
        'git checkout o/main',
        'git commit',
      ],
      compareOptions: { compareRemote: true, compareHead: true },
      introSlides: [
        {
          title: '什么是 o/main？',
          body: '在真实 Git 中它写作 origin/main（这里简写为 o/main）。它像一面镜子，忠实记录你上次与远程仓库通信时 origin 上 main 的位置。',
        },
        {
          title: '无法直接在 o/main 上提交',
          body: '如果你检出 o/main，Git 会自动进入分离 HEAD 状态，因为远程追踪分支只能由 fetch / pull / push 更新，不能靠本地 commit 直接推动。',
          commandExample: 'git checkout o/main',
          realGitNote:
            '真实 Git 中需写 origin/main（不能写 o/main）。日常开发通常不会在分离 HEAD 上直接提交，而是基于远程分支新建本地追踪分支再开发：git switch -c feat origin/feat。',
          note: '本关目标：在 main 上提交一次，然后检出 o/main 再提交一次。',
        },
      ],
      hints: [
        '先在 main 上运行 git commit 生成 C2。',
        '再运行 git checkout o/main 切换到远程分支所在提交（进入分离 HEAD），最后运行 git commit 生成 C3。',
      ],
    },
    {
      id: 'remote-3',
      chapterId: 'remote-push-pull',
      order: 3,
      title: 'Git Fetch 拉取数据',
      subtitle: '下载远程新提交并更新本地的远程追踪分支',
      optimalSteps: 1,
      hasRemote: true,
      setupSteps: ['git fakeTeamwork 2'],
      goalSteps: ['git fetch'],
      solutionSteps: ['git fetch'],
      compareOptions: { compareRemote: true, compareHead: true },
      introSlides: [
        {
          title: '从远程同步最新情报',
          body: '右侧 origin 仓库上队友已经提交了 C2 和 C3。执行 git fetch 会把远程新增的提交下载到本地，并把 o/main 指针更新到最新——但不会改动你的本地 main 分支！',
          commandExample: 'git fetch',
          realGitNote:
            '真实 Git 中 git fetch 更新的是 origin/* 引用；若远程删掉了某些已合并分支，默认 fetch 不会自动清理本地残留的 origin/旧分支，需执行 git fetch --prune（或 -p）同步清理。',
          note: '本关目标：执行 git fetch，观察数据包从 origin 飞向本地并更新 o/main。',
        },
      ],
      hints: ['直接输入 git fetch 即可下载远程更新。'],
    },
    {
      id: 'remote-4',
      chapterId: 'remote-push-pull',
      order: 4,
      title: 'Git Pull 拉取并合并',
      subtitle: '一条命令完成 fetch + merge 同步远程更新',
      optimalSteps: 1,
      hasRemote: true,
      setupSteps: ['git fakeTeamwork 2'],
      goalSteps: ['git pull'],
      solutionSteps: ['git pull'],
      compareOptions: { compareRemote: true, compareHead: true },
      introSlides: [
        {
          title: 'Fetch + Merge = Pull',
          body: '先 fetch 再 merge o/main 是最常见的日常组合，所以 Git 提供了快捷命令 git pull，一口气下载远程提交并整合到当前分支。',
          commandExample: 'git pull',
          realGitNote:
            '真实 Git 2.27+ 在本地与远程分叉且未配置整合策略时，运行裸 git pull 会给出提示并要求你明确选择策略（git pull --no-rebase 合并、git pull --rebase 变基，或通过 git config pull.rebase 配置默认值）。',
          note: '本关目标：使用 git pull 将远程的 C2、C3 拉取并合并到本地 main 分支。',
        },
      ],
      hints: ['输入 git pull 即可一步完成拉取与快进合并（或者手动 git fetch + git merge o/main）。'],
    },
    {
      id: 'remote-5',
      chapterId: 'remote-push-pull',
      order: 5,
      title: '模拟团队合作 (fakeTeamwork)',
      subtitle: '体验多人并行提交后的远程拉取合并',
      optimalSteps: 4,
      hasRemote: false,
      setupSteps: [],
      goalSteps: [
        'git clone',
        'git fakeTeamwork main 2',
        'git commit',
        'git pull',
      ],
      solutionSteps: [
        'git clone',
        'git fakeTeamwork 2',
        'git commit',
        'git pull',
      ],
      compareOptions: { compareRemote: true, compareHead: true },
      introSlides: [
        {
          title: '在本地模拟队友推送',
          body: '为了方便演练多人协作，本工作台提供教学命令 git fakeTeamwork [分支] [次数]，可以在远程仓库 origin 上立即制造队友的新提交。',
          commandExample: 'git fakeTeamwork 2',
          realGitNote:
            'git fakeTeamwork 仅用于本工作台教学演练，真实 Git 中并不存在这个命令！现实中远程的新提交来自队友执行 git push 或在 GitHub / GitLab 上合并 Pull Request。',
          note: '本关任务：1. git clone 克隆仓库；2. git fakeTeamwork 2 模拟队友两次提交；3. 本地 git commit 一次；4. git pull 拉取并合并！',
        },
      ],
      hints: [
        '按顺序执行：git clone -> git fakeTeamwork 2 -> git commit -> git pull。',
      ],
    },
    {
      id: 'remote-6',
      chapterId: 'remote-push-pull',
      order: 6,
      title: 'Git Push 推送',
      subtitle: '把你的本地提交分享给远程仓库与队友',
      optimalSteps: 3,
      hasRemote: true,
      setupSteps: [],
      goalSteps: ['git commit', 'git commit', 'git push'],
      solutionSteps: ['git commit', 'git commit', 'git push'],
      compareOptions: { compareRemote: true, compareHead: true },
      introSlides: [
        {
          title: '将变更上传至 origin',
          body: '与 pull 方向相反，git push 会把你本地新增的提交上传到远程仓库，并同步推进远程的 main 分支以及本地的 o/main。',
          commandExample: 'git push',
          realGitNote:
            '真实使用中，首次推送一个尚未绑定上游的新建本地分支时，直接 git push 会被拒绝，需执行 git push -u origin <分支名> 建立追踪关系（或配置 push.autoSetupRemote = true）；推送也需要先完成 SSH 密钥或 HTTPS 令牌认证。',
          note: '本关目标：在本地 main 上提交两次，然后执行 git push 推送到远程 origin。',
        },
      ],
      hints: ['连续执行两次 git commit，然后执行 git push 即可。'],
    },
    {
      id: 'remote-7',
      chapterId: 'remote-push-pull',
      order: 7,
      title: '偏离的提交历史',
      subtitle: '解决远程已被队友更新导致的 Push 被拒',
      optimalSteps: 2,
      hasRemote: true,
      setupSteps: [
        'git commit',
        'git fakeTeamwork',
      ],
      goalSteps: [
        'git pull --rebase',
        'git push',
      ],
      solutionSteps: [
        'git pull --rebase',
        'git push',
      ],
      compareOptions: { compareRemote: true, compareHead: true },
      introSlides: [
        {
          title: '为什么 Push 被拒绝了？',
          body: '在你开发 C2 期间，队友已经向 origin/main 推送了 C3。此时直接 git push 会被远程拒绝（non-fast-forward），因为直接覆盖会丢失队友的提交。',
        },
        {
          title: '先同步变基，再推送',
          body: '用 git pull --rebase（等价于 git fetch + git rebase o/main）先把你的 C2 变基到最新的 o/main 顶部，历史变成整齐的直线后就能顺利 push！',
          commandExample: 'git pull --rebase && git push',
          realGitNote:
            '真实协作中，若你和队友改了同一文件的相同行，git pull --rebase 会在重放时暂停，需手动解冲突、git add 后执行 git rebase --continue，完成变基再 git push。',
          note: '本关目标：将本地提交变基到最新远程更新之上，并推送到 origin。',
        },
      ],
      hints: [
        '先运行 git pull --rebase 把你的 C2 变基到 C3 之上成为 C2\'。',
        '再运行 git push 将结果推送到 origin！',
      ],
    },
    {
      id: 'remote-8',
      chapterId: 'remote-push-pull',
      order: 8,
      title: '锁定的 Main 分支',
      subtitle: '面对受保护的主分支，改用特性分支推送 PR',
      optimalSteps: 4,
      hasRemote: true,
      setupSteps: [
        'git commit',
        { type: 'lock-origin-branch', branch: 'main' },
      ],
      goalSteps: [
        'git checkout -b feature',
        'git branch -f main o/main',
        'git push origin feature',
      ],
      solutionSteps: [
        'git checkout -b feature',
        'git branch -f main o/main',
        'git push origin feature',
      ],
      compareOptions: { compareRemote: true, compareHead: false },
      introSlides: [
        {
          title: '真实团队规范：Protected Main',
          body: '在规范的研发团队里，远程 main 分支是锁定的（看右侧 origin/main 旁的锁图标），直接 git push 会被拒绝。不小心直接在本地 main 上提交了代码怎么办？',
          commandExample: 'git checkout -b feature',
          realGitNote:
            '真实 Git 中远程追踪分支名为 origin/main；首次推送新特性分支建议用 git push -u origin feature 顺便绑定上游，随后在 GitHub / GitLab 网页端发起 Pull Request（PR）经代码审查后再合入受保护的 main。',
          note: '本关目标：1. 新建名为 feature 的分支保留你的提交 C2；2. 把本地 main 重置回 o/main；3. 把 feature 推送到远程仓库！',
        },
      ],
      hints: [
        '第 1 步：git checkout -b feature（把当前 C2 纳入 feature 分支）。',
        '第 2 步：git branch -f main o/main（或切回 main 后 git reset o/main）。',
        '第 3 步：git push origin feature 把特性分支推到远程！',
      ],
    },
  ],
};
