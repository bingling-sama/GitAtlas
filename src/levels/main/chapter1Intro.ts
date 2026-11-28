import type { ChapterDefinition } from '../schema';

export const chapter1Intro: ChapterDefinition = {
  id: 'intro',
  track: 'main',
  order: 1,
  title: '基础篇',
  subtitle: '提交、分支、合并与变基的核心四连击',
  badge: 'CH-01',
  levels: [
    {
      id: 'intro-1',
      chapterId: 'intro',
      order: 1,
      title: 'Git Commit 基础',
      subtitle: '创建你的第一批提交记录',
      optimalSteps: 2,
      setupSteps: [],
      goalSteps: ['git commit', 'git commit'],
      solutionSteps: ['git commit', 'git commit'],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: '欢迎来到 GitAtlas',
          body: '左侧是一台仿真 Git 终端，右侧实时绘制你的提交有向无环图（DAG）。右上角的「目标树」展示了本关需要达到的仓库结构。',
        },
        {
          title: '什么是 Commit？',
          body: '一次提交（Commit）就像给项目拍下一张轻量快照。执行 git commit 会在当前 HEAD 指向的位置上方生成新节点，并推动当前分支前进。',
          commandExample: 'git commit',
          realGitNote:
            '这里为了专注演示提交树，允许直接运行空参数的 git commit，且节点用 C1/C2 简写。真实使用中必须先修改文件并用 git add <文件> 暂存（否则会拒绝空提交），且需加 -m "说明"（不加会打开编辑器编写提交说明）；提交 ID 则是 40 位十六进制哈希（如 a1b2c3d...）。第 9 章会完整演练工作区与暂存区流程。',
          note: '本关目标：连续执行两次 git commit，让 main 分支前进到 C3。',
        },
      ],
      hints: [
        '在左侧终端直接输入 git commit 并按回车。',
        '再执行一次 git commit（也可以按方向键 ↑ 快速复用上一条命令）。',
      ],
    },
    {
      id: 'intro-2',
      chapterId: 'intro',
      order: 2,
      title: 'Git Branch 分支',
      subtitle: '低成本开辟一条并行开发线',
      optimalSteps: 2,
      setupSteps: [],
      goalSteps: ['git branch bugFix', 'git checkout bugFix'],
      solutionSteps: ['git checkout -b bugFix'],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: '分支只是一个轻量指针',
          body: 'Git 的分支本质上只是指向某个提交节点的引用标签。创建分支几乎零开销，你可以随时为新功能或修复开辟分支。',
          commandExample: 'git branch bugFix',
        },
        {
          title: '创建并切换到新分支',
          body: '创建分支后 HEAD 仍停留在 main。用 git checkout bugFix 或现代命令 git switch bugFix 切换过去，或者直接用一条命令合二为一！',
          commandExample: 'git checkout -b bugFix   # 或 git switch -c bugFix',
          note: '本关目标：创建名为 bugFix 的分支，并将 HEAD 切换过去。',
        },
      ],
      hints: [
        '先输入 git branch bugFix 创建分支，再输入 git checkout bugFix 切换过去。',
        '进阶技巧：只用一步 git checkout -b bugFix（或 git switch -c bugFix）就能同时创建并切换！',
      ],
    },
    {
      id: 'intro-3',
      chapterId: 'intro',
      order: 3,
      title: 'Git Merge 合并',
      subtitle: '把两条分叉的分支历史重新汇合',
      optimalSteps: 6,
      setupSteps: [],
      goalSteps: [
        'git checkout -b bugFix',
        'git commit',
        'git checkout main',
        'git commit',
        'git merge bugFix',
      ],
      solutionSteps: [
        'git checkout -b bugFix',
        'git commit',
        'git checkout main',
        'git commit',
        'git merge bugFix',
      ],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: '用 Merge 汇合分叉历史',
          body: '当 main 和 bugFix 各自产生新提交形成分叉后，git merge 会创建一个拥有两个父节点的合并提交，将两条历史完整汇合。',
          commandExample: 'git merge bugFix',
          realGitNote:
            '本关未修改具体文件，因此合并会自动成功。真实项目中，创建合并提交通常会打开默认编辑器确认合并说明；如果两个分支改了同一文件的同一区域，Git 会暂停并要求你手动解决合并冲突（第 9 章有专项实战）。',
        },
        {
          title: '本关任务',
          body: '1. 创建并切换到 bugFix 分支，提交一次；\n2. 切回 main 分支，再提交一次；\n3. 将 bugFix 合并到 main 分支上。',
          note: '观察合并提交生成的翠绿色虚线——它指向第二个父提交！',
        },
      ],
      hints: [
        '先运行 git checkout -b bugFix，再运行 git commit。',
        '切回主分支：git checkout main，再运行一次 git commit。',
        '最后在 main 上执行 git merge bugFix 完成三方合并。',
      ],
    },
    {
      id: 'intro-4',
      chapterId: 'intro',
      order: 4,
      title: 'Git Rebase 变基',
      subtitle: '把分支提交线整齐地重放到主干顶端',
      optimalSteps: 6,
      setupSteps: [],
      goalSteps: [
        'git checkout -b bugFix',
        'git commit',
        'git checkout main',
        'git commit',
        'git checkout bugFix',
        'git rebase main',
      ],
      solutionSteps: [
        'git checkout -b bugFix',
        'git commit',
        'git checkout main',
        'git commit',
        'git checkout bugFix',
        'git rebase main',
      ],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: 'Rebase 让提交历史保持线性',
          body: '与 merge 保留分叉不同，git rebase 会取出一系列提交记录，将它们「复制」一份依次重放到目标分支顶端，打造干净的直线历史。',
          commandExample: 'git rebase main',
          realGitNote:
            '画布用 C2\' 直观标注“复制自 C2”，但真实 Git 会生成全新的提交哈希；若重放途中遇到文件冲突，Git 会暂停等待你解决并 git add 后执行 git rebase --continue（或 --abort 放弃）。另外，切勿对已推送给他人协作的公共分支执行 rebase。',
        },
        {
          title: '本关任务',
          body: '1. 创建 bugFix 分支并提交一次；\n2. 切回 main 分支提交一次；\n3. 切回 bugFix 分支，将其变基（rebase）到 main 之上。',
          note: '留意变基后原有的 C2 节点会变成半透明游离提交，而顶端出现新副本 C2\'。',
        },
      ],
      hints: [
        '先完成分叉：git checkout -b bugFix -> git commit -> git checkout main -> git commit。',
        '切回 bugFix：git checkout bugFix。',
        '执行 git rebase main，把 bugFix 的提交重放到 main 顶部。',
      ],
    },
  ],
};
