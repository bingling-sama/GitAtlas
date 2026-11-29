import type { IntroSlide } from '@/levels/schema';

export interface ChapterTranslation {
  title: string;
  subtitle: string;
}

export interface LevelTranslation {
  title: string;
  subtitle: string;
  introSlides: IntroSlide[];
  hints: string[];
}

export const CHAPTERS_EN: Record<string, ChapterTranslation> = {
  intro: {
    title: 'Introduction Sequence',
    subtitle: 'Core fundamentals: commit, branch, merge, and rebase',
  },
  rampup: {
    title: 'Ramping Up',
    subtitle: 'Detached HEAD, relative refs, and reversing changes',
  },
  move: {
    title: 'Moving Work Around',
    subtitle: 'Cherry-pick and interactive rebase like building blocks',
  },
  mixed: {
    title: 'A Mixed Bag',
    subtitle: 'Juggling commits, milestone tags, and git describe',
  },
  advanced: {
    title: 'Advanced Topics',
    subtitle: 'Multi-branch rebasing, second parents, and tangled trees',
  },
  'remote-push-pull': {
    title: 'Push & Pull — Remotes',
    subtitle: 'Cloning, remote tracking branches, fetch, pull, and push',
  },
  'remote-advanced': {
    title: 'To Origin and Beyond',
    subtitle: 'Multi-branch integration, tracking, and refspec syntax',
  },
  'modern-workflow': {
    title: 'Modern Git Workflows',
    subtitle: 'git switch, --no-ff, wrong-branch rescue, hotfixes, squash & PR rebasing',
  },
  'workspace-practice': {
    title: 'Working Tree & Conflict Lab',
    subtitle: 'Selective staging, restore, reset modes, stash, conflict abort & reflog recovery',
  },
  'debug-forensics': {
    title: 'Debugging & History Forensics',
    subtitle: 'Track down buggy commits with git blame, log, and binary-search bisect',
  },
  'challenges-builtin': {
    title: 'Featured Challenges',
    subtitle: 'Real-world dirty workspace cleanup, history rewriting, conflict & remote coordination',
  },
  'challenges-community': {
    title: 'Community Challenges',
    subtitle: 'Scenario challenges contributed by the community via GitHub Pull Requests',
  },
};

