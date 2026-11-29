import type { ChapterDefinition, LevelDefinition } from '../schema';

interface ChallengeModule {
  default?: LevelDefinition;
  challenge?: LevelDefinition;
}

const builtinModules = import.meta.glob<ChallengeModule>('./builtin/*.ts', { eager: true });
const communityModules = import.meta.glob<ChallengeModule>('./community/*.ts', { eager: true });

function extractChallenges(
  modules: Record<string, ChallengeModule>,
  fallbackSource: 'builtin' | 'community'
): LevelDefinition[] {
  const list: LevelDefinition[] = [];
  for (const mod of Object.values(modules)) {
    const def = mod.default ?? mod.challenge;
    if (!def) continue;
    list.push({
      ...def,
      chapterId: fallbackSource === 'builtin' ? 'challenges-builtin' : 'challenges-community',
      challenge: def.challenge
        ? { ...def.challenge, source: def.challenge.source ?? fallbackSource }
        : {
            difficulty: 'intermediate',
            tags: ['workspace'],
            source: fallbackSource,
          },
    });
  }
  return list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export const BUILTIN_CHALLENGES: LevelDefinition[] = extractChallenges(builtinModules, 'builtin');
export const COMMUNITY_CHALLENGES: LevelDefinition[] = extractChallenges(
  communityModules,
  'community'
);
export const ALL_CHALLENGE_LEVELS: LevelDefinition[] = [
  ...BUILTIN_CHALLENGES,
  ...COMMUNITY_CHALLENGES,
];

export const builtinChallengesChapter: ChapterDefinition = {
  id: 'challenges-builtin',
  track: 'challenge',
  order: 11,
  title: '官方精选实战挑战',
  subtitle: '脏工作区整理、提交历史重构、远程冲突协调与事故救援综合演练',
  badge: 'CHAL',
  levels: BUILTIN_CHALLENGES,
};

export const communityChallengesChapter: ChapterDefinition = {
  id: 'challenges-community',
  track: 'challenge',
  order: 12,
  title: '社区贡献挑战',
  subtitle: '来自 GitHub PR 社区作者的真实 Git 协作与排错挑战',
  badge: 'PR',
  levels: COMMUNITY_CHALLENGES,
};

export const CHALLENGE_CHAPTERS: ChapterDefinition[] = [
  ...(BUILTIN_CHALLENGES.length > 0 ? [builtinChallengesChapter] : []),
  ...(COMMUNITY_CHALLENGES.length > 0 ? [communityChallengesChapter] : []),
];
