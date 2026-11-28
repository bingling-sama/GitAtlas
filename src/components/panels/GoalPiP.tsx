import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Lightbulb,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide';
import { InteractiveMiniDag, measureMiniDagBounds, MiniDagSvg } from '@/components/canvas/MiniDagSvg';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AppIcon, useTransientIcon } from '@/components/ui/morph-icon';
import { Paper } from '@/components/ui/paper';
import { getLocalizedLevel, useI18n } from '@/i18n';
import { getLevelById } from '@/levels/registry';
import { useUIStore } from '@/store/useUIStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

const PIP_SPRING = { type: 'spring' as const, stiffness: 420, damping: 30, mass: 0.8 };
const RESIZE_SPRING = { stiffness: 420, damping: 34, mass: 0.65 };
const DRAG_SPRING = { stiffness: 480, damping: 36, mass: 0.55 };

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

interface GoalPiPProps {
  isMobile?: boolean;
  isKeyboardOpen?: boolean;
}

export function GoalPiP({ isMobile = false, isKeyboardOpen = false }: GoalPiPProps) {
  const { locale, t } = useI18n();
  const mode = useWorkspaceStore((s) => s.mode);
  const activeLevelId = useWorkspaceStore((s) => s.activeLevelId);
  const goalWorld = useWorkspaceStore((s) => s.goalWorld);
  const levelCompleted = useWorkspaceStore((s) => s.levelCompleted);

  const showGoalPiP = useUIStore((s) => s.showGoalPiP);
  const toggleGoalPiP = useUIStore((s) => s.toggleGoalPiP);
  const goalModalOpen = useUIStore((s) => s.goalModalOpen);
  const setGoalModalOpen = useUIStore((s) => s.setGoalModalOpen);
  const revealedHintsCount = useUIStore((s) => s.revealedHintsCount);
  const revealNextHint = useUIStore((s) => s.revealNextHint);
  const hintFlash = useTransientIcon(Lightbulb, Sparkles, 600);

  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [customSize, setCustomSize] = useState<{ width: number; previewHeight: number } | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    lastX: number;
    lastY: number;
  } | null>(null);

  const resizeRef = useRef<{
    startX: number;
    startY: number;
    origW: number;
    origH: number;
    lastW: number;
    lastH: number;
  } | null>(null);

  // Reset manual size override on level change so each level auto-fits its goal graph cleanly
  useEffect(() => {
    setCustomSize(null);
  }, [activeLevelId]);

  const rawLevel = activeLevelId ? getLevelById(activeLevelId) : undefined;
  const showHeadInGoal = Boolean(rawLevel?.compareOptions?.compareHead);
  const hasRemoteGoal = Boolean(goalWorld?.origin);

  // Content-adaptive default dimensions based on the goal DAG's true bounding box
  const autoSize = useMemo(() => {
    if (!goalWorld) return { width: 248, previewHeight: 212 };
    const localBounds = measureMiniDagBounds(goalWorld.local, {
      showHead: showHeadInGoal,
      compact: true,
    });

    if (goalWorld.origin) {
      const originBounds = measureMiniDagBounds(goalWorld.origin, {
        showHead: false,
        isOrigin: true,
        compact: true,
      });
      const combinedW = (localBounds.width + originBounds.width) * 0.72 + 28;
      const maxH = Math.max(localBounds.height, originBounds.height) * 0.72 + 24;
      return {
        width: Math.round(clamp(combinedW, 356, 436)),
        previewHeight: Math.round(clamp(maxH, 192, 268)),
      };
    }

    // Target ~0.76 scale so commit circles (~34px) & branch badges stay crisp without wasted whitespace
    const targetScale = 0.76;
    const idealPreviewW = localBounds.width * targetScale + 20;
    const idealPreviewH = localBounds.height * targetScale + 16;
    const width = Math.round(clamp(idealPreviewW + 20, 252, 324));
    const previewHeight = Math.round(clamp(idealPreviewH, 188, 272));
    return { width, previewHeight };
  }, [goalWorld, showHeadInGoal]);

  const cardWidth = customSize?.width ?? autoSize.width;
  const previewHeight = customSize?.previewHeight ?? autoSize.previewHeight;

  // Spring-driven motion values so drag, corner resize, level-change auto-fit, and reset all glide smoothly
  const widthMV = useMotionValue(cardWidth);
  const previewHMV = useMotionValue(previewHeight);
  const xMV = useMotionValue(offset.x);
  const yMV = useMotionValue(offset.y);

  const smoothWidth = useSpring(widthMV, RESIZE_SPRING);
  const smoothPreviewH = useSpring(previewHMV, RESIZE_SPRING);
  const smoothX = useSpring(xMV, DRAG_SPRING);
  const smoothY = useSpring(yMV, DRAG_SPRING);

  useEffect(() => {
    widthMV.set(cardWidth);
    previewHMV.set(previewHeight);
  }, [cardWidth, previewHeight, widthMV, previewHMV]);

  useEffect(() => {
    xMV.set(offset.x);
    yMV.set(offset.y);
  }, [offset.x, offset.y, xMV, yMV]);

  if (mode !== 'level' || !activeLevelId || !goalWorld || !rawLevel) return null;
  const level = getLocalizedLevel(rawLevel, locale);

  const totalHints = level.hints.length;
  const visibleHints = level.hints.slice(0, revealedHintsCount);
  const isModified = offset.x !== 0 || offset.y !== 0 || customSize !== null;

  const resetPlacement = () => {
    setOffset({ x: 0, y: 0 });
    setCustomSize(null);
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
      lastX: offset.x,
      lastY: offset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragRef.current) return;
    e.stopPropagation();
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextX = clamp(dragRef.current.origX + dx, -720, 32);
    const nextY = clamp(dragRef.current.origY + dy, -16, 480);
    dragRef.current.lastX = nextX;
    dragRef.current.lastY = nextY;
    xMV.set(nextX);
    yMV.set(nextY);
  };

  const handleHeaderPointerUp = () => {
    if (dragRef.current) {
      setOffset({ x: dragRef.current.lastX, y: dragRef.current.lastY });
    }
    setIsDragging(false);
    dragRef.current = null;
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    setIsResizing(true);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: cardWidth,
      origH: previewHeight,
      lastW: cardWidth,
      lastH: previewHeight,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizing || !resizeRef.current) return;
    e.stopPropagation();
    // Anchored top-right: dragging bottom-left corner outward (left/down) expands the note
    const dx = e.clientX - resizeRef.current.startX;
    const dy = e.clientY - resizeRef.current.startY;
    const minW = hasRemoteGoal ? 300 : 204;
    const nextW = Math.round(clamp(resizeRef.current.origW - dx, minW, 540));
    const nextH = Math.round(clamp(resizeRef.current.origH + dy, 136, 420));
    resizeRef.current.lastW = nextW;
    resizeRef.current.lastH = nextH;
    widthMV.set(nextW);
    previewHMV.set(nextH);
  };

  const handleResizePointerUp = () => {
    if (resizeRef.current) {
      setCustomSize({
        width: resizeRef.current.lastW,
        previewHeight: resizeRef.current.lastH,
      });
    }
    setIsResizing(false);
    resizeRef.current = null;
  };

  return (
    <>
      {isMobile ? (
        !isKeyboardOpen && (
          <div
            data-interactive="true"
            className="absolute top-2 right-2 z-20 pointer-events-auto"
          >
            <Button
              type="button"
              variant="secondary"
              size="xs"
              seed="pip-mobile-pill"
              onClick={() => setGoalModalOpen(true)}
              className="text-xs font-semibold cursor-pointer shadow-xs"
            >
              <AppIcon
                icon={levelCompleted ? CircleCheck : Target}
                spring="bouncy"
                size={13}
                className={`size-3.5 ${levelCompleted ? 'text-green' : 'text-marker'}`}
              />
              <span>{levelCompleted ? t('goal.achieved') : t('app.goal')}</span>
            </Button>
          </div>
        )
      ) : (
        <div
          data-interactive="true"
          className="absolute top-4 right-4 z-20 flex flex-col items-end gap-2 pointer-events-none"
        >
        <AnimatePresence mode="wait" initial={false}>
          {!showGoalPiP ? (
            <motion.div
              key="pip-pill"
              initial={{ opacity: 0, scale: 0.9, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: -6 }}
              transition={PIP_SPRING}
              className="pointer-events-auto"
            >
              <Button
                type="button"
                variant="secondary"
                size="sm"
                seed="pip-expand-pill"
                onClick={toggleGoalPiP}
                className="text-xs font-semibold cursor-pointer"
              >
                <AppIcon
                  icon={levelCompleted ? CircleCheck : Target}
                  spring="bouncy"
                  size={14}
                  className={`size-3.5 ${levelCompleted ? 'text-green' : 'text-marker'}`}
                />
                <span>{t('goal.expandPill')}</span>
                <AppIcon icon={ChevronDown} size={14} className="size-3.5" />
              </Button>
            </motion.div>
          ) : (
            <motion.div
              key="pip-card"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{
                opacity: 1,
                scale: isDragging ? 1.015 : isResizing ? 1.005 : levelCompleted ? [1, 1.035, 1] : 1,
              }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={PIP_SPRING}
              style={{
                width: smoothWidth,
                x: smoothX,
                y: smoothY,
                transformOrigin: 'top right',
              }}
              className="pointer-events-auto relative"
            >
              <Paper
                stock={levelCompleted ? 'sticky-green' : 'sticky-yellow'}
                tape="top"
                tilt={isDragging ? -1 : isResizing ? 0.2 : 0.55}
                seed={`goal-pip-${level.id}`}
                className="w-full overflow-hidden font-sans relative"
              >
                {/* Draggable Sticky-Note Header */}
                <div
                  onPointerDown={handleHeaderPointerDown}
                  onPointerMove={handleHeaderPointerMove}
                  onPointerUp={handleHeaderPointerUp}
                  onDoubleClick={resetPlacement}
                  title={t('goal.dragTitle')}
                  className={`px-3 pt-2.5 pb-2 border-b border-ink/15 flex items-center justify-between gap-1.5 select-none ${
                    isDragging ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AppIcon
                      icon={levelCompleted ? CircleCheck : Target}
                      spring="bouncy"
                      size={15}
                      className={`size-3.5 shrink-0 ${levelCompleted ? 'text-green' : 'text-marker'}`}
                    />
                    <span className="font-hand text-sm font-bold text-ink truncate">
                      {levelCompleted
                        ? t('goal.achieved')
                        : hasRemoteGoal
                          ? t('goal.titleLocalRemote')
                          : t('goal.titleLocal')}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {isModified && (
                      <button
                        type="button"
                        onClick={resetPlacement}
                        className="p-1 rounded hover:bg-ink/10 text-ink-soft hover:text-ink cursor-pointer"
                        title={t('goal.resetPosTitle')}
                      >
                        <AppIcon icon={RotateCcw} size={13} className="size-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setGoalModalOpen(true)}
                      className="p-1 rounded hover:bg-ink/10 text-ink cursor-pointer"
                      title={t('goal.maximizeTitle')}
                    >
                      <AppIcon
                        icon={goalModalOpen ? Minimize2 : Maximize2}
                        size={14}
                        className="size-3.5"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={toggleGoalPiP}
                      className="p-1 rounded hover:bg-ink/10 text-ink cursor-pointer"
                      title={t('goal.collapseTitle')}
                    >
                      <AppIcon icon={ChevronUp} size={14} className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* Content-Adaptive Hand-Sketched Goal DAG Window (spring-animated height) */}
                <motion.div
                  onClick={() => setGoalModalOpen(true)}
                  style={{
                    height: smoothPreviewH,
                    backgroundImage:
                      'radial-gradient(circle, rgba(42, 36, 32, 0.13) 1px, transparent 1px)',
                    backgroundSize: '14px 14px',
                  }}
                  className="mx-2.5 my-2 rounded-[4px] border border-dashed border-ink/25 bg-paper/72 hover:bg-paper/88 hover:border-ink/45 transition-colors cursor-pointer relative group flex overflow-hidden"
                  title={t('goal.clickZoomTitle')}
                >
                  <div className="flex-1 h-full p-2 relative min-w-0">
                    {hasRemoteGoal && (
                      <span className="absolute top-1 left-1.5 font-mono-tabular text-[11px] font-bold text-pencil-text">
                        {t('goal.localTag')}
                      </span>
                    )}
                    <MiniDagSvg repo={goalWorld.local} showHead={showHeadInGoal} compact />
                  </div>

                  {goalWorld.origin && (
                    <div
                      className="flex-1 h-full p-2 relative min-w-0 border-l border-dashed border-ink-you/40"
                      style={{ backgroundColor: 'color-mix(in srgb, var(--dag-remote-bg) 82%, transparent)' }}
                    >
                      <span className="absolute top-1 left-1.5 font-mono-tabular text-[11px] font-bold text-ink-you">
                        {t('goal.originTag')}
                      </span>
                      <MiniDagSvg repo={goalWorld.origin} showHead={false} isOrigin compact />
                    </div>
                  )}

                  <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-[3px] bg-paper/95 border border-ink/25 font-sans text-[11px] font-medium text-ink shadow-xs opacity-0 translate-y-0.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all pointer-events-none">
                    {t('goal.clickZoom')}
                  </div>
                </motion.div>

                {/* Footer: PAR badge + Hint reveal + Smooth unfolding hints */}
                <div className="px-3 pb-2.5 pt-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pl-2">
                    <span className="font-mono-tabular text-[11px] font-medium text-ink-soft whitespace-nowrap">
                      {t('goal.parSteps', { par: level.optimalSteps })}
                      {showHeadInGoal ? t('goal.checkHead') : ''}
                    </span>
                    {totalHints > 0 && (
                      <button
                        type="button"
                        disabled={revealedHintsCount >= totalHints}
                        onClick={() => {
                          revealNextHint();
                          hintFlash.trigger();
                        }}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-[3px] border border-ink/30 bg-slip/90 text-xs font-semibold text-ink hover:bg-slip disabled:opacity-45 cursor-pointer shrink-0"
                      >
                        <AppIcon
                          icon={revealedHintsCount >= totalHints ? Sparkles : hintFlash.icon}
                          spring="bouncy"
                          size={12}
                          className="size-3 text-marker"
                        />
                        <span>
                          {revealedHintsCount < totalHints
                            ? t('goal.hintBtn', { shown: revealedHintsCount, total: totalHints })
                            : t('goal.allHints')}
                        </span>
                      </button>
                    )}
                  </div>

                  <AnimatePresence initial={false}>
                    {visibleHints.length > 0 && (
                      <motion.div
                        key="hints-drawer"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={PIP_SPRING}
                        className="overflow-hidden"
                      >
                        <div className="space-y-1.5 pt-2 mt-2 border-t border-ink/15">
                          <AnimatePresence initial={false}>
                            {visibleHints.map((hint, idx) => (
                              <motion.p
                                key={idx}
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.18 }}
                                className="text-xs leading-relaxed text-ink"
                              >
                                <span className="font-mono-tabular font-bold text-orange-text mr-1">
                                  #{idx + 1}
                                </span>
                                {hint}
                              </motion.p>
                            ))}
                          </AnimatePresence>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Bottom-Left Subtle Hand-Drawn Resize Grip */}
                <div
                  onPointerDown={handleResizePointerDown}
                  onPointerMove={handleResizePointerMove}
                  onPointerUp={handleResizePointerUp}
                  title={t('goal.resizeTitle')}
                  aria-label={t('goal.resizeTitle')}
                  className={`absolute bottom-0 left-0 w-6 h-6 cursor-nesw-resize flex items-end justify-start p-1 transition-opacity select-none ${
                    isResizing ? 'opacity-100 text-marker' : 'opacity-45 hover:opacity-95 text-ink'
                  }`}
                >
                  <svg viewBox="0 0 12 12" width="11" height="11">
                    <path
                      d="M2 2 L10 10 M2 6 L6 10"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </Paper>
            </motion.div>
          )}
        </AnimatePresence>
        </div>
      )}

      <Dialog open={goalModalOpen} onOpenChange={setGoalModalOpen}>
        <DialogContent
          stock="paper"
          tape="both"
          seed={`goal-dialog-${level.id}`}
          className={`${hasRemoteGoal ? 'sm:max-w-5xl' : 'sm:max-w-3xl'} font-sans`}
        >
          <DialogHeader>
            <div className="flex items-center gap-2">
              <Badge variant="default" size="sm" seed="goal-dlg-badge" className="font-mono-tabular">
                {level.id.toUpperCase()}
              </Badge>
              <DialogTitle className="font-hand text-xl">
                {t('goal.modalTitle', { title: level.title })}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs font-sans text-ink-soft">
              {showHeadInGoal ? t('goal.modalHeadDesc') : t('goal.modalNoHeadDesc')}
            </DialogDescription>
          </DialogHeader>

          <div
            className={`${
              hasRemoteGoal ? 'h-[min(500px,56dvh)] flex-col sm:flex-row' : 'h-[min(460px,50dvh)]'
            } min-h-[260px] sm:min-h-[360px] rounded-[4px] border border-pencil-mark/60 dag-dot-grid flex overflow-hidden`}
          >
            <div className="flex-1 h-full relative min-w-0 min-h-0">
              {hasRemoteGoal && (
                <Badge
                  variant="outline"
                  size="sm"
                  seed="dlg-local"
                  className="absolute top-2.5 left-2.5 z-10 pointer-events-none"
                >
                  {t('goal.localTag')}
                </Badge>
              )}
              <InteractiveMiniDag
                repo={goalWorld.local}
                showHead={showHeadInGoal}
                topInset={hasRemoteGoal ? 36 : 14}
              />
            </div>

            {goalWorld.origin && (
              <div className="flex-1 h-full relative min-w-0 min-h-0 border-t-2 sm:border-t-0 sm:border-l-2 border-dashed border-ink-you/40 dag-remote-grid">
                <Badge
                  variant="secondary"
                  size="sm"
                  seed="dlg-origin"
                  className="absolute top-2.5 left-2.5 z-10 pointer-events-none text-ink-you"
                >
                  {t('goal.originTag')}
                </Badge>
                <InteractiveMiniDag
                  repo={goalWorld.origin}
                  showHead={false}
                  isOrigin
                  topInset={36}
                />
              </div>
            )}
          </div>

          {/* Hints & PAR section (always accessible in modal, especially essential on mobile) */}
          <div className="rounded-[4px] border border-ink/20 bg-sticky-yellow/45 px-3 py-2 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-tabular text-xs font-semibold text-ink-soft">
                {t('goal.parSteps', { par: level.optimalSteps })}
                {showHeadInGoal ? t('goal.checkHead') : ''}
              </span>
              {totalHints > 0 && (
                <button
                  type="button"
                  disabled={revealedHintsCount >= totalHints}
                  onClick={() => {
                    revealNextHint();
                    hintFlash.trigger();
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-[3px] border border-ink/30 bg-slip/95 text-xs font-semibold text-ink hover:bg-slip disabled:opacity-45 cursor-pointer shrink-0"
                >
                  <AppIcon
                    icon={revealedHintsCount >= totalHints ? Sparkles : hintFlash.icon}
                    spring="bouncy"
                    size={12}
                    className="size-3 text-marker"
                  />
                  <span>
                    {revealedHintsCount < totalHints
                      ? t('goal.hintBtn', { shown: revealedHintsCount, total: totalHints })
                      : t('goal.allHints')}
                  </span>
                </button>
              )}
            </div>
            {visibleHints.length > 0 && (
              <div className="space-y-1 pt-1.5 border-t border-ink/15 max-h-28 overflow-y-auto">
                {visibleHints.map((hint, idx) => (
                  <p key={idx} className="text-xs leading-relaxed text-ink">
                    <span className="font-mono-tabular font-bold text-orange-text mr-1">
                      #{idx + 1}
                    </span>
                    {hint}
                  </p>
                ))}
              </div>
            )}
          </div>

          <DialogFooter className="sm:items-center sm:justify-between">
            <span className="hidden sm:inline text-xs text-pencil-text font-sans">
              {t('goal.modalInteractHint')}
            </span>
            <Button
              type="button"
              variant="default"
              size="sm"
              seed="goal-dlg-ok"
              onClick={() => setGoalModalOpen(false)}
              className="text-xs font-semibold cursor-pointer"
            >
              {t('goal.backToWork')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