export const LEVELS_EN: Record<string, LevelTranslation> = {
  // Chapter 1: Intro (4)
  'intro-1': {
    title: 'Introduction to Git Commits',
    subtitle: 'Create your first pair of commits on main',
    introSlides: [
      {
        title: 'Welcome to GitAtlas',
        body: 'On the left is an authentic Git terminal; on the right is a live graph-paper DAG visualization. The yellow sticky note in the top-right shows your target commit tree.',
      },
      {
        title: 'What is a Commit?',
        body: 'A commit captures a lightweight snapshot of your project. Running git commit creates a new node above HEAD and advances your active branch.',
        commandExample: 'git commit',
        realGitNote:
          'To focus on graph topology, this sandbox allows bare git commit without file edits and uses short IDs like C1/C2. In real Git, you must edit files and stage them with git add <file> first (empty commits are rejected), pass -m "message" (or Git opens your text editor), and commit IDs are 40-char SHA hashes (e.g. a1b2c3d...). Chapter 9 covers the full working-tree and staging workflow.',
        note: 'Objective: Run git commit twice to advance main to C3.',
      },
    ],
    hints: [
      'Type git commit in the left terminal and press Enter.',
      'Run git commit a second time (you can press ↑ to reuse the last command).',
    ],
  },
  'intro-2': {
    title: 'Branching in Git',
    subtitle: 'Spin up a lightweight parallel line of work',
    introSlides: [
      {
        title: 'Branches Are Just Pointers',
        body: 'A Git branch is simply a movable pointer to a commit node. Creating branches is nearly instantaneous—branch early and often.',
        commandExample: 'git branch bugFix',
      },
      {
        title: 'Create and Switch in One Step',
        body: 'Creating a branch keeps HEAD on main. Switch to it with git checkout bugFix (or modern git switch bugFix), or combine both actions in a single command!',
        commandExample: 'git checkout -b bugFix   # or git switch -c bugFix',
        note: 'Objective: Create a branch named bugFix and check it out.',
      },
    ],
    hints: [
      'Run git branch bugFix, then git checkout bugFix.',
      'Pro tip: git checkout -b bugFix (or git switch -c bugFix) does both in one step!',
    ],
  },
  'intro-3': {
    title: 'Merging in Git',
    subtitle: 'Combine two diverged branches into one history',
    introSlides: [
      {
        title: 'Joining Diverged Work with Merge',
        body: 'When main and bugFix each gain separate commits, git merge creates a special commit with two parents that ties both histories back together.',
        commandExample: 'git merge bugFix',
        realGitNote:
          'Because no files were modified here, the merge succeeds automatically. In real projects, creating a merge commit usually opens your editor to confirm the merge message, and if both branches changed the same lines of a file, Git pauses for manual conflict resolution (practiced in Chapter 9).',
      },
      {
        title: 'Your Mission',
        body: '1. Create and switch to bugFix, then commit once;\n2. Switch back to main and commit once;\n3. Merge bugFix into main.',
        note: 'Watch the green dashed line on the merge commit—it points to the second parent!',
      },
    ],
    hints: [
      'Start with git checkout -b bugFix, then git commit.',
      'Switch back with git checkout main and run git commit.',
      'Finish on main by running git merge bugFix.',
    ],
  },
  'intro-4': {
    title: 'Rebasing in Git',
    subtitle: 'Replay branch commits cleanly on top of main',
    introSlides: [
      {
        title: 'Linear History with Rebase',
        body: 'Instead of creating a merge diamond, git rebase copies a sequence of commits and replays them neatly on top of another branch, keeping history straight.',
        commandExample: 'git rebase main',
        realGitNote:
          "The canvas labels replayed commits as C2' to show lineage, but real Git assigns brand-new SHA hashes. If a replayed commit hits file conflicts, Git pauses so you can fix them, run git add, and continue with git rebase --continue (or --abort). Never rebase commits already pushed to a shared branch.",
      },
      {
        title: 'Your Mission',
        body: '1. Create bugFix and commit once;\n2. Switch to main and commit once;\n3. Switch back to bugFix and rebase it onto main.',
        note: "Notice the old C2 fades into an orphan commit while a fresh copy C2' appears on top!",
      },
    ],
    hints: [
      'Build the fork: git checkout -b bugFix -> git commit -> git checkout main -> git commit.',
      'Switch back: git checkout bugFix.',
      'Run git rebase main to replay bugFix onto main.',
    ],
  },

  // Chapter 2: Rampup (4)
  'rampup-1': {
    title: 'Detaching HEAD',
    subtitle: 'Point HEAD directly at a commit instead of a branch',
    introSlides: [
      {
        title: 'How HEAD Works',
        body: 'Normally HEAD attaches to a branch name (HEAD -> bugFix). Checking out a commit directly detaches HEAD so it points straight to that commit.',
        commandExample: 'git checkout C4',
        realGitNote:
          'In real Git, you pass a commit hash prefix (typically 4–7 chars, e.g. git checkout a1b2c3d, or modern git switch --detach a1b2c3d). Any commits made while detached will become unreachable and eventually garbage-collected if you switch away without creating a branch (git switch -c <name>).',
      },
      {
        title: 'Watch the Terminal Prompt',
        body: 'In detached state, your terminal prompt switches from (bugFix) to yellow double parentheses ((C4)), and the HEAD badge attaches directly to the commit node.',
        note: 'Objective: Detach HEAD from bugFix and point it directly at C4.',
      },
    ],
    hints: [
      'Run git checkout C4 (or git switch -d C4) to point HEAD directly at C4.',
    ],
  },
  'rampup-2': {
    title: 'Relative Refs (^)',
    subtitle: 'Step upward through parents without memorizing hashes',
    introSlides: [
      {
        title: 'Navigating Relative to Branches',
        body: 'In real repos hashes are 40 characters long. Use the caret operator ^ to step up one parent: bugFix^ means the parent of bugFix, and main^^ steps up twice.',
        commandExample: 'git checkout bugFix^',
        realGitNote:
          'In real terminals, Windows CMD treats ^ as an escape character (requiring bugFix^^ or "bugFix^"), and some zsh setups treat ^ as a glob operator. Quoting "bugFix^" or using bugFix~1 for first-parent steps is safer.',
        note: 'Objective: Move HEAD to the parent of bugFix (C3).',
      },
    ],
    hints: ['Run git checkout bugFix^ or git checkout HEAD^ to move up one commit.'],
  },
  'rampup-3': {
    title: 'Relative Refs #2 (~) & Force Branch',
    subtitle: 'Jump multiple ancestors with ~N and reposition branches with branch -f',
    introSlides: [
      {
        title: 'Jump Multiple Parents with ~N',
        body: 'Need to climb several commits at once? HEAD~3 jumps up 3 first-parents in one clean token—much nicer than typing ^^^.',
        commandExample: 'git checkout HEAD~3',
      },
      {
        title: 'Force-Moving Branches: git branch -f',
        body: 'You can reassign any branch pointer directly to another commit using the -f flag.',
        commandExample: 'git branch -f main HEAD',
        realGitNote:
          'In real Git, git branch -f refuses to move the currently checked-out branch—you must switch away (or detach HEAD) first, or use git reset to move the active branch.',
        note: 'Objective: Move main to C6, bugFix to C0, and detach HEAD at C1.',
      },
    ],
    hints: [
      'Move main to C6: git branch -f main HEAD (or git branch -f main C6).',
      'Move bugFix to C0: git branch -f bugFix HEAD~4 (or git branch -f bugFix C0).',
      'Move HEAD to C1: git checkout HEAD~3 (or git checkout C1).',
    ],
  },
  'rampup-4': {
    title: 'Reversing Changes: Reset vs Revert',
    subtitle: 'Know when to rewrite local history and when to safely revert',
    introSlides: [
      {
        title: 'Reset: Rewriting Local History',
        body: 'git reset HEAD~1 moves your branch pointer backward as if the last commit never happened. Great for unpushed local work.',
        commandExample: 'git reset HEAD~1',
      },
      {
        title: 'Revert: Safely Undoing Shared History',
        body: 'Once commits are pushed to teammates (like the pushed branch), use git revert to create a new commit that reverses the changes without erasing history.',
        commandExample: 'git revert HEAD',
        realGitNote:
          "In real Git, bare git reset HEAD~1 defaults to --mixed: it moves the branch back and unstages changes while keeping file edits in your working tree (use --hard to discard edits too). Meanwhile, git revert opens your editor to confirm the commit message (pass --no-edit to skip) and creates a new SHA hash rather than C3'.",
        note: 'Objective: Undo the latest commit on both local (using reset) and pushed (using revert).',
      },
    ],
    hints: [
      'Switch to local: git checkout local, then git reset HEAD~1.',
      'Switch to pushed: git checkout pushed, then git revert HEAD.',
    ],
  },

  // Chapter 3: Move (2)
  'move-1': {
    title: 'Cherry-pick Intro',
    subtitle: 'Pick specific commits from anywhere and copy them to HEAD',
    introSlides: [
      {
        title: 'Take Only the Commits You Want',
        body: 'git cherry-pick copies one or more commits from any branch directly onto your current HEAD in exact order—ideal for pulling targeted fixes.',
        commandExample: 'git cherry-pick C3 C5 C7',
        realGitNote:
          'In real repos, you pass commit hashes (e.g. git cherry-pick a1b2c3d f4e5d6c) or ranges like A..B. If a picked commit conflicts with the current branch, Git pauses for you to fix conflicts, git add, and run git cherry-pick --continue (or --abort).',
        note: 'Objective: Copy C3, C5, and C7 onto main in that order.',
      },
    ],
    hints: [
      'Make sure HEAD is on main.',
      'A single command solves it: git cherry-pick C3 C5 C7.',
    ],
  },
  'move-2': {
    title: 'Interactive Rebase (-i)',
    subtitle: 'Visually reorder commits and drop noisy debug history',
    introSlides: [
      {
        title: 'Polish Your History Visually',
        body: 'Before opening a PR, you often want to drop temporary debug commits and tidy commit order. Running git rebase -i HEAD~4 opens our visual rebase checklist.',
        commandExample: 'git rebase -i HEAD~4',
        realGitNote:
          'Our visual dialog displays newest commits on top (matching the DAG) and supports pick, reword, squash, fixup, and drop. In real Git, rebase -i opens a plain-text todo list in your editor (Vim/Nano/VS Code) in reverse order (oldest at top, replayed top-to-bottom), and also supports edit (pause to amend files).',
        note: 'Objective: Interactive rebase onto C1—drop C3 and reorder the remaining commits as C2 -> C5 -> C4.',
      },
    ],
    hints: [
      'Run git rebase -i HEAD~4 (or git rebase -i C1) to open the modal.',
      'Click the trash icon on C3 to drop it, move C5 above C4, and click Apply Rebase!',
    ],
  },

  // Chapter 4: Mixed (5)
  'mixed-1': {
    title: 'Grabbing Just 1 Commit',
    subtitle: 'Skip debug logs and bring only the real fix to main',
    introSlides: [
      {
        title: 'Leave Debug Commits Behind',
        body: 'While hunting a bug on bugFix you committed two debug print statements (C2, C3) before the actual fix (C4). Bring only C4 onto main.',
        commandExample: 'git checkout main && git cherry-pick C4',
        note: 'Objective: Update main so it contains only the fix commit C4.',
      },
    ],
    hints: [
      'Switch to main: git checkout main.',
      'Copy just C4: git cherry-pick C4.',
    ],
  },
  'mixed-2': {
    title: 'Juggling Commits #1',
    subtitle: 'Modify an older commit using rebase -i and commit --amend',
    introSlides: [
      {
        title: 'Editing the Second-to-Last Commit',
        body: 'You need to tweak C2 even though C3 is already stacked on top. Classic move: use rebase -i to bring C2 to the tip, run git commit --amend, reorder them back, then advance main!',
        commandExample: 'git commit --amend',
        realGitNote:
          'In real Git you do NOT need to reorder commits twice! Run git rebase -i HEAD~2 once, change pick to edit (or e) on C2, let Git pause there, edit files + git add + git commit --amend, then run git rebase --continue. Also, real commit --amend without -m opens your editor (use --no-edit to keep the message).',
        note: 'Objective: Amend C2 while keeping C2 -> C3 order on caption and advancing main to match.',
      },
    ],
    hints: [
      'Step 1: git rebase -i HEAD~2 and move C2 below C3 so C2 replays last (at the tip).',
      "Step 2: Run git commit --amend to revise C2'.",
      'Step 3: Run git rebase -i HEAD~2 again to restore C2 before C3.',
      'Step 4: Run git branch -f main caption.',
    ],
  },
  'mixed-3': {
    title: 'Juggling Commits #2',
    subtitle: 'A cleaner alternative using cherry-pick instead of two rebases',
    introSlides: [
      {
        title: 'Simpler Workflow with Cherry-pick',
        body: 'Instead of juggling two interactive rebases, switch to main, cherry-pick C2, amend it right there, and cherry-pick C3 on top!',
        commandExample: 'git cherry-pick C2',
        realGitNote:
          'In real usage, edit and git add your changes before running git commit --amend; if you only want to update the commit message, run git commit --amend -m "new message".',
        note: 'Objective: Build the amended C2 followed by C3 directly on main.',
      },
    ],
    hints: [
      'Switch to main: git checkout main.',
      'Run: git cherry-pick C2 -> git commit --amend -> git cherry-pick C3.',
    ],
  },
  'mixed-4': {
    title: 'Git Tags',
    subtitle: 'Pin immutable version milestones to specific commits',
    introSlides: [
      {
        title: 'Branches Move, Tags Stay Put',
        body: 'A Git tag permanently anchors a release name (like v1) to a commit. You can also check out any tag directly to inspect that version.',
        commandExample: 'git tag v1 C2',
        realGitNote:
          'This creates a lightweight tag. For official releases, teams prefer annotated tags (git tag -a v1.0 -m "Release notes") that store author, date, and message. Also, git push does not push tags by default—run git push origin v1.0 or git push --tags.',
        note: 'Objective: Tag C1 as v0, tag C2 as v1, and check out v1.',
      },
    ],
    hints: [
      'Create the tags: git tag v0 C1 and git tag v1 C2.',
      'Check out v1: git checkout v1.',
    ],
  },
  'mixed-5': {
    title: 'Git Describe',
    subtitle: 'Measure how far a commit is from the nearest release tag',
    introSlides: [
      {
        title: 'Where Am I Relative to Releases?',
        body: 'git describe <ref> walks backward to the closest tag and outputs <tag>-<numCommits>-g<hash> (e.g. v1-2-gC4)—great for automated build versions.',
        commandExample: 'git describe bugFix',
        realGitNote:
          'In real Git, git describe only matches annotated tags (git tag -a) by default; if your repo only has lightweight tags (git tag v1), you must pass git describe --tags or it will fail.',
        note: 'Objective: Try running git describe in the terminal, then make one git commit to finish!',
      },
    ],
    hints: [
      'Run git describe main or git describe bugFix to inspect the output.',
      'Finish the level by running git commit!',
    ],
  },

  // Chapter 5: Advanced (3)
  'advanced-1': {
    title: 'Rebasing Multiple Branches',
    subtitle: 'Stack three diverged branches into one clean linear chain',
    introSlides: [
      {
        title: 'Two-Argument Rebase Shortcut',
        body: 'git rebase <onto> <branch> automatically checks out <branch> first and replays it onto <onto>—saving extra checkout steps!',
        commandExample: 'git rebase main bugFix',
        note: 'Objective: Stack bugFix, side, and another sequentially onto main, then fast-forward main to the tip.',
      },
    ],
    hints: [
      'Step 1: git rebase main bugFix.',
      'Step 2: git rebase bugFix side.',
      'Step 3: git rebase side another.',
      'Step 4: git rebase another main.',
    ],
  },
  'advanced-2': {
    title: 'Multiple Parents (^2)',
    subtitle: 'Follow the second parent edge of a merge commit',
    introSlides: [
      {
        title: 'Choosing Which Parent Edge to Follow',
        body: 'Merge commits have two parents: ^ follows the first parent, while ^2 follows the green dashed merge edge into the merged-in branch! You can chain modifiers like HEAD~^2~2.',
        commandExample: 'git branch bugWork HEAD~^2~2',
        note: 'Objective: Create a branch named bugWork at C2 using chained relative refs!',
      },
    ],
    hints: [
      'HEAD~ reaches merge commit C6; HEAD~^2 follows the second parent to C4.',
      'Two more steps back reaches C2: git branch bugWork HEAD~^2~2!',
    ],
  },
  'advanced-3': {
    title: 'Branch Spaghetti',
    subtitle: 'Main-track finale: untangle and reorder three interwoven branches',
    introSlides: [
      {
        title: 'Main Track Capstone',
        body: 'Branches one, two, and three each need a specific sequence of commits from across the graph. Combine checkout, cherry-pick, and branch -f to arrange everything cleanly!',
        note: 'Inspect the goal tree carefully to verify each branch order.',
      },
    ],
    hints: [
      'On one: git checkout one, then git cherry-pick C4 C3 C2.',
      'On two: git checkout two, then git cherry-pick C5 C4 C3 C2.',
      'Finally move three: git branch -f three C2.',
    ],
  },

  // Chapter 6: Remote Push & Pull (8)
  'remote-1': {
    title: 'Clone Intro',
    subtitle: 'Connect your local notebook to a remote origin repository',
    introSlides: [
      {
        title: 'Welcome to Dual-Sheet Remote Mode',
        body: 'Remote levels unfold a second graph sheet on the right representing origin. Running git clone links local and origin and creates the remote tracking branch o/main.',
        commandExample: 'git clone',
        realGitNote:
          'In real Git, git clone requires a repository URL (e.g. git clone https://github.com/user/repo.git or an SSH URL) and creates a new local directory. Also, remote tracking branches are named origin/main—GitAtlas shortens origin/ to o/ to keep the graph compact.',
        note: 'Objective: Run git clone and watch the remote origin sheet appear!',
      },
    ],
    hints: ['Type git clone and press Enter.'],
  },
  'remote-2': {
    title: 'Remote Branches (o/main)',
    subtitle: 'Understand read-only remote tracking refs and detached HEAD',
    introSlides: [
      {
        title: 'What is o/main?',
        body: 'Short for origin/main, o/main mirrors the last known position of main on the remote server.',
      },
      {
        title: 'Why You Cannot Commit Directly on o/main',
        body: 'Checking out o/main puts you in detached HEAD mode because remote tracking branches only advance when talking to origin via fetch, pull, or push.',
        commandExample: 'git checkout o/main',
        realGitNote:
          'In real Git, write origin/main (not o/main). In daily work you rarely commit in detached HEAD—instead, create a local tracking branch first: git switch -c feat origin/feat.',
        note: 'Objective: Make a commit on main, then check out o/main and make another commit.',
      },
    ],
    hints: [
      'Run git commit on main to create C2.',
      'Run git checkout o/main (HEAD detaches), then run git commit to create C3.',
    ],
  },
  'remote-3': {
    title: 'Git Fetchin’',
    subtitle: 'Download new commits from origin without touching local main',
    introSlides: [
      {
        title: 'Syncing Remote State Safely',
        body: 'Teammates pushed C2 and C3 to origin. git fetch downloads those commits to your local repo and advances o/main—without modifying your local main branch.',
        commandExample: 'git fetch',
        realGitNote:
          'In real Git, git fetch updates origin/* refs. If branches are deleted on the remote server, bare git fetch leaves stale origin/<branch> refs locally unless you run git fetch --prune (or -p).',
        note: 'Objective: Run git fetch to pull down remote history and update o/main.',
      },
    ],
    hints: ['Simply run git fetch.'],
  },
  'remote-4': {
    title: 'Git Pullin’',
    subtitle: 'Fetch remote updates and integrate them in one command',
    introSlides: [
      {
        title: 'Fetch + Merge = Pull',
        body: 'Fetching and merging o/main is so common that Git provides git pull as a single-command shorthand.',
        commandExample: 'git pull',
        realGitNote:
          'In real Git 2.27+, when local and remote branches have diverged and no default strategy is configured, bare git pull prompts you to choose one (git pull --no-rebase, git pull --rebase, or configure git config pull.rebase).',
        note: 'Objective: Use git pull to download C2 and C3 and advance local main.',
      },
    ],
    hints: ['Run git pull (or manually git fetch followed by git merge o/main).'],
  },
  'remote-5': {
    title: 'Faking Teamwork',
    subtitle: 'Simulate teammates pushing while you commit locally',
    introSlides: [
      {
        title: 'Simulating Teammates Locally',
        body: 'Our sandbox command git fakeTeamwork [branch] [count] lets you simulate teammates pushing new commits onto origin.',
        commandExample: 'git fakeTeamwork 2',
        realGitNote:
          'git fakeTeamwork is a sandbox-only teaching command and does NOT exist in real Git! In real projects, remote commits come from teammates running git push or merging Pull Requests on GitHub/GitLab.',
        note: 'Objective: 1. git clone; 2. git fakeTeamwork 2; 3. git commit locally; 4. git pull to merge.',
      },
    ],
    hints: ['Run in sequence: git clone -> git fakeTeamwork 2 -> git commit -> git pull.'],
  },
  'remote-6': {
    title: 'Git Pushin’',
    subtitle: 'Publish your local commits to origin for teammates',
    introSlides: [
      {
        title: 'Uploading Work to Origin',
        body: 'git push uploads your new commits to origin, advancing both origin/main and your local mirror o/main.',
        commandExample: 'git push',
        realGitNote:
          'In real Git, the first time you push a newly created local branch with no upstream set, bare git push is rejected—run git push -u origin <branch> to set upstream tracking (or enable push.autoSetupRemote = true). Real pushes also require SSH key or HTTPS token auth.',
        note: 'Objective: Make two commits on main, then git push them to origin.',
      },
    ],
    hints: ['Run git commit twice, then run git push.'],
  },
  'remote-7': {
    title: 'Diverged History',
    subtitle: 'Resolve a rejected non-fast-forward push with pull --rebase',
    introSlides: [
      {
        title: 'Why Was My Push Rejected?',
        body: 'While you committed C2 locally, a teammate pushed C3 to origin/main. Pushing directly is rejected (non-fast-forward) to protect their work.',
      },
      {
        title: 'Rebase onto Latest Remote, Then Push',
        body: 'Run git pull --rebase (fetch + rebase o/main) to replay C2 cleanly on top of C3, then push!',
        commandExample: 'git pull --rebase && git push',
        realGitNote:
          'In real teamwork, if your commits touch the same lines as your teammate’s, git pull --rebase pauses for conflict resolution: fix conflicts, run git add and git rebase --continue, then git push.',
        note: 'Objective: Rebase your local commit onto origin/main and push.',
      },
    ],
    hints: [
      "Run git pull --rebase to replay C2 on top of C3 as C2'.",
      'Then run git push to publish to origin!',
    ],
  },
  'remote-8': {
    title: 'Locked Main',
    subtitle: 'Respect protected main by pushing your work on a feature branch',
    introSlides: [
      {
        title: 'Real-World Rule: Protected Main',
        body: 'Notice the lock icon on origin/main—direct pushes are blocked by branch protection! You accidentally committed C2 on local main. How do you recover cleanly?',
        commandExample: 'git checkout -b feature',
        realGitNote:
          'In real Git the remote tracking branch is origin/main. When pushing a new feature branch for the first time, use git push -u origin feature to set tracking, then open a Pull Request / Merge Request on GitHub or GitLab to merge into protected main.',
        note: 'Objective: 1. Create a feature branch at C2; 2. Reset local main back to o/main; 3. Push feature to origin.',
      },
    ],
    hints: [
      'Step 1: git checkout -b feature.',
      'Step 2: git branch -f main o/main.',
      'Step 3: git push origin feature!',
    ],
  },

  // Chapter 7: Advanced Remote (8)
  'remote-9': {
    title: 'Push Main!',
    subtitle: 'Linearly rebase three feature branches onto updated remote and push',
    introSlides: [
      {
        title: 'Multi-Branch Remote Cleanup',
        body: 'You worked across side1, side2, and side3 while origin/main moved forward. Fetch first, stack all three branches linearly onto o/main, advance main, and push!',
        commandExample: 'git fetch && git rebase o/main side1',
        note: 'Objective: Rebase side1 -> side2 -> side3 onto latest o/main, fast-forward main, and push.',
      },
    ],
    hints: [
      'Start with git fetch to update o/main.',
      'Chain: git rebase o/main side1 -> git rebase side1 side2 -> git rebase side2 side3.',
      'Advance main and publish: git rebase side3 main -> git push!',
    ],
  },
  'remote-10': {
    title: 'Merging with Remotes',
    subtitle: 'Integrate three feature branches using a merge-preserving workflow',
    introSlides: [
      {
        title: 'Merge vs Rebase Team Styles',
        body: 'Some teams prefer preserving branch merge history instead of rebasing. Pull remote updates into main, merge side1, side2, and side3 in order, then push!',
        commandExample: 'git merge side1',
        note: 'Objective: On main, pull remote changes, merge side1, side2, and side3, then push.',
      },
    ],
    hints: [
      'Already on main: run git pull first.',
      'Then run: git merge side1 -> git merge side2 -> git merge side3 -> git push!',
    ],
  },
  'remote-11': {
    title: 'Remote Tracking',
    subtitle: 'Bind a custom-named local branch to track o/main',
    introSlides: [
      {
        title: 'Any Branch Can Track o/main',
        body: 'main is not the only branch allowed to push to origin/main! Using git checkout -b side o/main (or git branch -u o/main side) binds side directly to o/main.',
        commandExample: 'git checkout -b side o/main',
        realGitNote:
          'In real Git (2.0+), push.default defaults to simple: when your local branch (side) tracks a differently named remote branch (origin/main), bare git push will FAIL! You must run git push origin HEAD:main (or set push.default = upstream), and use origin/main instead of o/main.',
        note: 'Objective: Create side tracking o/main, commit once, pull --rebase, and push directly to origin/main!',
      },
    ],
    hints: [
      'Step 1: git checkout -b side o/main.',
      'Step 2: git commit.',
      'Step 3: git pull --rebase, then git push!',
    ],
  },
  'remote-12': {
    title: 'Git Push Arguments',
    subtitle: 'Push specific branches with <place> without switching HEAD',
    introSlides: [
      {
        title: 'Push Without Moving HEAD',
        body: 'HEAD is currently detached at C0, but you do not need to check out main or foo! Passing git push origin <branch> pushes that local branch straight to origin.',
        commandExample: 'git push origin main',
        note: 'Objective: Leave HEAD at C0 while pushing both main and foo to origin!',
      },
    ],
    hints: ['Run git push origin main, then git push origin foo.'],
  },
  'remote-13': {
    title: 'Git Push Arguments — Expanded (src:dst)',
    subtitle: 'Use colon refspecs to push any ref to a differently named remote branch',
    introSlides: [
      {
        title: 'Colon Refspec: <source>:<destination>',
        body: 'When source and destination names differ, connect them with a colon: git push origin main^:foo pushes local main^ (C2) to origin/foo!',
        commandExample: 'git push origin main^:foo',
        realGitNote:
          'In real Git, git push origin main^:foo works when foo already exists on origin. If foo does not exist yet and the source is a commit/relative ref (like main^) rather than a branch name, you must spell out refs/heads/foo (git push origin main^:refs/heads/foo) so Git knows to create a branch.',
        note: 'Objective: Push local main^ to origin/foo, and push local foo to origin/main.',
      },
    ],
    hints: [
      'Step 1: git push origin main^:foo.',
      'Step 2: git push origin foo:main.',
    ],
  },
  'remote-14': {
    title: 'Fetch Arguments',
    subtitle: 'Fetch remote commits directly into specific local branches via src:dst',
    introSlides: [
      {
        title: 'Opposite Direction from Push',
        body: 'In git fetch origin <source>:<destination>, source lives on origin while destination is a branch in your local repository!',
        commandExample: 'git fetch origin main^:foo',
        realGitNote:
          'To illustrate refspec direction, this simulator allows main^ as the fetch source. In real Git, the transfer protocol only accepts actual remote branch/tag names as <source> (e.g. git fetch origin main:foo, not main^), and refuses to update <destination> if it is your currently checked-out branch.',
        note: 'Objective: Fetch remote main^ into local foo, and fetch remote foo into local main.',
      },
    ],
    hints: [
      'Step 1: git fetch origin main^:foo.',
      'Step 2: git fetch origin foo:main.',
    ],
  },
  'remote-15': {
    title: 'Source of Nothing',
    subtitle: 'Use empty-source :branch syntax to delete remote or create local branches',
    introSlides: [
      {
        title: 'Two Quirky Git Refspec Tricks',
        body: '1. git push origin :foo — pushes "nothing" to origin/foo, deleting the remote branch!\n2. git fetch origin :bar — fetches "nothing" into local bar, creating a new local branch at HEAD.',
        commandExample: 'git push origin :foo',
        realGitNote:
          'Both commands work in real Git, but they are legacy refspec idioms: in modern practice, delete remote branches with the clearer git push origin --delete foo (or -d), and create local branches with git branch bar.',
        note: 'Objective: Delete remote branch foo on origin and create local branch bar!',
      },
    ],
    hints: [
      'Delete remote foo: git push origin :foo.',
      'Create local bar: git fetch origin :bar (or git branch bar).',
    ],
  },
  'remote-16': {
    title: 'Pull Arguments',
    subtitle: 'Remote finale: combine refspec fetch and merge in one pull command',
    introSlides: [
      {
        title: 'Pull Arguments = Fetch + Merge',
        body: 'git pull origin bar:foo simply runs:\n1. git fetch origin bar:foo (pulling remote bar into local foo)\n2. git merge foo into your currently checked-out branch!',
        commandExample: 'git pull origin bar:foo',
        realGitNote:
          'In real-world repos, colon refspecs with git pull are rarely used because they silently update another local branch (foo); running git fetch origin followed by git merge origin/bar is much more explicit and predictable.',
        note: 'Objective: Run git pull origin bar:foo followed by git pull origin main:side!',
      },
    ],
    hints: [
      'Step 1: git pull origin bar:foo.',
      'Step 2: git pull origin main:side.',
    ],
  },

  // Chapter 8: Modern Extensions (4)
  'modern-1': {
    title: 'Modern Branching with git switch',
    subtitle: 'Create, merge, and clean up a feature branch using modern Git commands',
    introSlides: [
      {
        title: 'Clearer Intent Than checkout',
        body: 'Introduced in Git 2.23, git switch focuses strictly on branches (git switch -c <name> replaces git checkout -b <name>), preventing accidental detached-HEAD confusion.',
        commandExample: 'git switch -c feat',
        realGitNote:
          'In real Git, git branch -d is a safe delete that refuses if the branch has unmerged commits—only uppercase -D force-deletes unmerged branches (this simulator treats -d and -D identically).',
        note: 'Objective: Create feat with git switch -c feat, commit once, switch back to main, merge feat, and delete feat with git branch -d feat.',
      },
    ],
    hints: [
      'Step 1: git switch -c feat -> git commit.',
      'Step 2: git switch main -> git merge feat.',
      'Step 3: git branch -d feat to clean up.',
    ],
  },
  'modern-2': {
    title: 'Wrong-Branch Commit Rescue',
    subtitle: 'Move accidental commits off main onto a new feature branch without losing work',
    introSlides: [
      {
        title: 'A Classic Everyday Mishap',
        body: 'You forgot to branch and made C2 and C3 straight on main! Do not delete your work—create feat/auth right here to keep those commits, reset main back to C1, and switch to feat/auth.',
        commandExample: 'git branch feat/auth && git reset HEAD~2',
        realGitNote:
          'In real Git, bare git reset HEAD~2 (--mixed) leaves changes in your working tree; once feat/auth anchors C3 and your working tree is clean, use git reset --hard HEAD~2 to reset main cleanly. If you use git branch -f main C1 instead, real Git requires switching to feat/auth first.',
        note: 'Objective: Have feat/auth checked out at C3 while main sits cleanly back at C1.',
      },
    ],
    hints: [
      'Anchor your commits: git branch feat/auth.',
      'Move main back to C1: git reset HEAD~2 (or git branch -f main C1).',
      'Switch over: git switch feat/auth!',
    ],
  },
  'modern-3': {
    title: 'Production Hotfix & Backport',
    subtitle: 'Branch from a release tag, tag a patch release, and cherry-pick into main',
    introSlides: [
      {
        title: 'Ship a Fix Without Unfinished Work',
        body: 'Production runs v1.0 (C1) while main already has unfinished commits up to C3. Branch hotfix from v1.0, commit the fix, tag v1.0.1, then cherry-pick the fix back into main!',
        commandExample: 'git switch -c hotfix v1.0',
        realGitNote:
          'For real production hotfixes, use an annotated tag (git tag -a v1.0.1 -m "Hotfix ..."), push both branch and tag (git push origin hotfix v1.0.1), and resolve any conflicts if cherry-pick clashes with newer code on main.',
        note: 'Objective: Branch hotfix from v1.0, commit once, tag v1.0.1, switch to main, and cherry-pick hotfix.',
      },
    ],
    hints: [
      'Branch from tag: git switch -c hotfix v1.0.',
      'Commit & tag: git commit -> git tag v1.0.1.',
      'Backport to main: git switch main -> git cherry-pick hotfix!',
    ],
  },
  'modern-4': {
    title: 'PR Rebase & Safe Force-Push',
    subtitle: 'Rebase a personal PR branch onto updated origin/main and update remote with push -f',
    introSlides: [
      {
        title: 'Why Personal PR Branches Use push -f',
        body: "Your pr/login is already on origin, and origin/main moved ahead to C3. After fetch + rebase o/main, C2 becomes C2' (rewritten history), so updating your own PR branch requires git push -f.",
        commandExample: 'git push -f origin pr/login',
        realGitNote:
          'In real Git the remote branch is origin/main (not o/main). More importantly, prefer git push --force-with-lease over -f: it verifies no one else pushed new commits to pr/login since your last fetch, preventing accidental overwrites.',
        note: 'Rule of thumb: Never force-push shared main, but rebasing and force-pushing your own PR branch is standard modern practice!',
      },
    ],
    hints: [
      'Step 1: git fetch to download C3 on origin/main.',
      'Step 2: git rebase o/main on pr/login.',
      'Step 3: git push -f origin pr/login!',
    ],
  },
  // Chapter 9: Working Tree & Conflict Lab (5)
  'work-1': {
    title: 'Three Trees: Selective Staging',
    subtitle: 'Inspect changes with git status & diff, then stage only the fix file',
    introSlides: [
      {
        title: 'Working Tree, Index, and HEAD',
        body: 'Real Git tracks three trees: your working directory, staging index, and HEAD snapshot. Right now src/app.ts has a fix while debug.log is an untracked scratch file. Inspect with git status and git diff, then stage only src/app.ts and commit!',
        commandExample: 'git add src/app.ts && git commit -m "fix"',
        realGitNote:
          'This terminal prints a friendly confirmation after git add, whereas real git add produces zero output on success—and real git commit refuses if nothing is staged. Scratch files like debug.log are normally ignored via .gitignore.',
        note: 'Goal: Stage and commit the fix in src/app.ts without committing debug.log.',
      },
    ],
    hints: [
      'Run `git status` and `git diff` to see what changed.',
      'Stage only the code file: `git add src/app.ts`.',
      'Commit your staged change: `git commit -m "fix: handle empty branch"`.',
    ],
  },
  'work-2': {
    title: 'Reset Modes: Clean --hard Rollback',
    subtitle: 'Understand --soft / --mixed / --hard and discard a broken commit cleanly',
    introSlides: [
      {
        title: '--soft vs --mixed vs --hard',
        body: 'Commit C2 introduced broken experimental code in src/app.ts. `reset --soft` keeps staged changes; default `--mixed` unstages them but leaves files dirty; `--hard` resets pointer, index, and working files all at once.',
        commandExample: 'git reset --hard HEAD~1',
        realGitNote:
          'Be extra careful with git reset --hard in real repos—there is no sandbox undo button! Committed work can still be recovered via git reflog, but uncommitted edits to tracked files are permanently lost (untracked files are left untouched).',
        note: 'Goal: Reset main back to C1 with a clean working tree (no broken experiment left in src/app.ts).',
      },
    ],
    hints: [
      'Inspect C2 with `git show HEAD`.',
      'Run `git reset --hard HEAD~1` to move main back to C1 and restore src/app.ts.',
    ],
  },
  'work-3': {
    title: 'Emergency Hotfix with git stash',
    subtitle: 'Stash unfinished feature edits, commit on main, then pop & finish on feat',
    introSlides: [
      {
        title: 'Interrupted Mid-Feature',
        body: 'You have half-finished edits in src/app.ts on feat when an urgent commit is needed on main. Use `git stash` to tuck away your work, switch to main to commit, then switch back to feat and `git stash pop` to finish!',
        commandExample: 'git stash && git switch main',
        realGitNote:
          'Here you can run git commit directly on main to simulate a hotfix; in real Git you must edit and git add a file first. Also, bare git stash only saves tracked files—use git stash -u (--include-untracked) to include new untracked files, and if git stash pop hits conflicts, the stash entry is kept until you drop it manually.',
        note: 'Goal: Make an urgent commit on main, then restore your stashed edit on feat and commit it cleanly.',
      },
    ],
    hints: [
      'Save your WIP changes: `git stash`.',
      'Switch to main and commit: `git switch main && git commit`.',
      'Return to feat, restore, and commit: `git switch feat && git stash pop && git add src/app.ts && git commit`.',
    ],
  },
  'work-4': {
    title: 'Resolve a Real Merge Conflict',
    subtitle: 'Trigger a 3-way conflict, edit with inline nano, stage & commit',
    introSlides: [
      {
        title: 'When Two Branches Edit the Same Line',
        body: 'Both main and feat modified src/version.ts differently. Running `git merge feat` will trigger a real conflict (`|MERGING`). Open `nano src/version.ts`, remove the <<<<<<< / ======= / >>>>>>> markers, press Ctrl+S, then `git add` & `git commit`!',
        commandExample: 'git merge feat  →  nano src/version.ts  →  git add src/version.ts && git commit',
        realGitNote:
          'Our built-in nano saves with Ctrl+S / exits with Esc and blocks git add if conflict markers remain. Real terminal nano uses Ctrl+O then Enter to save and Ctrl+X to exit (most devs use VS Code/IDE merge editors). Crucially, real git add will NOT stop you from staging leftover <<<<<<< markers—always verify with git diff --check!',
        note: 'Goal: Merge feat into main with clean conflict-free code in src/version.ts.',
      },
    ],
    hints: [
      'Step 1: Run `git merge feat` to see the CONFLICT and `|MERGING` prompt.',
      'Step 2: Run `nano src/version.ts`, remove conflict markers leaving a clean `export const version = ...`, press Ctrl+S and Esc.',
      'Step 3: Run `git add src/version.ts && git commit` to complete the merge!',
    ],
  },
  'work-5': {
    title: 'Time-Machine Rescue with git reflog',
    subtitle: 'Recover a commit accidentally wiped by git reset --hard',
    introSlides: [
      {
        title: 'Git’s Safety Net: reflog',
        body: 'Oops! Someone ran `git reset --hard HEAD~1` and stranded commit C2 containing precious work. Git’s reflog still remembers every HEAD move. Run `git reflog` to spot C2, then restore main with `git reset --hard C2`!',
        commandExample: 'git reflog && git reset --hard C2',
        realGitNote:
          'In real Git, git reflog shows short hashes and indexed entries like a1b2c3d HEAD@{1}: commit: ..., so you can restore with git reset --hard HEAD@{1}. Remember that reflog is strictly local (never pushed) and unreachable commits expire after ~30–90 days.',
        note: 'Goal: Rescue commit C2 so main and src/app.ts are restored.',
      },
    ],
    hints: [
      'Run `git reflog` to find the stranded commit ID (`C2`).',
      'Run `git reset --hard C2` to bring both main and src/app.ts back!',
    ],
  },
  'modern-noff': {
    title: 'Preserve Feature Topology: git merge --no-ff',
    subtitle: 'Disable fast-forward to record a 2-parent merge commit marking the feature boundary',
    introSlides: [
      {
        title: 'Why Disable Fast-Forward?',
        body: 'When main has no new commits, plain `git merge feat/pay` fast-forwards into a flat line, erasing the visual boundary of the feature branch. Adding `--no-ff` forces a 2-parent merge commit so the feature history stays grouped and easy to revert as a unit.',
        commandExample: 'git merge --no-ff feat/pay',
        realGitNote:
          'GitHub’s "Create a merge commit" option and Git Flow both rely on `--no-ff`. In real Git, reverting a merge commit later requires `git revert -m 1 <merge-commit>` to specify the mainline parent.',
        note: 'Objective: On main, merge feat/pay using `--no-ff` to create a merge diamond with a green merge edge.',
      },
    ],
    hints: [
      'Make sure HEAD is on `main`.',
      'Run `git merge --no-ff feat/pay` (plain `git merge feat/pay` would fast-forward into a straight line).',
    ],
  },
  'modern-squash': {
    title: 'Squash Noisy Commits (Rebase Squash)',
    subtitle: 'Combine WIP commits into one clean commit with interactive rebase squash/fixup before opening a PR',
    introSlides: [
      {
        title: 'Clean Up Before Opening a PR: Squash',
        body: 'Feature branches often accumulate noisy commits like "wip: tweak styles" or "wip: fix typo". Run `git rebase -i HEAD~3` and mark the upper WIP commits as `squash` or `fixup` to fold them cleanly into the base commit C2!',
        commandExample: 'git rebase -i HEAD~3',
        realGitNote:
          'In real Git, `squash` (s) combines changes and opens an editor to merge commit messages, whereas `fixup` (f) folds changes silently and discards the extra commit message. You can also set the bottom commit to `reword` (r) to polish its title.',
        note: 'Objective: Run `git rebase -i HEAD~3`, keep C2, and squash or fixup C3 and C4 into C2 so feat/search has a single clean commit.',
      },
    ],
    hints: [
      'Run `git rebase -i HEAD~3` (or `git rebase -i C1`) to open the interactive rebase modal.',
      'Keep C2 at the bottom as `pick` (or `reword`), change C3 and C4 to `squash` or `fixup`, and click Apply Rebase!',
    ],
  },
  'work-restore': {
    title: 'Undo Before Committing: git restore',
    subtitle: 'Unstage an accidental file with restore --staged and discard working-tree noise with restore',
    introSlides: [
      {
        title: 'Modern Unstage & Discard: git restore',
        body: 'Oops—`.env.local` was accidentally staged with `git add`, and `README.md` has unwanted garbage edits! Run `git restore --staged .env.local` to unstage it (keeping the file on disk), `git restore README.md` to revert working-tree edits, then commit `src/app.ts` cleanly!',
        commandExample: 'git restore --staged .env.local && git restore README.md',
        realGitNote:
          'Introduced alongside `git switch` in Git 2.23, `git restore` replaces the confusing `git reset HEAD <file>` and `git checkout -- <file>`. Be careful: `git restore <file>` permanently discards uncommitted edits in the working tree—check `git diff` first!',
        note: 'Objective: Unstage `.env.local`, restore `README.md` to HEAD, and commit `src/app.ts` as C2.',
      },
    ],
    hints: [
      'Run `git status` first to inspect staged vs unstaged files.',
      'Unstage the secret file: `git restore --staged .env.local`.',
      'Discard edits in README: `git restore README.md`, then run `git commit -m "fix: clean commit"`!',
    ],
  },
  'work-abort': {
    title: 'Safe Retreat: git merge --abort',
    subtitle: 'Abort an unexpected merge conflict cleanly and cherry-pick only the standalone fix',
    introSlides: [
      {
        title: 'When a Merge Blows Up, Abort First!',
        body: 'Trying `git merge legacy` into main hits a conflict in `src/version.ts` from legacy commit C2—when all you really wanted was the standalone hotfix in C3! Run `git merge --abort` to restore the pre-merge state cleanly, then `git cherry-pick C3` to bring in just the fix!',
        commandExample: 'git merge legacy  →  git merge --abort  →  git cherry-pick C3',
        realGitNote:
          'In real-world Git, `git merge --abort`, `git rebase --abort`, and `git cherry-pick --abort` are your emergency eject buttons whenever conflicts are larger than expected, restoring both working tree and index cleanly.',
        note: 'Objective: Trigger the conflict with `git merge legacy`, safely retreat with `git merge --abort`, then apply C3 with `git cherry-pick C3`.',
      },
    ],
    hints: [
      'Step 1: Run `git merge legacy` to trigger the conflict in `src/version.ts` (`|MERGING`).',
      'Step 2: Run `git merge --abort` to cancel the merge and restore a clean working tree.',
      'Step 3: Run `git cherry-pick C3` to cleanly apply the standalone hotfix!',
    ],
  },
  'debug-1': {
    title: 'Code Detective: git blame & Revert',
    subtitle: 'Trace the exact commit behind a buggy line and safely revert it',
    introSlides: [
      {
        title: 'Who Introduced This Bug?',
        body: 'Production checkout is computing a negative tax rate in `src/app.ts`! Run `git blame src/app.ts` (optionally with `git log --oneline` or `git show`) to pinpoint the exact commit that added the buggy line, then run `git revert` on that commit while keeping newer features intact!',
        commandExample: 'git blame src/app.ts  →  git revert C3',
        realGitNote:
          'In real Git, `git blame` prints short hashes, authors, timestamps, and line numbers. Use `-L 10,20` to inspect a line range and `-w` to ignore whitespace-only formatting commits.',
        note: 'Objective: Use `git blame src/app.ts` to identify the culprit commit (C3), then run `git revert C3`.',
      },
    ],
    hints: [
      'Run `git blame src/app.ts` and check the commit ID next to `BUG: negative tax`.',
      'Once you spot `C3`, run `git revert C3` to create a safe reverse commit!',
    ],
  },
  'debug-2': {
    title: 'Binary-Search Hunt: git bisect',
    subtitle: 'Use interactive git bisect to narrow down the exact bug-introducing commit in O(log N) steps',
    introSlides: [
      {
        title: 'Finding a Needle in Commit History',
        body: 'Commit C1 is known good, while HEAD (C7) is broken (`src/calc.ts` contains `BUG_INTRODUCED`). Instead of checking commits one by one, start `git bisect`! Git automatically checks out the midpoint commit—inspect `cat src/calc.ts` and mark `git bisect good` or `git bisect bad` until the culprit is found.',
        commandExample: 'git bisect start && git bisect bad HEAD && git bisect good C1',
        realGitNote:
          'With an automated test script in real Git, you can run `git bisect run npm test` (exit 0 = good, non-zero = bad) to pinpoint a bug across 1,000 commits in ~10 steps automatically. Always run `git bisect reset` afterwards to return to your branch.',
        note: 'Objective: Use `git bisect` to locate the commit that introduced `BUG_INTRODUCED` (C4), run `git bisect reset`, and fix it with `git revert C4`!',
      },
    ],
    hints: [
      'Step 1: Start bisecting: `git bisect start` → `git bisect bad HEAD` → `git bisect good C1`.',
      'Step 2: At each midpoint checkout, run `cat src/calc.ts`—if `BUG_INTRODUCED` appears run `git bisect bad`, otherwise `git bisect good`.',
      'Step 3: Once C4 is identified, run `git bisect reset` to return to `main`, then `git revert C4`!',
    ],
  },
};
