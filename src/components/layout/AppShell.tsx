import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  BookX,
  Check,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleQuestionMark,
  Ellipsis,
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
import { useIsMobile, useVisualViewport } from '@/hooks/use-mobile-viewport';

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
  const isMobile = useIsMobile();
  const viewport = useVisualViewport(isMobile);

  const resolvedTheme = useThemeStore((s) => s.resolved);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const terminalWidthPct = useUIStore((s) => s.terminalWidthPct);
  const setTerminalWidthPct = useUIStore((s) => s.setTerminalWidthPct);
  const resetTerminalWidth = useUIStore((s) => s.resetTerminalWidth);
  const mobileDagHeightPct = useUIStore((s) => s.mobileDagHeightPct);
  const setMobileDagHeightPct = useUIStore((s) => s.setMobileDagHeightPct);
  const resetMobileDagHeight = useUIStore((s) => s.resetMobileDagHeight);
  const showCheatsheet = useUIStore((s) => s.showCheatsheet);
  const toggleCheatsheet = useUIStore((s) => s.toggleCheatsheet);
  const showGoalPiP = useUIStore((s) => s.showGoalPiP);
  const toggleGoalPiP = useUIStore((s) => s.toggleGoalPiP);
  const setGoalModalOpen = useUIStore((s) => s.setGoalModalOpen);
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
  const editorSession = useWorkspaceStore((s) => s.editorSession);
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!isMobile && mobileMenuOpen) {
      setMobileMenuOpen(false);
    }
  }, [isMobile, mobileMenuOpen]);

  const handleSplitterPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsResizing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSplitterPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizing || !splitContainerRef.current) return;
    const rect = splitContainerRef.current.getBoundingClientRect();
    if (isMobile) {
      if (rect.height <= 0) return;
      const nextPct = ((e.clientY - rect.top) / rect.height) * 100;
      setMobileDagHeightPct(nextPct);
    } else {
      if (rect.width <= 0) return;
      const nextPct = ((e.clientX - rect.left) / rect.width) * 100;
      setTerminalWidthPct(nextPct);
    }
  };

  const handleSplitterPointerUp = () => {
    setIsResizing(false);
  };

  const mobileDagStyle: React.CSSProperties | undefined = isMobile
    ? editorSession
      ? { height: '0px' }
      : viewport.isKeyboardOpen
        ? { height: 'clamp(124px, 35%, 210px)' }
        : { height: `${mobileDagHeightPct}%` }
    : undefined;

  const rootStyle: React.CSSProperties | undefined = isMobile
    ? {
        position: 'fixed',
        left: 0,
        right: 0,
        top: `${viewport.offsetTop}px`,
        height: viewport.viewportHeight ? `${viewport.viewportHeight}px` : '100dvh',
        paddingBottom: viewport.isKeyboardOpen ? '0px' : 'env(safe-area-inset-bottom, 0px)',
      }
    : undefined;

  const cheatsheetContent = (
    <Paper
      as="aside"
      stock="pad"
      rules="pad"
      tape={isMobile ? false : 'top'}
      tilt={isMobile ? 0 : 0.4}
      seed="cheatsheet-pad"
      className="w-full h-full flex flex-col overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-pad-rule flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <AppIcon icon={Terminal} size={16} className="size-4 text-marker" />
          <span className="font-hand text-base font-bold text-ink">
            {t('app.cheatsheetTitle')}
          </span>
        </div>
        <button
          type="button"
          onClick={toggleCheatsheet}
          className="p-1.5 rounded hover:bg-ink/10 active:scale-90 transition-transform text-ink cursor-pointer"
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
                  onClick={() => {
                    runCommand(item.cmd);
                    if (isMobile) toggleCheatsheet();
                  }}
                  className="text-xs cursor-pointer shrink-0"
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
  );

  return (
    <div
      style={rootStyle}
      className="h-full flex flex-col overflow-hidden bg-desk"
    >
      {/* Top Looseleaf Legal-Pad Control Bar */}
      <header
        className={`ll-ruled-header border-b border-pencil-mark/60 flex items-center justify-between shrink-0 select-none z-30 ${
          isMobile ? 'h-11 px-2.5 gap-1.5' : 'h-14 px-4 gap-3'
        }`}
      >
        <div className={`flex items-center min-w-0 ${isMobile ? 'gap-2 flex-1' : 'gap-3'}`}>
          <GitAtlasLogo
            size={isMobile ? 28 : 34}
            className="shrink-0 transition-transform duration-150 hover:-rotate-3"
          />
          <span className="hidden md:inline font-hand text-xl font-bold tracking-tight text-ink shrink-0">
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
            className={`text-sm cursor-pointer min-w-0 ${
              isMobile ? 'flex-1 max-w-[230px] h-8 px-2 text-xs' : 'max-w-[320px]'
            }`}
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

        {isMobile ? (
          <div className="flex items-center gap-1.5 shrink-0">
            {mode === 'level' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                seed="btn-goal-mobile"
                onClick={() => setGoalModalOpen(true)}
                className="h-8 px-2 text-xs cursor-pointer"
                title={t('app.goalTitle')}
                aria-label={t('app.goal')}
              >
                <AppIcon
                  icon={levelCompleted ? CircleCheck : Target}
                  spring="bouncy"
                  size={14}
                  className={`size-3.5 ${levelCompleted ? 'text-green' : 'text-marker'}`}
                />
                <span>{t('app.goal')}</span>
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              seed="btn-undo-mobile"
              disabled={undoStackLen === 0}
              onClick={() => {
                undo();
                undoIcon.trigger();
              }}
              className="h-8 w-8 px-0 cursor-pointer"
              title={t('app.undoTitle')}
              aria-label={t('app.undo')}
            >
              <AppIcon
                icon={undoIcon.icon}
                spring="bouncy"
                size={14}
                className={`size-3.5 ${undoIcon.active ? 'text-green' : ''}`}
              />
            </Button>

            <div ref={mobileMenuRef} className="relative">
              <Button
                type="button"
                variant={mobileMenuOpen ? 'default' : 'outline'}
                size="sm"
                seed="btn-more-mobile"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="h-8 w-8 px-0 cursor-pointer"
                title={t('app.moreActions')}
                aria-label={t('app.moreActions')}
                aria-expanded={mobileMenuOpen}
              >
                <AppIcon icon={Ellipsis} size={15} className="size-4" />
              </Button>

              <AnimatePresence>
                {mobileMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.96 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-10 w-44 z-50"
                  >
                    <Paper
                      stock="slip"
                      tilt={false}
                      shadow="lift"
                      seed="mobile-more-menu"
                      className="p-1.5 border border-ink/70 flex flex-col gap-0.5 font-sans text-sm"
                    >
                      {mode === 'level' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            setIntroModalOpen(true);
                          }}
                          className="flex items-center gap-2.5 px-2.5 py-2 rounded-[3px] text-left text-ink hover:bg-ink/8 active:bg-ink/12 cursor-pointer"
                        >
                          <AppIcon icon={CircleQuestionMark} size={15} className="size-4 text-marker" />
                          <span>{t('app.intro')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          toggleCheatsheet();
                        }}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-[3px] text-left text-ink hover:bg-ink/8 active:bg-ink/12 cursor-pointer"
                      >
                        <AppIcon icon={showCheatsheet ? BookX : BookOpen} size={15} className="size-4 text-ink-you" />
                        <span>{t('app.cheatsheet')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          resetWorkspace();
                          resetIcon.trigger();
                        }}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-[3px] text-left text-ink hover:bg-ink/8 active:bg-ink/12 cursor-pointer"
                      >
                        <AppIcon icon={RotateCcw} size={15} className="size-4 text-red" />
                        <span>{t('app.reset')}</span>
                      </button>
                      <div className="h-px bg-pencil-mark/40 my-1" />
                      <button
                        type="button"
                        onClick={() => {
                          toggleTheme();
                          setMobileMenuOpen(false);
                        }}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-[3px] text-left text-ink hover:bg-ink/8 active:bg-ink/12 cursor-pointer"
                      >
                        <AppIcon
                          icon={resolvedTheme === 'dark' ? Sun : Moon}
                          size={15}
                          className={`size-4 ${resolvedTheme === 'dark' ? 'text-hi-deep' : 'text-ink-you'}`}
                        />
                        <span>
                          {resolvedTheme === 'dark'
                            ? locale === 'zh'
                              ? '浅色模式'
                              : 'Light theme'
                            : locale === 'zh'
                              ? '暗色模式'
                              : 'Dark theme'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          toggleLocale();
                          setMobileMenuOpen(false);
                        }}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-[3px] text-left text-ink hover:bg-ink/8 active:bg-ink/12 cursor-pointer"
                      >
                        <AppIcon
                          icon={locale === 'zh' ? Languages : Globe}
                          size={15}
                          className="size-4 text-ink-you"
                        />
                        <span>{locale === 'zh' ? 'Switch to English' : '切换为中文'}</span>
                      </button>
                    </Paper>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        ) : (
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
        )}
      </header>

      {/* Main Split-Pane Workspace:
          Desktop: Left Ink Terminal | Vertical Splitter | Right Graph Paper Canvas
          Mobile:  Top Graph Paper Canvas | Horizontal Splitter | Bottom Ink Terminal */}
      {isMobile ? (
        <div
          ref={splitContainerRef}
          className="flex-1 flex flex-col min-h-0 relative p-1.5 gap-0 bg-desk overflow-hidden"
        >
          <main
            style={mobileDagStyle}
            className={`w-full shrink-0 min-h-0 relative rounded-[4px] overflow-hidden bg-graph ${
              editorSession ? 'border-0 shadow-none' : 'border-2 border-ink shadow-sm'
            } ${isResizing ? '' : 'transition-[height] duration-200 ease-out'}`}
          >
            <GitCanvas isMobile isKeyboardOpen={viewport.isKeyboardOpen} />
            <GoalPiP isMobile isKeyboardOpen={viewport.isKeyboardOpen} />
          </main>

          {!editorSession && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label={t('app.mobileSplitterAria')}
              onPointerDown={handleSplitterPointerDown}
              onPointerMove={handleSplitterPointerMove}
              onPointerUp={handleSplitterPointerUp}
              onDoubleClick={resetMobileDagHeight}
              className={`h-[16px] shrink-0 touch-none cursor-row-resize flex items-center justify-center gap-1.5 transition-colors select-none ${
                isResizing ? 'bg-desk-deep' : 'bg-transparent active:bg-desk-deep/60'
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
          )}

          <div className="flex-1 min-h-0 w-full rounded-[4px] overflow-hidden border-2 border-ink shadow-sm">
            <AuthenticTerminal isMobile isKeyboardOpen={viewport.isKeyboardOpen} />
          </div>
        </div>
      ) : (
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
                  {cheatsheetContent}
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>
      )}

      {/* Mobile Full-Height Cheatsheet Sheet */}
      <AnimatePresence>
        {isMobile && showCheatsheet && (
          <motion.div
            key="cheatsheet-mobile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={toggleCheatsheet}
            className="fixed inset-0 z-50 bg-ink/40 flex flex-col justify-end p-2 pt-12"
          >
            <motion.div
              initial={{ y: 32, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full h-full max-h-[82dvh] flex"
            >
              {cheatsheetContent}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
