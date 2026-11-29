import type { ChapterDefinition } from '../schema';

export const chapter9Workspace: ChapterDefinition = {
  id: 'workspace-practice',
  track: 'modern',
  order: 9,
  title: '工作区与冲突实战',
  subtitle: '暂存区提交、Restore 撤回、Reset 三模式、Stash、合并冲突撤退与 Reflog 救援',
  badge: 'CH-09',
  levels: [
    {
      id: 'work-1',
      chapterId: 'workspace-practice',
      order: 1,
      title: '三区启蒙：精准暂存与提交',
      subtitle: '用 git status / diff 检查改动，只把修复文件加入暂存区并提交',
      optimalSteps: 1,
      setupSteps: [],
      setupShellSteps: [
        'echo "// fix: handle empty branch" >> src/app.ts',
        'echo "temp debug output" > debug.log',
      ],
      goalSteps: ['git add src/app.ts', 'git commit -m "fix: handle empty branch"'],
      solutionSteps: ['git add src/app.ts', 'git commit -m "fix: handle empty branch"'],
      compareOptions: {
        compareHead: true,
        requiredExecutedSubcommands: ['add', 'commit'],
        expectedHeadFiles: {
          'src/app.ts': { includes: ['handle empty branch'] },
        },
      },
      introSlides: [
        {
          title: '工作区、暂存区与提交快照',
          body: '真实 Git 分为工作区（Working Tree）、暂存区（Index）与仓库历史（HEAD）。此刻 src/app.ts 有一处修复，同时目录里多了一个临时文件 debug.log。先运行 git status 和 git diff 看清改动，再只把 src/app.ts 加入暂存区提交！',
          commandExample: 'git add src/app.ts && git commit -m "fix"',
          realGitNote:
            '本终端在 git add 后会打印友好提示，但真实 Git 中 git add 成功时没有任何输出（无输出即成功）；若未暂存任何变更，真实 git commit 也会拒绝提交。像 debug.log 这类临时文件在真实项目中通常会写入 .gitignore 自动忽略；若要从仓库中删除已追踪文件并暂存删除，可用 git rm <文件>。',
          note: '本关目标：暂存并提交 src/app.ts 的改动（让 C2 包含这处修复），不要误把 debug.log 混入。',
        },
      ],
      hints: [
        '先输入 git status 和 git diff 查看当前脏文件与具体行改动。',
        '精准暂存单个文件：git add src/app.ts。',
        '最后执行 git commit -m "fix: handle empty branch" 完成提交！',
      ],
    },
    {
      id: 'work-restore',
      chapterId: 'workspace-practice',
      order: 2,
      title: '未提交前反悔：git restore',
      subtitle: '用 restore --staged 撤出误暂存文件，用 restore 丢弃工作区误改',
      optimalSteps: 1,
      setupSteps: [],
      setupShellSteps: [
        'echo "// valid fix" >> src/app.ts',
        'echo "ACCIDENTAL GARBAGE" >> README.md',
        'echo "secret_token=12345" > .env.local',
        'git add src/app.ts .env.local',
      ],
      goalSteps: [
        'git restore --staged .env.local',
        'git restore README.md',
        'git commit -m "fix: clean commit"',
      ],
      solutionSteps: [
        'git restore --staged .env.local',
        'git restore README.md',
        'git commit -m "fix: clean commit"',
      ],
      compareOptions: {
        compareHead: true,
        requireCleanWorkingTree: true,
        requiredExecutedSubcommands: ['restore', 'commit'],
        expectedHeadFiles: {
          'src/app.ts': { includes: ['valid fix'] },
          'README.md': { excludes: ['ACCIDENTAL GARBAGE'] },
        },
      },
      introSlides: [
        {
          title: '现代撤销利器：git restore',
          body: '手快执行 git add 把敏感文件 .env.local 放进了暂存区，同时 README.md 里不小心敲进了乱码！使用 git restore --staged .env.local 将它撤出暂存区（保留本地文件），再用 git restore README.md 把工作区文件恢复到 HEAD 原貌，最后干净提交 src/app.ts！',
          commandExample: 'git restore --staged .env.local && git restore README.md',
          realGitNote:
            'git restore 是 Git 2.23 与 git switch 同步引入的现代命令，用来接替旧写法 git reset HEAD <file> 和 git checkout -- <file>。注意：git restore <file> 会直接丢弃工作区未提交的改动且不可逆，执行前建议先用 git diff 确认！',
          note: '本关目标：撤出暂存区里的 .env.local、还原工作区的 README.md，然后把 src/app.ts 干净提交为 C2。',
        },
      ],
      hints: [
        '先输入 git status 观察已暂存和未暂存的文件状态。',
        '把 .env.local 撤出暂存区：git restore --staged .env.local。',
        '丢弃 README.md 的误改：git restore README.md，最后运行 git commit -m "fix: clean commit"！',
      ],
    },
    {
      id: 'work-2',
      chapterId: 'workspace-practice',
      order: 3,
      title: 'Reset 三兄弟：--hard 彻底回退',
      subtitle: '理解 --soft / --mixed / --hard 的区别，连同错误代码一起干净回滚',
      optimalSteps: 1,
      setupSteps: [],
      setupShellSteps: [
        'echo "// broken experiment" >> src/app.ts',
        'git add src/app.ts',
        'git commit -m "wip: broken"',
      ],
      goalSteps: ['git reset --hard HEAD~1'],
      solutionSteps: ['git reset --hard HEAD~1'],
      compareOptions: {
        compareHead: true,
        requireCleanWorkingTree: true,
        expectedHeadFiles: {
          'src/app.ts': { excludes: ['broken experiment'] },
        },
      },
      introSlides: [
        {
          title: '--soft、--mixed 与 --hard 的真正区别',
          body: 'C2 提交了一段有问题的实验代码。git reset --soft 只移指针并保留暂存区；默认的 --mixed 会清空暂存区但保留工作区文件修改；只有 --hard 会把指针、暂存区与工作区文件全部重置回目标提交！',
          commandExample: 'git reset --hard HEAD~1',
          realGitNote:
            '真实使用中执行 git reset --hard 要格外谨慎：它没有本工作台的 undo 后悔药！已提交的内容还能靠 git reflog 救回，但工作区里“尚未提交”的已追踪文件改动会被永久销毁；而未追踪的新文件（untracked）不会被 reset --hard 删除。',
          note: '本关目标：将 main 回退到 C1，且工作区必须干净（src/app.ts 中不再包含 broken experiment）。',
        },
      ],
      hints: [
        '可以先用 git show HEAD 看看 C2 改了什么。',
        '运行 git reset --hard HEAD~1 一步把指针和工作区文件都重置回 C1。',
      ],
    },
    {
      id: 'work-3',
      chapterId: 'workspace-practice',
      order: 4,
      title: '临时救火：git stash 保存现场',
      subtitle: '特性开发写到一半需要切回主干紧急提交，用 stash 无损暂存工作现场',
      optimalSteps: 4,
      setupSteps: [],
      setupShellSteps: [
        'git switch -c feat',
        'echo "// half-done feature" >> src/app.ts',
      ],
      goalSteps: [
        'git stash',
        'git switch main',
        'git commit -m "hotfix: urgent"',
        'git switch feat',
        'git stash pop',
        'git add src/app.ts',
        'git commit -m "feat: done"',
      ],
      solutionSteps: [
        'git stash',
        'git switch main',
        'git commit -m "hotfix: urgent"',
        'git switch feat',
        'git stash pop',
        'git add src/app.ts',
        'git commit -m "feat: done"',
      ],
      compareOptions: {
        compareHead: true,
        requireCleanWorkingTree: true,
        expectedHeadFiles: {
          'src/app.ts': { includes: ['half-done feature'] },
        },
      },
      introSlides: [
        {
          title: '工作写到一半，突然要切分支救火',
          body: '你在 feat 分支上修改了 src/app.ts 但还没准备好提交，此时主干 main 需要紧急提交一次修复。用 git stash 把未完成改动收进“抽屉”，切回 main 干完活，再切回 feat 执行 git stash pop 恢复现场并提交！',
          commandExample: 'git stash && git switch main',
          realGitNote:
            '本关在 main 上可以直接 git commit 模拟热修复，真实 Git 中需要先改文件并 git add 才能提交。此外默认 git stash 只保存已追踪文件；若包含未追踪文件需用 git stash -u。多条暂存可用 git stash list 查看，想恢复同时保留记录可用 git stash apply，用完再 git stash drop 清理。',
          note: '本关目标：在 main 上新增一次紧急提交，再切回 feat 恢复 stash 里的修改并干净提交到 feat。',
        },
      ],
      hints: [
        '先暂存当前未完成的修改：git stash。',
        '切到 main 提交热修复：git switch main && git commit。',
        '切回 feat 取出改动并提交：git switch feat && git stash pop && git add src/app.ts && git commit。',
      ],
    },
    {
      id: 'work-4',
      chapterId: 'workspace-practice',
      order: 5,
      title: '直面合并冲突：手解 Conflict',
      subtitle: '触发真实三路合并冲突，用内置 nano 编辑器清理冲突标记并完成合并提交',
      optimalSteps: 1,
      setupSteps: [],
      setupShellSteps: [
        'git switch -c feat',
        'echo "export const version = \\"2.0-feat\\";" > src/version.ts',
        'git add src/version.ts',
        'git commit -m "feat: bump version"',
        'git switch main',
        'echo "export const version = \\"2.0-main\\";" > src/version.ts',
        'git add src/version.ts',
        'git commit -m "main: bump version"',
      ],
      goalSteps: [
        'git merge feat',
        'echo "export const version = \\"2.0-release\\";" > src/version.ts',
        'git add src/version.ts',
        'git commit -m "merge: resolve version conflict"',
      ],
      solutionSteps: [
        'git merge feat',
        'echo "export const version = \\"2.0-release\\";" > src/version.ts',
        'git add src/version.ts',
        'git commit -m "merge: resolve version conflict"',
      ],
      compareOptions: {
        compareHead: true,
        requireNoConflicts: true,
        requireCleanWorkingTree: true,
        expectedHeadFiles: {
          'src/version.ts': {
            includes: ['version'],
            excludes: ['<<<<<<<', '=======', '>>>>>>>'],
          },
        },
      },
      introSlides: [
        {
          title: '当两个分支改了同一行代码',
          body: 'main 和 feat 都修改了 src/version.ts。执行 git merge feat 会触发真实合并冲突，提示符会亮起 |MERGING 警告。你可以用内置编辑器 `nano src/version.ts` 删除冲突标记并按 Ctrl+S 保存，再执行 git add 与 git commit 完成合并！',
          commandExample: 'git merge feat  →  nano src/version.ts  →  git add src/version.ts && git commit',
          realGitNote:
            '本工作台内置的 nano 用 Ctrl+S 保存、Esc 退出，且 git add 会帮你拦截残留的冲突标记。真实终端里的 nano 是 Ctrl+O 保存、Ctrl+X 退出（日常更常用 VS Code / IDE 合并视图）；最关键的是，真实 git add 不会拦截残留的 <<<<<<< 冲突标记，提交前务必用 git diff --check 自查！',
          note: '本关目标：合并 feat 到 main，彻底清理 src/version.ts 中的冲突标记并保留 version 声明，完成合并提交。',
        },
      ],
      hints: [
        '第 1 步：运行 git merge feat，观察终端的 CONFLICT 提示和 |MERGING 状态。',
        '第 2 步：运行 nano src/version.ts，删掉 <<<<<<< / ======= / >>>>>>> 行并保留一行干净的 export const version = ...，按 Ctrl+S 保存、Esc 退出。',
        '第 3 步：运行 git add src/version.ts && git commit 完成合并提交！',
      ],
    },
    {
      id: 'work-abort',
      chapterId: 'workspace-practice',
      order: 6,
      title: '安全撤退：git merge --abort',
      subtitle: '合并遭遇意外冲突时一键中止恢复现场，改用 cherry-pick 精准摘取所需修复',
      optimalSteps: 3,
      setupSteps: [],
      setupShellSteps: [
        'git switch -c legacy',
        'echo "export const version = \\"1.0-legacy\\";" > src/version.ts',
        'git add src/version.ts',
        'git commit -m "legacy: rewrite version"',
        'echo "export const safeFix = true;" > src/hotfix.ts',
        'git add src/hotfix.ts',
        'git commit -m "fix: standalone hotfix"',
        'git switch main',
        'echo "export const version = \\"2.0-main\\";" > src/version.ts',
        'git add src/version.ts',
        'git commit -m "main: bump version 2.0"',
      ],
      goalSteps: ['git cherry-pick C3'],
      solutionSteps: ['git merge legacy', 'git merge --abort', 'git cherry-pick C3'],
      compareOptions: {
        compareHead: true,
        requireNoConflicts: true,
        requireCleanWorkingTree: true,
        requiredExecutedSubcommands: ['merge', 'cherry-pick'],
        expectedHeadFiles: {
          'src/version.ts': { includes: ['2.0-main'], excludes: ['<<<<<<<'] },
          'src/hotfix.ts': { includes: ['safeFix'] },
        },
      },
      introSlides: [
        {
          title: '遇到棘手冲突，先安全撤退！',
          body: '你本想把 legacy 分支合并到 main，但执行 git merge legacy 后发现 C2 改写旧版配置引发了冲突——其实你只需要 legacy 上独立的修复提交 C3！立刻运行 git merge --abort 完整恢复合并前状态，再改用 git cherry-pick C3 精准合入！',
          commandExample: 'git merge legacy  →  git merge --abort  →  git cherry-pick C3',
          realGitNote:
            '在真实开发中，遇到超出预期的合并或变基冲突时，不要慌张硬改：git merge --abort、git rebase --abort 和 git cherry-pick --abort 都是你的“紧急逃生舱”，能瞬间将工作区与暂存区恢复到操作前的干净状态。',
          note: '本关目标：先尝试 git merge legacy 触发冲突，再用 git merge --abort 安全撤退，最后用 git cherry-pick C3 只带回热修复！',
        },
      ],
      hints: [
        '第 1 步：输入 git merge legacy，看到 src/version.ts 冲突并进入 |MERGING 状态。',
        '第 2 步：输入 git merge --abort 放弃这次合并，工作区瞬间恢复干净。',
        '第 3 步：输入 git cherry-pick C3，干净摘取不冲突的热修复提交！',
      ],
    },
    {
      id: 'work-5',
      chapterId: 'workspace-practice',
      order: 7,
      title: '时光救援：git reflog 找回误删提交',
      subtitle: '不慎 reset --hard 丢掉了刚写好的提交？用 reflog 定位提交并一键复活',
      optimalSteps: 1,
      setupSteps: [],
      setupShellSteps: [
        'echo "// precious work" >> src/app.ts',
        'git add src/app.ts',
        'git commit -m "feat: precious work"',
        'git reset --hard HEAD~1',
      ],
      goalSteps: ['git reset --hard C2'],
      solutionSteps: ['git reflog', 'git reset --hard C2'],
      compareOptions: {
        compareHead: true,
        requireCleanWorkingTree: true,
        expectedHeadFiles: {
          'src/app.ts': { includes: ['precious work'] },
        },
      },
      introSlides: [
        {
          title: 'Git 里的后悔药：reflog',
          body: '糟糕！刚刚误操作了 git reset --hard HEAD~1，把包含辛辛苦苦写的 precious work 的提交从 main 上抹掉了！好在 Git 的 reflog 记录了 HEAD 的每一次足迹。输入 git reflog 找到那个失踪的提交 ID，再用 git reset --hard 把它救回来！',
          commandExample: 'git reflog && git reset --hard C2',
          realGitNote:
            '真实 Git 中 git reflog 显示的是短哈希与引用编号（如 a1b2c3d HEAD@{1}: commit: ...），可以直接用 git reset --hard HEAD@{1} 恢复。注意 reflog 仅保存在本地（不会随 push 上传），且不可达提交在过期后（默认约 30–90 天）会被 Git 垃圾回收。',
          note: '本关目标：找回包含 precious work 的提交 C2，让 main 和工作区恢复到 C2。',
        },
      ],
      hints: [
        '先输入 git reflog，在历史足迹中找到包含 precious work 的提交 ID（C2）。',
        '运行 git reset --hard C2，瞬间把 main 和 src/app.ts 一起救回来！',
      ],
    },
  ],
};
