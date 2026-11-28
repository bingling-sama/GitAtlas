import type { ChapterDefinition } from '../schema';

export const chapter4Mixed: ChapterDefinition = {
  id: 'mixed',
  track: 'main',
  order: 4,
  title: '杂项综合',
  subtitle: '历史修改技巧、里程碑标签与描述定位',
  badge: 'CH-04',
  levels: [
    {
      id: 'mixed-1',
      chapterId: 'mixed',
      order: 1,
      title: '只取一个提交记录',
      subtitle: '绕开调试日志，精准合入真正的 Bug 修复',
      optimalSteps: 2,
      setupSteps: [
        'git checkout -b bugFix',
        'git commit -m "debug: console.log"',
        'git commit -m "debug: breakpoint"',
        'git commit -m "fix: 真正修复"',
      ],
      goalSteps: ['git checkout main', 'git cherry-pick C4'],
      solutionSteps: ['git checkout main', 'git cherry-pick C4'],
      compareOptions: { compareHead: true },
      introSlides: [
        {
          title: '甩掉调试包袱',
          body: '为了定位线上 Bug，你在 bugFix 上留下了 C2、C3 两个调试打印提交，只有 C4 才是真正修复代码。现在只需把 C4 干净地带回 main。',
          commandExample: 'git checkout main && git cherry-pick C4',
          note: '本关目标：让 main 只包含 C4 这一个修复提交（不带 C2、C3）。',
        },
      ],
      hints: [
        '先切回主分支：git checkout main。',
        '再用 git cherry-pick C4 精准复制 C4（也可以用 rebase -i 丢弃 C2、C3 后移动 main）。',
      ],
    },
    {
      id: 'mixed-2',
      chapterId: 'mixed',
      order: 2,
      title: '提交的技巧 #1',
      subtitle: '用 rebase -i + commit --amend 修正早期提交',
      optimalSteps: 4,
      setupSteps: [
        'git checkout -b newImage',
        'git commit -m "feat: 新增插图"',
        'git checkout -b caption',
        'git commit -m "feat: 添加说明文字"',
      ],
      goalSteps: [
        {
          type: 'interactive-rebase',
          onto: 'C1',
          picks: ['C3', 'C2'],
          sourceBranch: 'caption',
        },
        'git commit --amend -m "feat: 调整插图尺寸"',
        {
          type: 'interactive-rebase',
          onto: 'C1',
          picks: ["C2''", "C3'"],
          sourceBranch: 'caption',
        },
        'git branch -f main caption',
      ],
      solutionSteps: [
        {
          type: 'interactive-rebase',
          onto: 'C1',
          picks: ['C3', 'C2'],
          sourceBranch: 'caption',
        },
        'git commit --amend',
        {
          type: 'interactive-rebase',
          onto: 'C1',
          picks: ["C2''", "C3'"],
          sourceBranch: 'caption',
        },
        'git branch -f main caption',
      ],
      compareOptions: { compareHead: false, branchesToCompare: ['main', 'caption', 'newImage'] },
      introSlides: [
        {
          title: '如何修改倒数第二个提交？',
          body: '设计师要求你微调 C2 的图片尺寸，但你已经在后面提交了 C3。经典招式是：先用 rebase -i 把 C2 换到顶端 -> 用 git commit --amend 修正它 -> 再用 rebase -i 换回原顺序，最后把 main 推到最新！',
          commandExample: 'git commit --amend',
          realGitNote:
            '真实 Git 中不需要来回重排两次！只需一次 git rebase -i HEAD~2，把 C2 前的 pick 改为 edit（或 e），Git 会在 C2 处暂停；你修改文件并 git add 后执行 git commit --amend，再 git rebase --continue 即可。此外真实 commit --amend 不带 -m 会打开编辑器（加 --no-edit 保留原说明）。',
          note: '目标结构：main 与 caption 都指向按 C2 -> C3 顺序重放且 C2 经过修正后的历史。',
        },
      ],
      hints: [
        '第 1 步：git rebase -i HEAD~2，把 C2 拖到最下面（最后重放，变成顶端提交）。',
        '第 2 步：运行 git commit --amend 修改位于顶端的 C2\'。',
        '第 3 步：再次运行 git rebase -i HEAD~2 把顺序调回 C2 在前、C3 在后。',
        '第 4 步：执行 git branch -f main caption 让 main 指向最新提交。',
      ],
    },
    {
      id: 'mixed-3',
      chapterId: 'mixed',
      order: 3,
      title: '提交的技巧 #2',
      subtitle: '用 cherry-pick 优雅绕开两次 rebase',
      optimalSteps: 5,
      setupSteps: [
        'git checkout -b newImage',
        'git commit -m "feat: 新增插图"',
        'git checkout -b caption',
        'git commit -m "feat: 添加说明文字"',
      ],
      goalSteps: [
        'git checkout main',
        'git cherry-pick C2',
        'git commit --amend',
        'git cherry-pick C3',
      ],
      solutionSteps: [
        'git checkout main',
        'git cherry-pick C2',
        'git commit --amend',
        'git cherry-pick C3',
      ],
      compareOptions: { compareHead: true, branchesToCompare: ['main'] },
      introSlides: [
        {
          title: '换个思路更简洁',
          body: '上一关用了两次交互式变基。其实直接切到 main，先 cherry-pick C2，执行 git commit --amend，再 cherry-pick C3，思路极其直观！',
          commandExample: 'git cherry-pick C2',
          realGitNote:
            '真实开发中使用 git commit --amend 修正内容前，需先修改文件并 git add 暂存；如果只改提交说明，可直接 git commit --amend -m "新说明"。',
          note: '本关目标：让 main 分支包含修正后的 C2 以及随后的 C3（不强制要求移动 caption）。',
        },
      ],
      hints: [
        '先切到 main：git checkout main。',
        '依次执行：git cherry-pick C2 -> git commit --amend -> git cherry-pick C3。',
      ],
    },
    {
      id: 'mixed-4',
      chapterId: 'mixed',
      order: 4,
      title: 'Git Tags 标签',
      subtitle: '用不可变锚点标记正式发布版本',
      optimalSteps: 3,
      setupSteps: [
        'git commit',
        'git checkout -b side',
        'git commit',
        'git checkout main',
        'git commit',
      ],
      goalSteps: [
        'git tag v0 C1',
        'git tag v1 C2',
        'git checkout v1',
      ],
      solutionSteps: [
        'git tag v0 C1',
        'git tag v1 C2',
        'git checkout v1',
      ],
      compareOptions: { compareHead: true, compareTags: true },
      introSlides: [
        {
          title: '分支会移动，标签永远静止',
          body: 'Git Tag 就像钉在提交树上的永久里程碑（如 v1.0），不会随着后续提交移动。打完标签后还可以直接 git checkout v1 定位过去。',
          commandExample: 'git tag v1 C2',
          realGitNote:
            '这里创建的是轻量标签（lightweight tag）。真实项目发版通常推荐使用附注标签 git tag -a v1.0 -m "发布说明"（记录作者、日期与说明）；并且 git push 默认不会推送标签，需显式运行 git push origin v1.0 或 git push --tags。',
          note: '本关目标：在 C1 上创建标签 v0，在 C2 上创建标签 v1，然后检出 v1。',
        },
      ],
      hints: [
        '输入 git tag v0 C1 和 git tag v1 C2 创建两个标签。',
        '最后执行 git checkout v1 让 HEAD 指向 v1 所在的 C2。',
      ],
    },
    {
      id: 'mixed-5',
      chapterId: 'mixed',
      order: 5,
      title: 'Git Describe 描述定位',
      subtitle: '快速定位当前提交距离最近标签有多远',
      optimalSteps: 2,
      setupSteps: [
        'git tag v0 C0',
        'git commit',
        'git checkout -b bugFix',
        'git tag v1 C2',
        'git commit',
        'git commit',
        'git checkout main',
      ],
      goalSteps: ['git commit'],
      solutionSteps: ['git describe bugFix', 'git commit'],
      compareOptions: {
        compareHead: true,
        requiredExecutedSubcommands: ['describe'],
      },
      introSlides: [
        {
          title: '你在提交树的哪里？',
          body: 'git describe <ref> 会顺着历史向上寻找最近的标签，输出格式为 <标签>-<相距提交数>-g<哈希>，例如 v1-2-gC4，常用于自动化版本号生成。',
          commandExample: 'git describe bugFix',
          realGitNote:
            '真实 Git 中，git describe 默认只识别附注标签（git tag -a）；如果仓库里只有轻量标签（git tag v1），必须加上 --tags 参数（即 git describe --tags），否则会报错找不到标签。',
          note: '本关目标：在终端运行一次 git describe 体验它的输出，然后执行一次 git commit 即可通关！',
        },
      ],
      hints: [
        '先输入 git describe main 或 git describe bugFix 观察终端输出。',
        '然后输入 git commit 即可完成本关！',
      ],
    },
  ],
};
