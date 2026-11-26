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
    subtitle: 'git switch, wrong-branch rescue, hotfixes, and PR rebasing',
  },
  'workspace-practice': {
    title: 'Working Tree & Conflict Lab',
    subtitle: 'Selective staging, reset modes, stash rescue, 3-way merge conflicts & reflog recovery',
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
        body: 'git describe <ref> walks backward to the closest tag and outputs <tag>_<numCommits>_g<hash> (e.g. v1_2_gC4)—great for automated build versions.',
        commandExample: 'git describe bugFix',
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
        note: 'Goal: Rescue commit C2 so main and src/app.ts are restored.',
      },
    ],
    hints: [
      'Run `git reflog` to find the stranded commit ID (`C2`).',
      'Run `git reset --hard C2` to bring both main and src/app.ts back!',
    ],
  },
};
