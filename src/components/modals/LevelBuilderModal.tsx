import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, CirclePlus, CodeXml, Copy, FileCode2, Play, Wrench } from 'lucide';
import { MiniDagSvg } from '@/components/canvas/MiniDagSvg';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { AppIcon } from '@/components/ui/morph-icon';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { compareWorlds } from '@/engine/comparator';
import { useI18n } from '@/i18n';
import { buildLevelWorlds } from '@/levels/registry';
import type { ChallengeDifficulty, LevelDefinition } from '@/levels/schema';
import { useCustomLevelsStore } from '@/store/useCustomLevelsStore';
import { useUIStore } from '@/store/useUIStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

const DEFAULT_SETUP = `git switch -c feat
git commit
git switch main
git commit`;

const DEFAULT_GOAL = `git switch feat
git rebase main
git switch main
git merge feat`;

export function LevelBuilderModal() {
  const { locale, t } = useI18n();
  const levelBuilderOpen = useUIStore((s) => s.levelBuilderOpen);
  const setLevelBuilderOpen = useUIStore((s) => s.setLevelBuilderOpen);
  const setLevelMapOpen = useUIStore((s) => s.setLevelMapOpen);

  const addOrUpdateCustomLevel = useCustomLevelsStore((s) => s.addOrUpdateCustomLevel);
  const startLevel = useWorkspaceStore((s) => s.startLevel);

  const [tab, setTab] = useState<'visual' | 'json'>('visual');
  const [title, setTitle] = useState(() => t('builder.defaultTitle'));
  const [subtitle, setSubtitle] = useState(() => t('builder.defaultSubtitle'));
  const [hasRemote, setHasRemote] = useState(false);
  const [compareHead, setCompareHead] = useState(true);
  const [setupText, setSetupText] = useState(DEFAULT_SETUP);
  const [shellSetupText, setShellSetupText] = useState('');
  const [goalText, setGoalText] = useState(DEFAULT_GOAL);
  const [hintText, setHintText] = useState(() => t('builder.defaultHint'));
  const [difficulty, setDifficulty] = useState<ChallengeDifficulty>('intermediate');
  const [authorHandle, setAuthorHandle] = useState('');
  const [jsonInput, setJsonInput] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedPr, setCopiedPr] = useState(false);

  // Refresh default template text when opening modal in another locale if untouched
  useEffect(() => {
    if (!levelBuilderOpen) return;
    setTitle((prev) =>
      prev === '自定义挑战：线性合并特性' || prev === 'Custom Challenge: Linear Feature Merge'
        ? t('builder.defaultTitle')
        : prev
    );
    setSubtitle((prev) =>
      prev === '把 feat 变基到 main 上并快进合并' || prev === 'Rebase feat onto main and fast-forward merge'
        ? t('builder.defaultSubtitle')
        : prev
    );
    setHintText((prev) =>
      prev === '先 git rebase main feat，再把 main 快进合并上来' ||
      prev === 'Run git rebase main feat first, then fast-forward main'
        ? t('builder.defaultHint')
        : prev
    );
  }, [levelBuilderOpen, locale, t]);

  const draftLevel = useMemo<LevelDefinition>(() => {
    const setupSteps = setupText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const setupShellSteps = shellSetupText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const goalSteps = goalText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const cleanHandle = authorHandle.trim().replace(/^@/, '');

    return {
      id: `custom-${Date.now()}`,
      chapterId: 'custom',
      order: 1,
      title: title.trim() || t('builder.untitled'),
      subtitle: subtitle.trim() || t('builder.untitledSub'),
      optimalSteps: Math.max(1, goalSteps.length),
      hasRemote,
      setupSteps,
      ...(setupShellSteps.length > 0 ? { setupShellSteps } : {}),
      goalSteps,
      solutionSteps: goalSteps,
      compareOptions: {
        compareHead,
        compareRemote: hasRemote,
        ...(setupShellSteps.length > 0 ? { requireCleanWorkingTree: true } : {}),
      },
      challenge: {
        difficulty,
        tags: hasRemote ? ['workspace', 'remote'] : ['workspace'],
        source: 'community',
        ...(cleanHandle ? { author: { name: cleanHandle, github: cleanHandle } } : {}),
      },
      introSlides: [
        {
          title: title.trim() || t('builder.untitled'),
          body: subtitle.trim() || t('builder.untitledBody'),
        },
      ],
      hints: hintText.trim() ? [hintText.trim()] : [],
    };
  }, [
    title,
    subtitle,
    hasRemote,
    compareHead,
    setupText,
    shellSetupText,
    goalText,
    hintText,
    difficulty,
    authorHandle,
    t,
  ]);

  const previewResult = useMemo(() => {
    try {
      const built = buildLevelWorlds(draftLevel, { bypassCache: true });
      const sameCheck = compareWorlds(
        built.initialWorld,
        built.goalWorld,
        built.initialWorld,
        draftLevel.compareOptions,
        undefined,
        locale
      );
      return {
        ok: true as const,
        initialWorld: built.initialWorld,
        goalWorld: built.goalWorld,
        warning: sameCheck.matched ? t('builder.sameTreeWarn') : null,
      };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : t('builder.buildFail'),
      };
    }
  }, [draftLevel, locale, t]);

  const handleSaveAndPlay = () => {
    if (tab === 'json') {
      try {
        const parsed = JSON.parse(jsonInput) as LevelDefinition;
        if (!parsed.id || !parsed.title || !Array.isArray(parsed.goalSteps)) {
          setJsonError(t('builder.jsonMissingFields'));
          return;
        }
        buildLevelWorlds(parsed, { bypassCache: true });
        addOrUpdateCustomLevel(parsed);
        setLevelBuilderOpen(false);
        setLevelMapOpen(false);
        startLevel(parsed.id, { openIntro: true });
      } catch (err) {
        setJsonError(err instanceof Error ? err.message : t('builder.jsonParseFail'));
      }
      return;
    }

    if (!previewResult.ok) return;
    addOrUpdateCustomLevel(draftLevel);
    setLevelBuilderOpen(false);
    setLevelMapOpen(false);
    startLevel(draftLevel.id, { openIntro: true });
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(draftLevel, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopyPrTemplate = async () => {
    const slug =
      draftLevel.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'my-scenario';
    const prObj: LevelDefinition = {
      ...draftLevel,
      id: `ch-${slug}`,
      chapterId: 'challenges-community',
      order: 100,
      i18n: {
        en: {
          title: `${draftLevel.title} (EN)`,
          subtitle: `${draftLevel.subtitle} (EN)`,
          introSlides: draftLevel.introSlides.map((s) => ({
            title: `${s.title} (EN)`,
            body: `${s.body} (EN)`,
          })),
          hints: draftLevel.hints.length > 0 ? draftLevel.hints : ['Add English hint here.'],
        },
      },
    };
    const tsSource = `import type { LevelDefinition } from '../../schema';\n\nconst challenge: LevelDefinition = ${JSON.stringify(
      prObj,
      null,
      2
    )};\n\nexport default challenge;\n`;
    try {
      await navigator.clipboard.writeText(tsSource);
      setCopiedPr(true);
      window.setTimeout(() => setCopiedPr(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <Dialog open={levelBuilderOpen} onOpenChange={setLevelBuilderOpen}>
      <DialogContent
        stock="paper"
        tape="both"
        seed="level-builder-dialog"
        className="sm:max-w-4xl h-[min(86vh,720px)] flex flex-col font-sans"
      >
        <DialogHeader className="pr-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <DialogTitle className="font-hand text-xl text-ink flex items-center gap-2">
                <AppIcon icon={Wrench} size={16} className="size-4 text-marker" />
                <span>{t('builder.title')}</span>
              </DialogTitle>
              <DialogDescription className="text-xs font-sans text-ink-soft mt-0.5">
                {t('builder.desc')}
              </DialogDescription>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                seed="builder-copy"
                onClick={handleCopyJson}
                className="text-xs font-mono-tabular cursor-pointer"
              >
                <AppIcon
                  icon={copied ? Check : Copy}
                  spring="bouncy"
                  size={14}
                  className={`size-3.5 ${copied ? 'text-green' : ''}`}
                />
                <span>{copied ? t('builder.copiedJson') : t('builder.exportJson')}</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                seed="builder-copy-pr"
                onClick={handleCopyPrTemplate}
                className="text-xs font-mono-tabular cursor-pointer"
              >
                <AppIcon
                  icon={copiedPr ? Check : FileCode2}
                  spring="bouncy"
                  size={14}
                  className={`size-3.5 ${copiedPr ? 'text-green' : 'text-marker'}`}
                />
                <span>{copiedPr ? t('builder.copiedPr') : t('builder.exportPr')}</span>
              </Button>
            </div>
          </div>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => {
            const next = v as 'visual' | 'json';
            if (next === 'json' && !jsonInput) {
              setJsonInput(JSON.stringify(draftLevel, null, 2));
              setJsonError(null);
            }
            setTab(next);
          }}
          className="flex-1 min-h-0 flex flex-col"
        >
          <TabsList className="shrink-0">
            <TabsTrigger value="visual" seed="bld-vis" className="text-sm cursor-pointer">
              <AppIcon icon={CirclePlus} size={14} className="size-3.5" />
              <span>{t('builder.tabVisual')}</span>
            </TabsTrigger>
            <TabsTrigger value="json" seed="bld-json" className="text-sm cursor-pointer">
              <AppIcon icon={CodeXml} size={14} className="size-3.5" />
              <span>{t('builder.tabJson')}</span>
            </TabsTrigger>
          </TabsList>

          <div className="-mx-3 flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] px-3 py-1.5 mt-1">
            <TabsContent value="visual" className="m-0">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-ink-soft">
                        {t('builder.fieldTitle')}
                      </span>
                      <Input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="text-xs font-sans"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-ink-soft">
                        {t('builder.fieldSubtitle')}
                      </span>
                      <Input
                        value={subtitle}
                        onChange={(e) => setSubtitle(e.target.value)}
                        className="text-xs font-sans"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-ink">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasRemote}
                        onChange={(e) => setHasRemote(e.target.checked)}
                      />
                      <span>{t('builder.enableRemote')}</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={compareHead}
                        onChange={(e) => setCompareHead(e.target.checked)}
                      />
                      <span>{t('builder.checkHead')}</span>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-ink-soft">
                      {t('builder.setupLabel')}
                    </span>
                    <textarea
                      rows={4}
                      value={setupText}
                      onChange={(e) => setSetupText(e.target.value)}
                      className="w-full px-3 py-2 rounded-[4px] border-2 border-ink bg-[var(--term-bg)] text-[var(--term-fg)] font-mono-tabular text-xs leading-relaxed focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-ink-soft">
                      {t('builder.shellSetupLabel')}
                    </span>
                    <textarea
                      rows={3}
                      value={shellSetupText}
                      onChange={(e) => setShellSetupText(e.target.value)}
                      placeholder={'echo "fix" >> src/app.ts\ngit add src/app.ts'}
                      className="w-full px-3 py-2 rounded-[4px] border-2 border-ink/70 bg-[var(--term-bg)] text-[var(--term-fg)] font-mono-tabular text-xs leading-relaxed focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-ink-soft">
                      {t('builder.goalLabel')}
                    </span>
                    <textarea
                      rows={4}
                      value={goalText}
                      onChange={(e) => setGoalText(e.target.value)}
                      className="w-full px-3 py-2 rounded-[4px] border-2 border-ink bg-[var(--term-bg)] text-[var(--term-fg)] font-mono-tabular text-xs leading-relaxed focus:outline-none"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="block space-y-1">
                      <span className="text-xs font-semibold text-ink-soft">
                        {t('builder.difficultyLabel')}
                      </span>
                      <Select
                        value={difficulty}
                        onValueChange={(v) => setDifficulty(v as ChallengeDifficulty)}
                      >
                        <SelectTrigger seed="builder-diff" className="h-9 text-xs font-sans">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent seed="builder-diff-menu">
                          <SelectItem value="intermediate">
                            {t('map.challengeDiffIntermediate')}
                          </SelectItem>
                          <SelectItem value="hard">{t('map.challengeDiffHard')}</SelectItem>
                          <SelectItem value="expert">{t('map.challengeDiffExpert')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-ink-soft">
                        {t('builder.authorLabel')}
                      </span>
                      <Input
                        value={authorHandle}
                        onChange={(e) => setAuthorHandle(e.target.value)}
                        placeholder="@your-github"
                        className="text-xs font-sans"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-ink-soft">
                      {t('builder.hintLabel')}
                    </span>
                    <Input
                      value={hintText}
                      onChange={(e) => setHintText(e.target.value)}
                      className="text-xs font-sans"
                    />
                  </label>
                </div>

                <div className="space-y-3 flex flex-col">
                  <div className="font-hand text-sm font-bold text-ink">
                    {t('builder.previewHeading')}
                  </div>

                  {!previewResult.ok ? (
                    <div className="flex-1 rounded-[4px] border-2 border-red bg-sticky-pink/40 p-4 text-xs text-red font-mono-tabular">
                      {t('builder.errorPrefix', { error: previewResult.error })}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col gap-3">
                      <AnimatePresence initial={false}>
                        {previewResult.warning && (
                          <motion.div
                            key="same-tree-warn"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.16 }}
                            className="overflow-hidden"
                          >
                            <div className="px-3 py-2 rounded-[3px] border border-hi-deep/50 bg-sticky-yellow/60 text-xs text-ink">
                              {previewResult.warning}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                      <div className="grid grid-cols-2 gap-2.5 flex-1 min-h-[260px]">
                        <div className="rounded-[4px] border border-pencil-mark/70 dag-dot-grid p-2 relative flex flex-col">
                          <span className="font-mono-tabular text-xs font-bold text-pencil-text">
                            {t('builder.initialTree')}
                          </span>
                          <div className="flex-1 min-h-0">
                            <MiniDagSvg repo={previewResult.initialWorld.local} showHead />
                          </div>
                        </div>
                        <div className="rounded-[4px] border-2 border-marker dag-dot-grid p-2 relative flex flex-col">
                          <span className="font-mono-tabular text-xs font-bold text-marker">
                            {t('builder.goalTree', { par: draftLevel.optimalSteps })}
                          </span>
                          <div className="flex-1 min-h-0">
                            <MiniDagSvg repo={previewResult.goalWorld.local} showHead={compareHead} />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="json" className="m-0 min-h-0 flex flex-col gap-2.5">
              <p className="text-xs text-ink-soft shrink-0">{t('builder.jsonIntro')}</p>
              <textarea
                value={jsonInput}
                onChange={(e) => {
                  setJsonInput(e.target.value);
                  setJsonError(null);
                }}
                className="w-full flex-1 min-h-[220px] resize-none px-3.5 py-2.5 rounded-[4px] border-2 border-ink bg-[var(--term-bg)] text-[var(--term-fg)] font-mono-tabular text-xs leading-relaxed focus:outline-none"
              />
              {jsonError && (
                <div className="shrink-0 px-3 py-2 rounded-[3px] border border-red bg-sticky-pink/40 text-xs text-red">
                  {jsonError}
                </div>
              )}
            </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className="pt-2 border-t border-pencil-mark/40">
          <Button
            type="button"
            variant="outline"
            size="sm"
            seed="bld-cancel"
            onClick={() => setLevelBuilderOpen(false)}
            className="text-xs cursor-pointer"
          >
            {t('builder.cancel')}
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            seed="bld-play"
            disabled={tab === 'visual' && !previewResult.ok}
            onClick={handleSaveAndPlay}
            className="text-xs font-bold cursor-pointer"
          >
            <AppIcon icon={Play} size={14} className="size-3.5" />
            <span>{t('builder.saveAndPlay')}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
