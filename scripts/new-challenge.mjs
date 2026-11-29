#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const rawSlug = args.find((a) => !a.startsWith('--'));

if (!rawSlug) {
  console.error('Usage: pnpm challenge:new <slug> [--author <github>] [--difficulty intermediate|hard|expert] [--remote]');
  process.exit(1);
}

const cleanSlug = rawSlug
  .toLowerCase()
  .replace(/^ch-/, '')
  .replace(/[^a-z0-9-]+/g, '-')
  .replace(/^-+|-+$/g, '');

if (!cleanSlug) {
  console.error('Error: slug must contain alphanumeric characters.');
  process.exit(1);
}

function getFlag(name, fallback) {
  const idx = args.indexOf(`--${name}`);
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return fallback;
}

const id = `ch-${cleanSlug}`;
const author = getFlag('author', 'your-github-handle').replace(/^@/, '');
const difficulty = getFlag('difficulty', 'intermediate');
const hasRemote = args.includes('--remote');

const validDiffs = new Set(['intermediate', 'hard', 'expert']);
if (!validDiffs.has(difficulty)) {
  console.error(`Error: invalid --difficulty "${difficulty}". Use intermediate, hard, or expert.`);
  process.exit(1);
}

const outDir = resolve(process.cwd(), 'src/levels/challenges/community');
mkdirSync(outDir, { recursive: true });
const outPath = resolve(outDir, `${id}.ts`);

if (existsSync(outPath)) {
  console.error(`Error: challenge file already exists at ${outPath}`);
  process.exit(1);
}

const template = `import type { LevelDefinition } from '../../schema';

const challenge: LevelDefinition = {
  id: '${id}',
  chapterId: 'challenges-community',
  order: 100,
  title: 'TODO：填写中文挑战标题',
  subtitle: 'TODO：一句话概括本关目标与协作场景',
  optimalSteps: 3,
  hasRemote: ${hasRemote},
  setupSteps: [],
  setupShellSteps: [
    // 在此构造初始工作区/提交/远端状态（支持 shell 命令与 { type: 'origin-shell', cmd }）
    'echo "// TODO: initial work" >> src/app.ts',
    'git add src/app.ts',
  ],
  goalSteps: [
    // 执行参考解法，构建目标提交树
    'git commit -m "feat: complete challenge"',${hasRemote ? "\n    'git push'," : ''}
  ],
  solutionSteps: [
    // 与 goalSteps 对应的已验证参考解法（CI 会自动执行并校验）
    'git commit -m "feat: complete challenge"',${hasRemote ? "\n    'git push'," : ''}
  ],
  compareOptions: {
    compareHead: true,
    compareRemote: ${hasRemote},
    requireCleanWorkingTree: true,
    expectedHeadFiles: {
      'src/app.ts': { includes: ['TODO: initial work'] },
    },
    topologyMode: 'linear-only',
  },
  challenge: {
    difficulty: '${difficulty}',
    tags: [${hasRemote ? "'workspace', 'remote'" : "'workspace'"}],
    source: 'community',
    author: {
      name: '${author}',
      github: '${author}',
    },
  },
  introSlides: [
    {
      title: 'TODO：场景背景',
      body: 'TODO：描述当前本地工作区与远程仓库发生了什么，以及需要解决什么问题。',
      commandExample: 'git status',
      note: '目标：TODO 明确通关验收标准。',
    },
  ],
  hints: [
    'TODO：第 1 条循序渐进的提示。',
    'TODO：第 2 条更具体的命令提示。',
  ],
  i18n: {
    en: {
      title: 'TODO: English Challenge Title',
      subtitle: 'TODO: One-line summary of the scenario and goal',
      introSlides: [
        {
          title: 'TODO: Scenario Context',
          body: 'TODO: Describe the starting workspace/remote situation and what needs to be fixed.',
          commandExample: 'git status',
          note: 'Goal: TODO clear acceptance criteria.',
        },
      ],
      hints: [
        'TODO: First progressive hint.',
        'TODO: Second more concrete command hint.',
      ],
    },
  },
};

export default challenge;
`;

writeFileSync(outPath, template, 'utf8');
console.log(`Created challenge scaffold: src/levels/challenges/community/${id}.ts`);
console.log('Next steps:');
console.log(`  1. Edit src/levels/challenges/community/${id}.ts`);
console.log('  2. Validate locally: pnpm challenge:test && pnpm build');
console.log('  3. Open a GitHub Pull Request with your single new challenge file!');
