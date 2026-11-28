import { lazy, Suspense, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  BookX,
  Check,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleQuestionMark,
  EyeOff,
  FlaskConical,
  Globe,
  Languages,
  Layers,
  Moon,
  RotateCcw,
  Sun,
  Target,
  Terminal,
  Undo2,
  X,
} from 'lucide';
import { GitCanvas } from '@/components/canvas/GitCanvas';
import { LevelIntroModal } from '@/components/modals/LevelIntroModal';
import { GoalPiP } from '@/components/panels/GoalPiP';
import { AuthenticTerminal } from '@/components/terminal/AuthenticTerminal';

const InteractiveRebaseModal = lazy(() =>
  import('@/components/modals/InteractiveRebaseModal').then((m) => ({
    default: m.InteractiveRebaseModal,
  }))
);
const LevelBuilderModal = lazy(() =>
  import('@/components/modals/LevelBuilderModal').then((m) => ({
    default: m.LevelBuilderModal,
  }))
);
const LevelMapModal = lazy(() =>
  import('@/components/modals/LevelMapModal').then((m) => ({
    default: m.LevelMapModal,
  }))
);
const VictoryModal = lazy(() =>
  import('@/components/modals/VictoryModal').then((m) => ({
    default: m.VictoryModal,
  }))
);
import { Button } from '@/components/ui/button';
import { GitAtlasLogo } from '@/components/ui/gitatlas-logo';
import { Highlight } from '@/components/ui/highlight';
import { AppIcon, useTransientIcon } from '@/components/ui/morph-icon';
import { Paper } from '@/components/ui/paper';
import { getLocalizedLevel, useI18n, type MessageKey } from '@/i18n';
import { getChapterById, getLevelById } from '@/levels/registry';
import { useThemeStore } from '@/store/useThemeStore';
import { useUIStore } from '@/store/useUIStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

const CHEATSHEET_ITEMS: Array<{ cmd: string; descKey: MessageKey }> = [
  { cmd: 'git commit', descKey: 'cheat.commit' },
  { cmd: 'git commit --amend', descKey: 'cheat.commitAmend' },
  { cmd: 'git branch <name>', descKey: 'cheat.branchCreate' },
  { cmd: 'git branch -f <name> <ref>', descKey: 'cheat.branchForce' },
  { cmd: 'git checkout -b <name>', descKey: 'cheat.checkoutB' },
  { cmd: 'git switch -c <name>', descKey: 'cheat.switchC' },
  { cmd: 'git merge <ref>', descKey: 'cheat.merge' },
  { cmd: 'git rebase <onto>', descKey: 'cheat.rebase' },
  { cmd: 'git rebase -i <onto>', descKey: 'cheat.rebaseI' },
  { cmd: 'git cherry-pick <C2> ...', descKey: 'cheat.cherryPick' },
  { cmd: 'git reset <ref>', descKey: 'cheat.reset' },
  { cmd: 'git revert <ref>', descKey: 'cheat.revert' },
  { cmd: 'git tag <name> [ref]', descKey: 'cheat.tag' },
  { cmd: 'git describe [ref]', descKey: 'cheat.describe' },
  { cmd: 'git clone', descKey: 'cheat.clone' },
  { cmd: 'git fetch [origin] [refspec]', descKey: 'cheat.fetch' },
  { cmd: 'git pull [--rebase]', descKey: 'cheat.pull' },
  { cmd: 'git push [origin] [src:dst]', descKey: 'cheat.push' },
  { cmd: 'git fakeTeamwork [branch] [n]', descKey: 'cheat.fakeTeamwork' },
];

