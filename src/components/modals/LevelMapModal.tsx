import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Check,
  CircleCheck,
  Cloud,
  ExternalLink,
  Flame,
  FlaskConical,
  Layers,
  Plus,
  Sparkles,
  Trash,
} from 'lucide';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AppIcon } from '@/components/ui/morph-icon';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getLocalizedChapter, getLocalizedLevel, useI18n } from '@/i18n';
import { BUILTIN_CHALLENGES, COMMUNITY_CHALLENGES } from '@/levels/challenges';
import { ALL_CHAPTERS, ALL_LEVELS, getChapterById, getLevelById } from '@/levels/registry';
import type {
  ChallengeDifficulty,
  ChallengeTag,
  ChapterDefinition,
  LevelDefinition,
} from '@/levels/schema';
import { useCustomLevelsStore } from '@/store/useCustomLevelsStore';
import { useProgressStore } from '@/store/useProgressStore';
import { useUIStore } from '@/store/useUIStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

type LevelMapTab = 'main' | 'remote' | 'modern' | 'challenge';

const CHALLENGE_PR_URL =
  'https://github.com/bingling-sama/GitAtlas/blob/main/docs/CONTRIBUTING_CHALLENGES.md';

function getDifficultyBadgeClass(diff: ChallengeDifficulty): string {
  switch (diff) {
    case 'intermediate':
      return 'border-green/50 bg-sticky-green/55 text-ink';
    case 'hard':
      return 'border-hi-deep/60 bg-sticky-yellow/65 text-ink';
    case 'expert':
      return 'border-red/50 bg-sticky-pink/60 text-ink';
  }
}

function getTabForLevel(
  mode: 'level' | 'sandbox',
  activeLevelId: string | null,
  customLevels: Array<{ id: string }>
): LevelMapTab {
  if (mode !== 'level' || !activeLevelId) return 'main';
  const level = getLevelById(activeLevelId);
  if (level) {
    const chapter = getChapterById(level.chapterId);
    if (chapter) return chapter.track;
  }
  if (customLevels.some((l) => l.id === activeLevelId)) {
    return 'modern';
  }
  return 'main';
}

