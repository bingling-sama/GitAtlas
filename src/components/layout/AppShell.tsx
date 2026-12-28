import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  BookX,
  Check,
  ChevronDown,
  ChevronUp,
  CircleQuestionMark,
  Ellipsis,
  FlaskConical,
  Globe,
  Languages,
  Layers,
  Moon,
  RotateCcw,
  Sun,
  Undo2,
} from 'lucide';
import { GitCanvas } from '@/components/canvas/GitCanvas';
import { LevelStatsBadge } from '@/components/canvas/LevelStatsBadge';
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
import { GitCheatsheetPanel } from '@/components/panels/GitCheatsheetPanel';
import { getLocalizedLevel, useI18n } from '@/i18n';
import { ALL_LEVELS, getChapterById, getLevelById } from '@/levels/registry';
import { fetchLevelStats } from '@/lib/counter';
import { useLevelStatsStore } from '@/store/useLevelStatsStore';
import { useThemeStore } from '@/store/useThemeStore';
import { useUIStore } from '@/store/useUIStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

const GITHUB_REPO_URL = 'https://github.com/bingling-sama/GitAtlas';

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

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
  const levelMapOpen = useUIStore((s) => s.levelMapOpen);
  const setLevelMapOpen = useUIStore((s) => s.setLevelMapOpen);
  const levelBuilderOpen = useUIStore((s) => s.levelBuilderOpen);
  const victoryModalOpen = useUIStore((s) => s.victoryModalOpen);
  const introModalOpen = useUIStore((s) => s.introModalOpen);
  const setIntroModalOpen = useUIStore((s) => s.setIntroModalOpen);

  const mode = useWorkspaceStore((s) => s.mode);
  const activeLevelId = useWorkspaceStore((s) => s.activeLevelId);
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

  // 关卡统计打点：进入稳定关卡（内置 + 社区挑战）时打点并取回全局累计；
  // ref 防同一关卡在挂载/切关过程中重复 +1，切走再切回会重新计一次。
  const countedLevelRef = useRef<string | null>(null);
  useEffect(() => {
    if (mode !== 'level' || !activeLevelId) return;
    if (!ALL_LEVELS.some((l) => l.id === activeLevelId)) return;
    if (countedLevelRef.current === activeLevelId) return;
    countedLevelRef.current = activeLevelId;
    void fetchLevelStats(activeLevelId).then((stats) => {
      if (stats) useLevelStatsStore.getState().setLevelStats(activeLevelId, stats);
    });
  }, [mode, activeLevelId]);

  const splitContainerRef = useRef<HTMLDivElement>(null);
  const canvasStageRef = useRef<HTMLElement>(null);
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
    <GitCheatsheetPanel
      isMobile={isMobile}
      onClose={toggleCheatsheet}
      onRunCommand={runCommand}
    />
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
                          {resolvedTheme === 'dark' ? t('app.lightTheme') : t('app.darkTheme')}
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
                        <span>{t('app.switchLangMenu')}</span>
                      </button>
                      <div className="h-px bg-pencil-mark/40 my-1" />
                      <a
                        href={GITHUB_REPO_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-[3px] text-left text-ink hover:bg-ink/8 active:bg-ink/12 cursor-pointer"
                      >
                        <GitHubIcon className="size-4 text-ink shrink-0" />
                        <span>{t('app.github')}</span>
                      </a>
                    </Paper>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            {mode === 'level' && (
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

            {/* GitHub Repository Link */}
            <Button
              asChild
              variant="outline"
              size="sm"
              seed="btn-github"
              className="text-xs cursor-pointer"
              title={t('app.githubTitle')}
              aria-label={t('app.githubTitle')}
            >
              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="relative z-10 inline-flex items-center justify-center">
                  <GitHubIcon className="size-3.5 text-ink" />
                </span>
              </a>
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
            <LevelStatsBadge isMobile isKeyboardOpen={viewport.isKeyboardOpen} />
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

          <main
            ref={canvasStageRef}
            className="flex-1 h-full min-w-0 relative flex flex-col rounded-[4px] overflow-hidden border-2 border-ink shadow-md bg-graph"
          >
            <div className="order-2 flex-1 min-h-0 relative z-0">
              <GitCanvas />
              <LevelStatsBadge isMobile={false} isKeyboardOpen={false} />
            </div>

            <GoalPiP stageRef={canvasStageRef} />

            <AnimatePresence>
              {showCheatsheet && (
                <motion.div
                  key="cheatsheet-drawer"
                  initial={{ opacity: 0, x: 36, rotate: 1.4, scale: 0.97 }}
                  animate={{ opacity: 1, x: 0, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 28, rotate: 1, scale: 0.98 }}
                  transition={{ type: 'spring', stiffness: 390, damping: 30, mass: 0.8 }}
                  className="absolute top-4 right-4 bottom-4 w-[356px] max-w-[calc(100%-2rem)] z-30 flex"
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