export function AppShell() {
  const { locale, toggleLocale, t } = useI18n();
  const resolvedTheme = useThemeStore((s) => s.resolved);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const terminalWidthPct = useUIStore((s) => s.terminalWidthPct);
  const setTerminalWidthPct = useUIStore((s) => s.setTerminalWidthPct);
  const resetTerminalWidth = useUIStore((s) => s.resetTerminalWidth);
  const showCheatsheet = useUIStore((s) => s.showCheatsheet);
  const toggleCheatsheet = useUIStore((s) => s.toggleCheatsheet);
  const showGoalPiP = useUIStore((s) => s.showGoalPiP);
  const toggleGoalPiP = useUIStore((s) => s.toggleGoalPiP);
  const levelMapOpen = useUIStore((s) => s.levelMapOpen);
  const setLevelMapOpen = useUIStore((s) => s.setLevelMapOpen);
  const levelBuilderOpen = useUIStore((s) => s.levelBuilderOpen);
  const victoryModalOpen = useUIStore((s) => s.victoryModalOpen);
  const introModalOpen = useUIStore((s) => s.introModalOpen);
  const setIntroModalOpen = useUIStore((s) => s.setIntroModalOpen);

  const mode = useWorkspaceStore((s) => s.mode);
  const activeLevelId = useWorkspaceStore((s) => s.activeLevelId);
  const levelCompleted = useWorkspaceStore((s) => s.levelCompleted);
  const pendingRebase = useWorkspaceStore((s) => s.pendingRebase);
  const undo = useWorkspaceStore((s) => s.undo);
  const undoStackLen = useWorkspaceStore((s) => s.undoStack.length);
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace);
  const runCommand = useWorkspaceStore((s) => s.runCommand);

  const undoIcon = useTransientIcon(Undo2, Check, 520);
  const resetIcon = useTransientIcon(RotateCcw, Check, 520);

  const rawLevel = activeLevelId ? getLevelById(activeLevelId) : undefined;
  const activeLevel = rawLevel ? getLocalizedLevel(rawLevel, locale) : undefined;
  const activeChapter = rawLevel ? getChapterById(rawLevel.chapterId) : undefined;

  const splitContainerRef = useRef<HTMLDivElement>(null);
  const [isResizing, setIsResizing] = useState(false);

  const handleSplitterPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsResizing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSplitterPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizing || !splitContainerRef.current) return;
    const rect = splitContainerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const nextPct = ((e.clientX - rect.left) / rect.width) * 100;
    setTerminalWidthPct(nextPct);
  };

  const handleSplitterPointerUp = () => {
    setIsResizing(false);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-desk">
      {/* Top Looseleaf Legal-Pad Control Bar */}
      <header className="ll-ruled-header h-14 px-4 border-b border-pencil-mark/60 flex items-center justify-between gap-3 shrink-0 select-none z-20">
        <div className="flex items-center gap-3 min-w-0">
          <GitAtlasLogo
            size={34}
            className="shrink-0 transition-transform duration-150 hover:-rotate-3"
          />
          <span className="font-hand text-xl font-bold tracking-tight text-ink shrink-0">
            <Highlight tone="yellow" cover="under" seed="brand-hi">
              GitAtlas
            </Highlight>
          </span>

          {/* Active Level / Sandbox Switcher (opens Level Map) */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            seed="level-pill"
            onClick={() => setLevelMapOpen(true)}
            className="max-w-[320px] text-sm cursor-pointer"
            title={t('app.levelSwitcherTitle')}
          >
            <AppIcon
              icon={mode === 'sandbox' ? FlaskConical : Layers}
              spring="bouncy"
              size={14}
              className="size-3.5 text-marker shrink-0"
            />
            {mode === 'level' && activeLevel ? (
              <span className="truncate">
                <span className="font-mono-tabular text-xs font-bold text-pencil-text mr-1.5">
                  {activeChapter?.badge ?? t('map.customBadge')}
                </span>
                <span className="text-ink">{activeLevel.title}</span>
              </span>
            ) : (
              <span className="font-mono-tabular text-xs text-ink truncate">
                {t('app.sandboxShort')}
              </span>
            )}
            <AppIcon
              icon={levelMapOpen ? ChevronUp : ChevronDown}
              size={14}
              className="size-3.5 text-pencil-text shrink-0 ml-0.5"
            />
          </Button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {mode === 'level' && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                seed="btn-intro"
                onClick={() => setIntroModalOpen(true)}
                className="text-sm cursor-pointer"
                title={t('app.introTitle')}
              >
                <AppIcon
                  icon={introModalOpen ? BookOpen : CircleQuestionMark}
                  size={14}
                  className="size-3.5"
                />
                <span className="hidden sm:inline">{t('app.intro')}</span>
              </Button>

              <Button
                type="button"
                variant={showGoalPiP ? 'secondary' : 'outline'}
                size="sm"
                seed="btn-goal"
                onClick={toggleGoalPiP}
                className="text-sm cursor-pointer"
                title={t('app.goalTitle')}
              >
                <AppIcon
                  icon={levelCompleted ? CircleCheck : showGoalPiP ? Target : EyeOff}
                  spring="bouncy"
                  size={14}
                  className={`size-3.5 ${levelCompleted ? 'text-green' : 'text-marker'}`}
                />
                <span className="hidden sm:inline">{t('app.goal')}</span>
              </Button>
            </>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            seed="btn-undo"
            disabled={undoStackLen === 0}
            onClick={() => {
              undo();
              undoIcon.trigger();
            }}
            className="text-sm cursor-pointer"
            title={t('app.undoTitle')}
          >
            <AppIcon
              icon={undoIcon.icon}
              spring="bouncy"
              size={14}
              className={`size-3.5 ${undoIcon.active ? 'text-green' : ''}`}
            />
            <span className="hidden md:inline">{t('app.undo')}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            seed="btn-reset"
            onClick={() => {
              resetWorkspace();
              resetIcon.trigger();
            }}
            className="text-sm cursor-pointer"
            title={t('app.resetTitle')}
          >
            <AppIcon
              icon={resetIcon.icon}
              spring="bouncy"
              size={14}
              className={`size-3.5 ${resetIcon.active ? 'text-green' : ''}`}
            />
            <span className="hidden md:inline">{t('app.reset')}</span>
          </Button>

          <Button
            type="button"
            variant={showCheatsheet ? 'default' : 'outline'}
            size="sm"
            seed="btn-cheat"
            onClick={toggleCheatsheet}
            className="text-sm cursor-pointer"
            title={t('app.cheatsheetTitle')}
            aria-label={t('app.cheatsheet')}
          >
            <AppIcon icon={showCheatsheet ? BookX : BookOpen} size={14} className="size-3.5" />
            <span className="hidden lg:inline">{t('app.cheatsheet')}</span>
          </Button>

          {/* Theme Switcher (Light / Dark Midnight Desk) */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            seed="btn-theme"
            onClick={toggleTheme}
            className="text-xs cursor-pointer"
            title={resolvedTheme === 'dark' ? t('app.themeToLight') : t('app.themeToDark')}
            aria-label={resolvedTheme === 'dark' ? t('app.themeToLight') : t('app.themeToDark')}
          >
            <AppIcon
              icon={resolvedTheme === 'dark' ? Sun : Moon}
              spring="bouncy"
              size={14}
              className={`size-3.5 ${resolvedTheme === 'dark' ? 'text-hi-deep' : 'text-ink-you'}`}
            />
          </Button>

          {/* Locale Switcher (中文 / EN) */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            seed="btn-lang"
            onClick={toggleLocale}
            className="text-xs font-mono-tabular cursor-pointer"
            title={t('app.langToggleTitle')}
          >
            <AppIcon
              icon={locale === 'zh' ? Languages : Globe}
              spring="bouncy"
              size={14}
              className="size-3.5 text-ink-you"
            />
            <span>{locale === 'zh' ? 'EN' : '中文'}</span>
          </Button>
        </div>
      </header>

      {/* Main Split-Pane Workspace: Left Ink Terminal | Sage Desk Splitter | Right Graph Paper Canvas */}
      <div ref={splitContainerRef} className="flex-1 flex min-h-0 relative p-2 gap-0 bg-desk">
        <div
          className={`h-full shrink-0 min-w-[290px] rounded-[4px] overflow-hidden border-2 border-ink shadow-sm ${
            isResizing ? '' : 'transition-[width] duration-200 ease-out'
          }`}
          style={{ width: `${terminalWidthPct}%` }}
        >
          <AuthenticTerminal />
        </div>

        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t('app.splitterAria')}
          title={t('app.splitterTitle')}
          onPointerDown={handleSplitterPointerDown}
          onPointerMove={handleSplitterPointerMove}
          onPointerUp={handleSplitterPointerUp}
          onDoubleClick={resetTerminalWidth}
          className={`w-[10px] shrink-0 cursor-col-resize flex flex-col items-center justify-center gap-1.5 transition-colors select-none ${
            isResizing ? 'bg-desk-deep' : 'bg-transparent hover:bg-desk-deep/60'
          }`}
        >
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="w-1.5 h-1.5 rounded-full transition-colors"
              style={{
                backgroundColor: isResizing ? 'var(--ll-marker)' : 'var(--ll-ink-soft)',
                opacity: isResizing ? 1 : 0.45,
              }}
            />
          ))}
        </div>

        <main className="flex-1 h-full min-w-0 relative rounded-[4px] overflow-hidden border-2 border-ink shadow-md bg-graph">
          <GitCanvas />

          <GoalPiP />

          <AnimatePresence>
            {showCheatsheet && (
              <motion.div
                key="cheatsheet-drawer"
                initial={{ opacity: 0, x: 36, rotate: 1.4, scale: 0.97 }}
                animate={{ opacity: 1, x: 0, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, x: 28, rotate: 1, scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 390, damping: 30, mass: 0.8 }}
                className="absolute top-4 right-4 bottom-4 w-80 z-30 flex"
              >
                <Paper
                  as="aside"
                  stock="pad"
                  rules="pad"
                  tape="top"
                  tilt={0.4}
                  seed="cheatsheet-pad"
                  className="w-full h-full flex flex-col overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-pad-rule flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AppIcon icon={Terminal} size={16} className="size-4 text-marker" />
                      <span className="font-hand text-base font-bold text-ink">
                        {t('app.cheatsheetTitle')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={toggleCheatsheet}
                      className="p-1 rounded hover:bg-ink/10 active:scale-90 transition-transform text-ink cursor-pointer"
                      aria-label={t('app.closeCheatsheet')}
                    >
                      <AppIcon icon={X} size={16} className="size-4" />
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 space-y-2 font-sans">
                    {CHEATSHEET_ITEMS.map((item) => (
                      <div
                        key={item.cmd}
                        className="p-2.5 rounded-[3px] border border-pencil-mark/50 bg-slip/90 hover:border-ink hover:-translate-y-0.5 transition-all duration-150"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <code className="font-mono-tabular text-xs font-semibold text-ink">
                            {item.cmd}
                          </code>
                          {!item.cmd.includes('<') && (
                            <Button
                              type="button"
                              variant="default"
                              size="xs"
                              seed={`run-${item.cmd}`}
                              onClick={() => runCommand(item.cmd)}
                              className="text-xs cursor-pointer"
                            >
                              {t('app.run')}
                            </Button>
                          )}
                        </div>
                        <p className="text-xs text-ink-soft mt-1">{t(item.descKey)}</p>
                      </div>
                    ))}
                  </div>
                </Paper>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>

      {/* Looseleaf Paper Dialog Modals */}
      <LevelIntroModal />
      <Suspense fallback={null}>
        {pendingRebase && <InteractiveRebaseModal />}
        {levelMapOpen && <LevelMapModal />}
        {levelBuilderOpen && <LevelBuilderModal />}
        {victoryModalOpen && <VictoryModal />}
      </Suspense>
    </div>
  );
}