export function LevelMapModal() {
  const { locale, t } = useI18n();
  const levelMapOpen = useUIStore((s) => s.levelMapOpen);
  const setLevelMapOpen = useUIStore((s) => s.setLevelMapOpen);
  const setLevelBuilderOpen = useUIStore((s) => s.setLevelBuilderOpen);

  const activeLevelId = useWorkspaceStore((s) => s.activeLevelId);
  const mode = useWorkspaceStore((s) => s.mode);
  const startLevel = useWorkspaceStore((s) => s.startLevel);
  const enterSandbox = useWorkspaceStore((s) => s.enterSandbox);

  const records = useProgressStore((s) => s.records);
  const customLevels = useCustomLevelsStore((s) => s.customLevels);
  const deleteCustomLevel = useCustomLevelsStore((s) => s.deleteCustomLevel);

  const targetTab = getTabForLevel(mode, activeLevelId, customLevels);
  const [activeTab, setActiveTab] = useState<LevelMapTab>(targetTab);
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | ChallengeDifficulty>('all');
  const scrollRef = useRef<HTMLDivElement>(null);
  const currentLevelRef = useRef<HTMLElement | null>(null);
  const pendingLocateRef = useRef(false);

  useEffect(() => {
    if (!levelMapOpen) return;
    pendingLocateRef.current = true;
    setActiveTab(targetTab);
  }, [levelMapOpen, targetTab]);

  useEffect(() => {
    if (!levelMapOpen || !pendingLocateRef.current) return;
    if (mode !== 'level' || !activeLevelId) {
      pendingLocateRef.current = false;
      return;
    }
    if (activeTab !== targetTab) return;

    pendingLocateRef.current = false;
    let rafId = 0;
    let fallbackRafId = 0;

    const scrollToCurrentLevel = () => {
      const container = scrollRef.current;
      const target = currentLevelRef.current;
      if (!container || !target) return false;
      const containerRect = container.getBoundingClientRect();
      if (containerRect.height <= 0) return false;
      const targetRect = target.getBoundingClientRect();
      const nextTop =
        container.scrollTop +
        (targetRect.top - containerRect.top) -
        (containerRect.height - targetRect.height) / 2;
      container.scrollTop = Math.max(0, nextTop);
      return true;
    };

    rafId = requestAnimationFrame(() => {
      if (!scrollToCurrentLevel()) {
        fallbackRafId = requestAnimationFrame(() => {
          scrollToCurrentLevel();
        });
      }
    });

    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(fallbackRafId);
    };
  }, [levelMapOpen, activeTab, targetTab, mode, activeLevelId]);

  const allTrackLevels = [...ALL_LEVELS, ...customLevels];
  const completedCount = allTrackLevels.filter((l) => records[l.id]?.completed).length;
  const optimalCount = allTrackLevels.filter((l) => records[l.id]?.isOptimal).length;

  const mainChapters = ALL_CHAPTERS.filter((c) => c.track === 'main');
  const remoteChapters = ALL_CHAPTERS.filter((c) => c.track === 'remote');
  const modernChapters = ALL_CHAPTERS.filter((c) => c.track === 'modern');
  const challengeChapters = ALL_CHAPTERS.filter((c) => c.track === 'challenge');

  const mainCount = mainChapters.reduce((sum, c) => sum + c.levels.length, 0);
  const remoteCount = remoteChapters.reduce((sum, c) => sum + c.levels.length, 0);
  const modernCount = modernChapters.reduce((sum, c) => sum + c.levels.length, 0);
  const challengeCount = challengeChapters.reduce((sum, c) => sum + c.levels.length, 0);

  const getDiffLabel = (diff: ChallengeDifficulty) => {
    if (diff === 'intermediate') return t('map.challengeDiffIntermediate');
    if (diff === 'hard') return t('map.challengeDiffHard');
    return t('map.challengeDiffExpert');
  };

  const getTagLabel = (tag: ChallengeTag) => {
    switch (tag) {
      case 'workspace':
        return t('map.challengeTagWorkspace');
      case 'remote':
        return t('map.challengeTagRemote');
      case 'conflict':
        return t('map.challengeTagConflict');
      case 'history':
        return t('map.challengeTagHistory');
      case 'rescue':
        return t('map.challengeTagRescue');
    }
  };

  const filterChallenges = (list: LevelDefinition[]) =>
    difficultyFilter === 'all'
      ? list
      : list.filter((lvl) => lvl.challenge?.difficulty === difficultyFilter);

  const renderChallengeCards = (list: LevelDefinition[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
      {list.map((rawLevel) => {
        const level = getLocalizedLevel(rawLevel, locale);
        const rec = records[level.id];
        const isCurrent = mode === 'level' && activeLevelId === level.id;
        const meta = level.challenge;
        return (
          <button
            key={level.id}
            ref={
              isCurrent
                ? (el) => {
                    currentLevelRef.current = el;
                  }
                : undefined
            }
            type="button"
            onClick={() => startLevel(level.id, { openIntro: true })}
            className={`text-left p-3 rounded-[3px] border transition-[border-color,transform,box-shadow,background-color] duration-150 cursor-pointer flex flex-col gap-1.5 active:scale-[0.985] ${
              isCurrent
                ? 'border-marker bg-sticky-yellow/35 ring-2 ring-marker/30'
                : 'border-pencil-mark/60 bg-slip hover:border-ink hover:-translate-y-0.5 hover:shadow-xs'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {meta && (
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded-[2px] border text-[10px] font-bold leading-none ${getDifficultyBadgeClass(
                        meta.difficulty
                      )}`}
                    >
                      {getDiffLabel(meta.difficulty)}
                    </span>
                  )}
                  <span className="font-mono-tabular text-[11px] font-semibold text-pencil-text">
                    {t('map.levelMeta', {
                      id: level.id.toUpperCase(),
                      par: level.optimalSteps,
                    })}
                  </span>
                </div>
                <div className="text-sm font-bold text-ink mt-1 truncate">{level.title}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {rec?.isOptimal && (
                  <AppIcon
                    icon={Award}
                    size={16}
                    className="size-4 text-marker"
                    label={t('map.optimalAria')}
                  />
                )}
                {rec?.completed && (
                  <AppIcon
                    icon={CircleCheck}
                    size={16}
                    className="size-4 text-green"
                    label={t('map.completedAria')}
                  />
                )}
              </div>
            </div>

            <p className="text-xs text-ink-soft line-clamp-2">{level.subtitle}</p>

            {meta && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                {meta.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-1.5 py-0.5 rounded-[2px] border border-pencil-mark/50 bg-paper/70 text-[10px] font-medium text-ink-soft"
                  >
                    {getTagLabel(tag)}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-auto pt-1 flex items-center justify-between gap-2 text-[11px]">
              {meta?.author ? (
                <span className="text-pencil-text truncate">
                  {t('map.challengeAuthor', {
                    name: meta.author.github ? `@${meta.author.github}` : meta.author.name,
                  })}
                </span>
              ) : (
                <span />
              )}
              {rec?.completed && (
                <span className="font-mono-tabular text-green font-semibold shrink-0">
                  {t('map.bestRecord', { steps: rec.bestSteps })}
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );

  const renderChapterList = (
    chapters: ChapterDefinition[],
    badgeVariant: 'default' | 'secondary' | 'outline'
  ) =>
    chapters.map((rawChapter) => {
      const chapter = getLocalizedChapter(rawChapter, locale);
      return (
        <section key={chapter.id} className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2 border-b border-pencil-mark/50 pb-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge
                variant={badgeVariant}
                size="sm"
                seed={`ch-${chapter.id}`}
                className="font-mono-tabular"
              >
                {chapter.badge}
              </Badge>
              <h3 className="font-hand text-base font-bold text-ink">{chapter.title}</h3>
              <span className="text-xs text-pencil-text">{chapter.subtitle}</span>
            </div>
            <span className="font-mono-tabular text-xs text-pencil-text shrink-0">
              {chapter.levels.filter((l) => records[l.id]?.completed).length}/{chapter.levels.length}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {chapter.levels.map((rawLevel) => {
              const level = getLocalizedLevel(rawLevel, locale);
              const rec = records[level.id];
              const isCurrent = mode === 'level' && activeLevelId === level.id;
              return (
                <button
                  key={level.id}
                  ref={
                    isCurrent
                      ? (el) => {
                          currentLevelRef.current = el;
                        }
                      : undefined
                  }
                  type="button"
                  onClick={() => startLevel(level.id, { openIntro: true })}
                  className={`text-left p-3 rounded-[3px] border transition-[border-color,transform,box-shadow,background-color] duration-150 cursor-pointer flex flex-col gap-1.5 active:scale-[0.985] ${
                    isCurrent
                      ? 'border-marker bg-sticky-yellow/35 ring-2 ring-marker/30'
                      : 'border-pencil-mark/60 bg-slip hover:border-ink hover:-translate-y-0.5 hover:shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono-tabular text-xs font-semibold text-pencil-text">
                        {t('map.levelMeta', {
                          id: level.id.toUpperCase(),
                          par: level.optimalSteps,
                        })}
                      </div>
                      <div className="text-sm font-bold text-ink mt-0.5 truncate">
                        {level.title}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {rec?.isOptimal && (
                        <AppIcon
                          icon={Award}
                          size={16}
                          className="size-4 text-marker"
                          label={t('map.optimalAria')}
                        />
                      )}
                      {rec?.completed && (
                        <AppIcon
                          icon={CircleCheck}
                          size={16}
                          className="size-4 text-green"
                          label={t('map.completedAria')}
                        />
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-ink-soft line-clamp-2">{level.subtitle}</p>

                  {rec?.completed && (
                    <div className="mt-auto pt-1 font-mono-tabular text-xs text-green font-semibold">
                      {t('map.bestRecord', { steps: rec.bestSteps })}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      );
    });

  return (
    <Dialog open={levelMapOpen} onOpenChange={setLevelMapOpen}>
      <DialogContent
        stock="paper"
        tape="both"
        seed="level-map-dialog"
        className="sm:max-w-4xl h-[min(86vh,740px)] flex flex-col font-sans"
      >
        <DialogHeader className="pr-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <DialogTitle className="font-hand text-2xl text-ink flex items-center gap-2">
                <AppIcon icon={Layers} size={20} className="size-5 text-marker" />
                <span>{t('map.title')}</span>
              </DialogTitle>
              <DialogDescription className="font-mono-tabular text-xs text-pencil-text mt-0.5">
                {t('map.progress', {
                  completed: completedCount,
                  total: allTrackLevels.length,
                  optimal: optimalCount,
                })}
              </DialogDescription>
              <div className="mt-1.5 h-1.5 w-48 max-w-full rounded-full bg-paper-shade border border-pencil-mark/40 overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-marker"
                  initial={{ width: 0 }}
                  animate={{
                    width: `${
                      allTrackLevels.length > 0
                        ? Math.round((completedCount / allTrackLevels.length) * 100)
                        : 0
                    }%`,
                  }}
                  transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                seed="map-builder"
                onClick={() => setLevelBuilderOpen(true)}
                className="text-xs font-semibold cursor-pointer"
              >
                <AppIcon icon={Plus} size={14} className="size-3.5 text-marker" />
                <span>{t('map.newCustom')}</span>
              </Button>
              <Button
                type="button"
                variant={mode === 'sandbox' ? 'default' : 'secondary'}
                size="sm"
                seed="map-sandbox"
                onClick={enterSandbox}
                className="text-xs font-semibold cursor-pointer"
              >
                <AppIcon
                  icon={mode === 'sandbox' ? Check : FlaskConical}
                  spring="bouncy"
                  size={14}
                  className="size-3.5"
                />
                <span>{t('map.sandbox')}</span>
              </Button>
            </div>
          </div>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(v) => {
            setActiveTab(v as LevelMapTab);
            if (scrollRef.current) {
              scrollRef.current.scrollTop = 0;
            }
          }}
          className="flex-1 min-h-0 flex flex-col mt-1"
        >
          <TabsList className="shrink-0 flex-wrap">
            <TabsTrigger value="main" seed="tab-main" className="text-sm cursor-pointer">
              <AppIcon icon={Layers} size={14} className="size-3.5" />
              <span>{t('map.tabMain', { count: mainCount })}</span>
            </TabsTrigger>
            <TabsTrigger value="remote" seed="tab-remote" className="text-sm cursor-pointer">
              <AppIcon icon={Cloud} size={14} className="size-3.5" />
              <span>{t('map.tabRemote', { count: remoteCount })}</span>
            </TabsTrigger>
            <TabsTrigger value="modern" seed="tab-modern" className="text-sm cursor-pointer">
              <AppIcon icon={Sparkles} size={14} className="size-3.5" />
              <span>{t('map.tabModern', { count: modernCount + customLevels.length })}</span>
            </TabsTrigger>
            <TabsTrigger value="challenge" seed="tab-challenge" className="text-sm cursor-pointer">
              <AppIcon icon={Flame} size={14} className="size-3.5 text-marker" />
              <span>{t('map.tabChallenge', { count: challengeCount })}</span>
            </TabsTrigger>
          </TabsList>

          <div
            ref={scrollRef}
            className="-mx-3 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] px-3 py-1.5 space-y-6 mt-1"
          >
            <TabsContent value="main" className="space-y-6 m-0">
              {renderChapterList(mainChapters, 'outline')}
            </TabsContent>

            <TabsContent value="remote" className="space-y-6 m-0">
              {renderChapterList(remoteChapters, 'secondary')}
            </TabsContent>

            <TabsContent value="modern" className="space-y-6 m-0">
              {renderChapterList(modernChapters, 'default')}

              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-pencil-mark/50 pb-1.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" size="sm" seed="ch-custom" className="font-mono-tabular">
                      {t('map.customBadge')}
                    </Badge>
                    <h3 className="font-hand text-base font-bold text-ink">{t('map.customHeading')}</h3>
                  </div>
                  <Button
                    type="button"
                    variant="default"
                    size="xs"
                    seed="custom-new"
                    onClick={() => setLevelBuilderOpen(true)}
                    className="text-xs cursor-pointer"
                  >
                    <AppIcon icon={Plus} size={12} className="size-3" />
                    <span>{t('map.createLevel')}</span>
                  </Button>
                </div>

                {customLevels.length === 0 ? (
                  <div className="p-6 text-center rounded-[3px] border border-dashed border-pencil-mark bg-slip/70 space-y-2.5">
                    <p className="text-xs text-ink-soft">{t('map.customEmpty')}</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      seed="open-builder-empty"
                      onClick={() => setLevelBuilderOpen(true)}
                      className="text-xs cursor-pointer"
                    >
                      {t('map.openBuilder')}
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {customLevels.map((level) => {
                      const rec = records[level.id];
                      const isCurrent = mode === 'level' && activeLevelId === level.id;
                      return (
                        <div
                          key={level.id}
                          ref={
                            isCurrent
                              ? (el) => {
                                  currentLevelRef.current = el;
                                }
                              : undefined
                          }
                          className={`p-3 rounded-[3px] border bg-slip flex flex-col justify-between gap-2 ${
                            isCurrent
                              ? 'border-marker ring-2 ring-marker/30'
                              : 'border-pencil-mark/60 hover:border-ink'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => startLevel(level.id, { openIntro: true })}
                              className="text-left min-w-0 flex-1 cursor-pointer"
                            >
                              <div className="font-mono-tabular text-xs font-semibold text-pencil-text">
                                {t('map.customMeta', { par: level.optimalSteps })}
                              </div>
                              <div className="text-sm font-bold text-ink mt-0.5 truncate">
                                {level.title}
                              </div>
                              <p className="text-xs text-ink-soft mt-1 line-clamp-2">
                                {level.subtitle}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteCustomLevel(level.id)}
                              className="p-1 rounded text-pencil-text hover:text-red hover:bg-ink/10 cursor-pointer shrink-0"
                              title={t('map.deleteCustomTitle')}
                            >
                              <AppIcon icon={Trash} size={14} className="size-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            {rec?.completed ? (
                              <span className="font-mono-tabular text-xs text-green font-semibold">
                                {t('map.customDone', { steps: rec.bestSteps })}
                              </span>
                            ) : (
                              <span className="font-mono-tabular text-xs text-pencil-text">
                                {t('map.customNotDone')}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => startLevel(level.id, { openIntro: true })}
                              className="text-xs font-semibold text-marker hover:underline cursor-pointer"
                            >
                              {t('map.startChallenge')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </TabsContent>

            <TabsContent value="challenge" className="space-y-5 m-0">
              {/* Difficulty filter pills + PR contribution callout */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[4px] border border-pencil-mark/60 bg-sticky-yellow/25 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'intermediate', 'hard', 'expert'] as const).map((diff) => {
                    const active = difficultyFilter === diff;
                    const label =
                      diff === 'all' ? t('map.challengeFilterAll') : getDiffLabel(diff);
                    return (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setDifficultyFilter(diff)}
                        className={`px-2.5 py-1 rounded-[3px] text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'border-ink bg-ink text-paper'
                            : 'border-pencil-mark/60 bg-slip text-ink hover:border-ink'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <a
                  href={CHALLENGE_PR_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] border border-marker/60 bg-slip text-xs font-semibold text-marker hover:bg-sticky-yellow/40 transition-colors"
                >
                  <span>{t('map.challengePrBtn')}</span>
                  <AppIcon icon={ExternalLink} size={12} className="size-3" />
                </a>
              </div>

              {/* Built-in Featured Challenges */}
              <section className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2 border-b border-pencil-mark/50 pb-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="default" size="sm" seed="ch-chal-builtin" className="font-mono-tabular">
                      {t('map.challengeSourceBuiltin')}
                    </Badge>
                    <h3 className="font-hand text-base font-bold text-ink">
                      {locale === 'zh' ? '官方精选实战挑战' : 'Featured Challenges'}
                    </h3>
                  </div>
                  <span className="font-mono-tabular text-xs text-pencil-text shrink-0">
                    {BUILTIN_CHALLENGES.filter((l) => records[l.id]?.completed).length}/
                    {BUILTIN_CHALLENGES.length}
                  </span>
                </div>
                {filterChallenges(BUILTIN_CHALLENGES).length > 0 ? (
                  renderChallengeCards(filterChallenges(BUILTIN_CHALLENGES))
                ) : (
                  <p className="text-xs text-ink-soft py-3">{t('map.challengeFilterEmpty')}</p>
                )}
              </section>

              {/* Community Contributed Challenges */}
              <section className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2 border-b border-pencil-mark/50 pb-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="secondary" size="sm" seed="ch-chal-comm" className="font-mono-tabular">
                      {t('map.challengeSourceCommunity')}
                    </Badge>
                    <h3 className="font-hand text-base font-bold text-ink">
                      {locale === 'zh' ? '社区贡献挑战 (GitHub PR)' : 'Community Challenges (GitHub PR)'}
                    </h3>
                  </div>
                  <span className="font-mono-tabular text-xs text-pencil-text shrink-0">
                    {COMMUNITY_CHALLENGES.filter((l) => records[l.id]?.completed).length}/
                    {COMMUNITY_CHALLENGES.length}
                  </span>
                </div>
                {COMMUNITY_CHALLENGES.length === 0 ? (
                  <div className="p-5 text-center rounded-[3px] border border-dashed border-pencil-mark bg-slip/70 space-y-2">
                    <p className="text-xs text-ink-soft">{t('map.challengePrBanner')}</p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        seed="chal-open-builder"
                        onClick={() => setLevelBuilderOpen(true)}
                        className="text-xs cursor-pointer"
                      >
                        <AppIcon icon={Plus} size={13} className="size-3.5 text-marker" />
                        <span>{t('map.openBuilder')}</span>
                      </Button>
                      <a
                        href={CHALLENGE_PR_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] border border-ink/40 bg-paper text-xs font-semibold text-ink hover:border-ink transition-colors"
                      >
                        <span>{t('map.challengePrBtn')}</span>
                        <AppIcon icon={ExternalLink} size={12} className="size-3" />
                      </a>
                    </div>
                  </div>
                ) : filterChallenges(COMMUNITY_CHALLENGES).length > 0 ? (
                  renderChallengeCards(filterChallenges(COMMUNITY_CHALLENGES))
                ) : (
                  <p className="text-xs text-ink-soft py-3">{t('map.challengeFilterEmpty')}</p>
                )}
              </section>
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
