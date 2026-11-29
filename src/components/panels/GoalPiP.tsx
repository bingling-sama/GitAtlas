import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  CircleCheck,
  Lightbulb,
  Maximize2,
  Minimize2,
  PanelBottom,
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
import { AppIcon, useTransientIcon, type IconInput } from '@/components/ui/morph-icon';
import { Paper } from '@/components/ui/paper';
import { evaluateCompareChecks } from '@/engine/comparator';
import { getLocalizedLevel, useI18n } from '@/i18n';
import { getLevelById } from '@/levels/registry';
import { useUIStore, type GoalDockMode } from '@/store/useUIStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

const PIP_SPRING = { type: 'spring' as const, stiffness: 420, damping: 30, mass: 0.8 };
const DOCK_TRANSITION = { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const };
const RESIZE_SPRING = { stiffness: 420, damping: 34, mass: 0.65 };
const DRAG_SPRING = { stiffness: 480, damping: 36, mass: 0.55 };

/** Overlapping rounded-squares icon (larger front window upper-right, back frame lower-left) */
const POP_OUT_ICON: IconInput = [
  ['rect', { x: '8', y: '3', width: '13', height: '13', rx: '2.5' }],
  ['path', { d: 'M5.5 11H4.5A2.5 2.5 0 0 0 2 13.5v5A2.5 2.5 0 0 0 4.5 21h5a2.5 2.5 0 0 0 2.5-2.5v-1' }],
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

interface GoalPiPProps {
  isMobile?: boolean;
  isKeyboardOpen?: boolean;
  stageRef?: RefObject<HTMLElement | null>;
}

export function GoalPiP({ isMobile = false, isKeyboardOpen = false, stageRef }: GoalPiPProps) {
  const { locale, t } = useI18n();
  const mode = useWorkspaceStore((s) => s.mode);
  const activeLevelId = useWorkspaceStore((s) => s.activeLevelId);
  const world = useWorkspaceStore((s) => s.world);
  const initialWorld = useWorkspaceStore((s) => s.initialWorld);
  const shell = useWorkspaceStore((s) => s.shell);
  const executedSubcommands = useWorkspaceStore((s) => s.executedSubcommands);
  const goalWorld = useWorkspaceStore((s) => s.goalWorld);
  const levelCompleted = useWorkspaceStore((s) => s.levelCompleted);

  const showGoalPiP = useUIStore((s) => s.showGoalPiP);
  const setShowGoalPiP = useUIStore((s) => s.setShowGoalPiP);
  const toggleGoalPiP = useUIStore((s) => s.toggleGoalPiP);
  const goalDockMode = useUIStore((s) => s.goalDockMode);
  const setGoalDockMode = useUIStore((s) => s.setGoalDockMode);
  const goalDockHeight = useUIStore((s) => s.goalDockHeight);
  const setGoalDockHeight = useUIStore((s) => s.setGoalDockHeight);
  const resetGoalDockHeight = useUIStore((s) => s.resetGoalDockHeight);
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
  const [isDockDragging, setIsDockDragging] = useState(false);
  const [isDockResizing, setIsDockResizing] = useState(false);
  const [dropTarget, setDropTarget] = useState<GoalDockMode | null>(null);
  const lastDockEdgeRef = useRef<'top' | 'bottom'>(goalDockMode === 'top' ? 'top' : 'bottom');
  if (goalDockMode === 'top' || goalDockMode === 'bottom') {
    lastDockEdgeRef.current = goalDockMode;
  }

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    lastX: number;
    lastY: number;
    hasMoved: boolean;
  } | null>(null);

  const dockDragRef = useRef<{
    startX: number;
    startY: number;
    activated: boolean;
    lastDrop: GoalDockMode | null;
  } | null>(null);

  const dockResizeRef = useRef<{
    startY: number;
    origH: number;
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
  const showLiveChecklist = Boolean(
    rawLevel?.challenge ||
      rawLevel?.compareOptions?.expectedOriginFiles ||
      rawLevel?.compareOptions?.forbiddenOriginFiles ||
      rawLevel?.compareOptions?.expectedHeadFiles ||
      rawLevel?.compareOptions?.requireCleanWorkingTree ||
      rawLevel?.compareOptions?.requireEmptyStash ||
      rawLevel?.compareOptions?.requireNoConflicts
  );

  const liveChecks = useMemo(() => {
    if (!showLiveChecklist || !goalWorld || !rawLevel) return [];
    return evaluateCompareChecks(
      world,
      goalWorld,
      initialWorld,
      rawLevel.compareOptions,
      new Set(executedSubcommands),
      locale,
      shell
    );
  }, [
    showLiveChecklist,
    world,
    goalWorld,
    initialWorld,
    rawLevel,
    executedSubcommands,
    locale,
    shell,
  ]);
  const passedChecksCount = liveChecks.filter((c) => c.passed).length;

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
    if (showGoalPiP) {
      xMV.set(offset.x);
      yMV.set(offset.y);
    } else {
      xMV.set(0);
      yMV.set(0);
      if (offset.x !== 0 || offset.y !== 0) {
        setOffset({ x: 0, y: 0 });
      }
    }
  }, [showGoalPiP, offset.x, offset.y, xMV, yMV]);

  if (mode !== 'level' || !activeLevelId || !goalWorld || !rawLevel) return null;
  const level = getLocalizedLevel(rawLevel, locale);

  const totalHints = level.hints.length;
  const visibleHints = level.hints.slice(0, revealedHintsCount);
  const isModified = offset.x !== 0 || offset.y !== 0 || customSize !== null;

  const detectDropZone = (clientY: number, allowFloat: boolean): GoalDockMode | null => {
    const stageRect = stageRef?.current?.getBoundingClientRect();
    if (!stageRect || stageRect.height <= 0) return null;
    const relY = clientY - stageRect.top;
    const edgeThreshold = Math.min(84, stageRect.height * 0.22);
    if (relY <= edgeThreshold) return 'top';
    if (relY >= stageRect.height - edgeThreshold) return 'bottom';
    return allowFloat ? 'float' : null;
  };

  const resetPlacement = () => {
    setOffset({ x: 0, y: 0 });
    setCustomSize(null);
  };

  const popOutToFloat = (clientX?: number, clientY?: number) => {
    const stageRect = stageRef?.current?.getBoundingClientRect();
    let nextX = 0;
    let nextY = 0;
    if (stageRect && clientX !== undefined && clientY !== undefined) {
      // Float card is anchored top-4 right-4 (16px inset)
      const anchorRight = stageRect.right - 16;
      const anchorTop = stageRect.top + 16;
      const desiredX = clientX - anchorRight + cardWidth / 2;
      const desiredY = clientY - anchorTop - 16;
      const minX = -(stageRect.width - cardWidth - 24);
      const maxY = Math.max(0, stageRect.height - previewHeight - 96);
      nextX = clamp(desiredX, Math.min(-120, minX), 12);
      nextY = clamp(desiredY, -8, maxY);
    }
    xMV.jump(nextX);
    yMV.jump(nextY);
    smoothX.jump(nextX);
    smoothY.jump(nextY);
    setOffset({ x: nextX, y: nextY });
    setShowGoalPiP(true);
    setGoalDockMode('float');
  };

  const dockToEdge = (edge: 'top' | 'bottom') => {
    lastDockEdgeRef.current = edge;
    setOffset({ x: 0, y: 0 });
    setGoalDockMode(edge);
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();
    setIsDragging(true);
    setDropTarget(null);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
      lastX: offset.x,
      lastY: offset.y,
      hasMoved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragRef.current) return;
    e.stopPropagation();
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (!dragRef.current.hasMoved && Math.hypot(dx, dy) >= 8) {
      dragRef.current.hasMoved = true;
    }
    const stageRect = stageRef?.current?.getBoundingClientRect();
    const minX = stageRect ? Math.min(-120, -(stageRect.width - cardWidth - 16)) : -720;
    const maxY = stageRect ? Math.max(120, stageRect.height - 96) : 480;
    const nextX = clamp(dragRef.current.origX + dx, minX, 32);
    const nextY = clamp(dragRef.current.origY + dy, -16, maxY);
    dragRef.current.lastX = nextX;
    dragRef.current.lastY = nextY;
    xMV.set(nextX);
    yMV.set(nextY);
    if (dragRef.current.hasMoved) {
      setDropTarget(detectDropZone(e.clientY, false));
    }
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const info = dragRef.current;
    dragRef.current = null;
    setIsDragging(false);
    setDropTarget(null);
    if (!info) return;

    const zone = info.hasMoved ? detectDropZone(e.clientY, false) : null;
    if (zone === 'top' || zone === 'bottom') {
      dockToEdge(zone);
    } else if (info.hasMoved) {
      setOffset({ x: info.lastX, y: info.lastY });
    }
  };

  const handleDockHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();
    dockDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      activated: false,
      lastDrop: null,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDockHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dockDragRef.current) return;
    e.stopPropagation();
    const dx = e.clientX - dockDragRef.current.startX;
    const dy = e.clientY - dockDragRef.current.startY;
    if (!dockDragRef.current.activated) {
      if (Math.hypot(dx, dy) < 10) return;
      dockDragRef.current.activated = true;
      setIsDockDragging(true);
    }
    const zone = detectDropZone(e.clientY, true);
    dockDragRef.current.lastDrop = zone;
    setDropTarget(zone);
  };

  const handleDockHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const info = dockDragRef.current;
    dockDragRef.current = null;
    setIsDockDragging(false);
    setDropTarget(null);
    if (!info || !info.activated) return;
    const zone = info.lastDrop ?? detectDropZone(e.clientY, true);
    if (zone === 'top' || zone === 'bottom') {
      if (zone !== goalDockMode) {
        dockToEdge(zone);
      }
    } else if (zone === 'float') {
      popOutToFloat(e.clientX, e.clientY);
    }
  };

  const handleDockResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    setIsDockResizing(true);
    dockResizeRef.current = {
      startY: e.clientY,
      origH: goalDockHeight,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDockResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDockResizing || !dockResizeRef.current) return;
    e.stopPropagation();
    const dy = e.clientY - dockResizeRef.current.startY;
    const delta = goalDockMode === 'bottom' ? -dy : dy;
    const stageRect = stageRef?.current?.getBoundingClientRect();
    const maxH = stageRect ? Math.min(480, Math.max(220, stageRect.height - 150)) : 480;
    setGoalDockHeight(clamp(dockResizeRef.current.origH + delta, 160, maxH));
  };

  const handleDockResizePointerUp = () => {
    setIsDockResizing(false);
    dockResizeRef.current = null;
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
        <>
          <AnimatePresence initial={false}>
            {goalDockMode !== 'float' && (
              <motion.section
                key={`goal-dock-${goalDockMode}`}
                data-interactive="true"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={DOCK_TRANSITION}
                className={`${
                  goalDockMode === 'top'
                    ? 'order-1 border-b-2 border-ink/30'
                    : 'order-3 border-t-2 border-ink/30'
                } shrink-0 z-20 relative font-sans flex flex-col overflow-hidden transition-colors ${
                  levelCompleted ? 'bg-sticky-green/92' : 'bg-sticky-yellow/92'
                } ${isDockDragging ? 'opacity-65' : ''}`}
              >
          {/* Resize handle on top edge when docked at bottom */}
          {goalDockMode === 'bottom' && showGoalPiP && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label={t('goal.dockResizeTitle')}
              title={t('goal.dockResizeTitle')}
              onPointerDown={handleDockResizePointerDown}
              onPointerMove={handleDockResizePointerMove}
              onPointerUp={handleDockResizePointerUp}
              onDoubleClick={resetGoalDockHeight}
              className={`h-2 w-full shrink-0 cursor-row-resize flex items-center justify-center gap-1 select-none transition-colors ${
                isDockResizing ? 'bg-marker/25' : 'hover:bg-ink/10'
              }`}
            >
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="w-1 h-1 rounded-full"
                  style={{
                    backgroundColor: isDockResizing ? 'var(--ll-marker)' : 'var(--ll-ink-soft)',
                    opacity: isDockResizing ? 1 : 0.45,
                  }}
                />
              ))}
            </div>
          )}

          {/* Docked Header Bar (draggable to top / bottom / float) */}
          <div
            onPointerDown={handleDockHeaderPointerDown}
            onPointerMove={handleDockHeaderPointerMove}
            onPointerUp={handleDockHeaderPointerUp}
            title={t('goal.dockDragTitle')}
            className={`px-3 py-1.5 flex items-center justify-between gap-2 select-none ${
              showGoalPiP ? 'border-b border-ink/15' : ''
            } ${isDockDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            <div className="flex items-center gap-2 min-w-0">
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
              <span className="font-mono-tabular text-[11px] font-medium text-ink-soft whitespace-nowrap hidden sm:inline">
                · {t('goal.parSteps', { par: level.optimalSteps })}
                {showHeadInGoal ? t('goal.checkHead') : ''}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {totalHints > 0 && (
                <button
                  type="button"
                  disabled={revealedHintsCount >= totalHints}
                  onClick={() => {
                    if (!showGoalPiP) setShowGoalPiP(true);
                    revealNextHint();
                    hintFlash.trigger();
                  }}
                  className="flex items-center gap-1 px-2 py-0.5 mr-1 rounded-[3px] border border-ink/30 bg-slip/90 text-xs font-semibold text-ink hover:bg-slip disabled:opacity-45 cursor-pointer shrink-0"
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
              <button
                type="button"
                onClick={() => popOutToFloat()}
                className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 text-ink cursor-pointer"
                title={t('goal.popOutTitle')}
                aria-label={t('goal.popOutTitle')}
              >
                <AppIcon icon={POP_OUT_ICON} size={14} className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setGoalModalOpen(true)}
                className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 text-ink cursor-pointer"
                title={t('goal.maximizeTitle')}
                aria-label={t('goal.maximizeTitle')}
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
                className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 text-ink cursor-pointer"
                title={showGoalPiP ? t('goal.collapseTitle') : t('goal.expandTitle')}
                aria-label={showGoalPiP ? t('goal.collapseTitle') : t('goal.expandTitle')}
              >
                <AppIcon
                  icon={
                    goalDockMode === 'bottom'
                      ? showGoalPiP
                        ? ChevronDown
                        : ChevronUp
                      : showGoalPiP
                        ? ChevronUp
                        : ChevronDown
                  }
                  size={14}
                  className="size-3.5"
                />
              </button>
            </div>
          </div>

          {/* Docked Goal DAG Preview + Hints */}
          <AnimatePresence initial={false}>
            {showGoalPiP && (
              <motion.div
                key="docked-goal-body"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="overflow-hidden"
              >
                <div className="px-2.5 py-2 flex flex-col gap-2">
                  <div
                    onClick={() => setGoalModalOpen(true)}
                    style={{
                      height: goalDockHeight,
                      backgroundImage:
                        'radial-gradient(circle, color-mix(in srgb, var(--ll-ink) 14%, transparent) 1px, transparent 1px)',
                      backgroundSize: '14px 14px',
                    }}
                    className="rounded-[4px] border border-dashed border-ink/25 bg-paper/72 hover:bg-paper/88 hover:border-ink/45 transition-colors cursor-pointer relative group flex overflow-hidden"
                    title={t('goal.clickZoomTitle')}
                  >
                    <div className="flex-1 h-full p-2 relative min-w-0">
                      {hasRemoteGoal && (
                        <span className="absolute top-1 left-2 font-mono-tabular text-[11px] font-bold text-pencil-text">
                          {t('goal.localTag')}
                        </span>
                      )}
                      <MiniDagSvg repo={goalWorld.local} showHead={showHeadInGoal} compact />
                    </div>

                    {goalWorld.origin && (
                      <div
                        className="flex-1 h-full p-2 relative min-w-0 border-l border-dashed border-ink-you/40"
                        style={{
                          backgroundColor:
                            'color-mix(in srgb, var(--dag-remote-bg) 82%, transparent)',
                        }}
                      >
                        <span className="absolute top-1 left-2 font-mono-tabular text-[11px] font-bold text-ink-you">
                          {t('goal.originTag')}
                        </span>
                        <MiniDagSvg repo={goalWorld.origin} showHead={false} isOrigin compact />
                      </div>
                    )}

                    <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-[3px] bg-paper/95 border border-ink/25 font-sans text-[11px] font-medium text-ink shadow-xs opacity-0 translate-y-0.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all pointer-events-none">
                      {t('goal.clickZoom')}
                    </div>
                  </div>

                  {liveChecks.length > 0 && (
                    <div className="rounded-[3px] border border-ink/15 bg-paper/75 px-2.5 py-1.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-ink">
                        <span>{t('goal.checklistTitle')}</span>
                        <span className="font-mono-tabular text-pencil-text">
                          {t('goal.checklistProgress', {
                            done: passedChecksCount,
                            total: liveChecks.length,
                          })}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-0.5 max-h-20 overflow-y-auto">
                        {liveChecks.map((item) => (
                          <div
                            key={item.id}
                            className={`flex items-center gap-1.5 text-[11px] leading-snug ${
                              item.passed ? 'text-green font-medium' : 'text-ink-soft'
                            }`}
                          >
                            <AppIcon
                              icon={item.passed ? Check : Circle}
                              size={11}
                              className={`size-2.5 shrink-0 ${
                                item.passed ? 'text-green' : 'text-pencil-text'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <AnimatePresence initial={false}>
                    {visibleHints.length > 0 && (
                      <motion.div
                        key="dock-hints-drawer"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={PIP_SPRING}
                        className="overflow-hidden"
                      >
                        <div className="space-y-1 pt-1.5 border-t border-ink/15 max-h-24 overflow-y-auto px-1">
                          {visibleHints.map((hint, idx) => (
                            <p key={idx} className="text-xs leading-relaxed text-ink">
                              <span className="font-mono-tabular font-bold text-orange-text mr-1">
                                #{idx + 1}
                              </span>
                              {hint}
                            </p>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Resize handle on bottom edge when docked at top */}
          {goalDockMode === 'top' && showGoalPiP && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label={t('goal.dockResizeTitle')}
              title={t('goal.dockResizeTitle')}
              onPointerDown={handleDockResizePointerDown}
              onPointerMove={handleDockResizePointerMove}
              onPointerUp={handleDockResizePointerUp}
              onDoubleClick={resetGoalDockHeight}
              className={`h-2 w-full shrink-0 cursor-row-resize flex items-center justify-center gap-1 select-none transition-colors ${
                isDockResizing ? 'bg-marker/25' : 'hover:bg-ink/10'
              }`}
            >
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="w-1 h-1 rounded-full"
                  style={{
                    backgroundColor: isDockResizing ? 'var(--ll-marker)' : 'var(--ll-ink-soft)',
                    opacity: isDockResizing ? 1 : 0.45,
                  }}
                />
              ))}
            </div>
          )}
              </motion.section>
            )}
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {goalDockMode === 'float' && (
              <motion.div
                key="goal-float-layer"
                data-interactive="true"
                initial={{
                  opacity: 0,
                  scale: 0.92,
                  y: lastDockEdgeRef.current === 'bottom' ? 24 : -18,
                }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.92,
                  y: lastDockEdgeRef.current === 'bottom' ? 24 : -18,
                }}
                transition={PIP_SPRING}
                className="absolute top-4 right-4 z-20 pointer-events-none"
              >
        <AnimatePresence initial={false}>
          {!showGoalPiP ? (
            <motion.div
              key="pip-pill"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{
                opacity: 1,
                scale: 1,
                transition: { ...PIP_SPRING, delay: 0.06 },
              }}
              exit={{
                opacity: 0,
                scale: 0.85,
                transition: { duration: 0.12, ease: 'easeIn' },
              }}
              style={{ transformOrigin: 'top right' }}
              className="pointer-events-auto absolute top-0 right-0"
            >
              <Button
                type="button"
                variant="secondary"
                size="sm"
                seed="pip-expand-pill"
                onClick={toggleGoalPiP}
                className="text-xs font-semibold cursor-pointer whitespace-nowrap"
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
              initial={{ opacity: 0, scale: 0.26 }}
              animate={{
                opacity: 1,
                scale: isDragging ? 1.015 : isResizing ? 1.005 : levelCompleted ? [1, 1.035, 1] : 1,
                transition: PIP_SPRING,
              }}
              exit={{
                opacity: 0,
                scale: 0.24,
                transition: { duration: 0.2, ease: [0.4, 0, 0.2, 1] },
              }}
              style={{
                width: smoothWidth,
                x: smoothX,
                y: smoothY,
                transformOrigin: 'top right',
              }}
              className="pointer-events-auto absolute top-0 right-0"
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
                        className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 text-ink-soft hover:text-ink cursor-pointer"
                        title={t('goal.resetPosTitle')}
                        aria-label={t('goal.resetPosTitle')}
                      >
                        <AppIcon icon={RotateCcw} size={13} className="size-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dockToEdge('bottom')}
                      className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 text-ink cursor-pointer"
                      title={t('goal.dockBottomTitle')}
                      aria-label={t('goal.dockBottomTitle')}
                    >
                      <AppIcon icon={PanelBottom} size={14} className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setGoalModalOpen(true)}
                      className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 text-ink cursor-pointer"
                      title={t('goal.maximizeTitle')}
                      aria-label={t('goal.maximizeTitle')}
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
                      className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 text-ink cursor-pointer"
                      title={t('goal.collapseTitle')}
                      aria-label={t('goal.collapseTitle')}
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
                      'radial-gradient(circle, color-mix(in srgb, var(--ll-ink) 14%, transparent) 1px, transparent 1px)',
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

                {/* Live Acceptance Checklist (for Challenge & Working-Tree levels) */}
                {liveChecks.length > 0 && (
                  <div className="mx-2.5 mb-1.5 rounded-[3px] border border-ink/15 bg-paper/75 px-2 py-1.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-ink">
                      <span>{t('goal.checklistTitle')}</span>
                      <span className="font-mono-tabular text-pencil-text">
                        {t('goal.checklistProgress', {
                          done: passedChecksCount,
                          total: liveChecks.length,
                        })}
                      </span>
                    </div>
                    <div className="space-y-0.5 max-h-24 overflow-y-auto">
                      {liveChecks.map((item) => (
                        <div
                          key={item.id}
                          className={`flex items-center gap-1.5 text-[11px] leading-snug ${
                            item.passed ? 'text-green font-medium' : 'text-ink-soft'
                          }`}
                        >
                          <AppIcon
                            icon={item.passed ? Check : Circle}
                            size={11}
                            className={`size-2.5 shrink-0 ${
                              item.passed ? 'text-green' : 'text-pencil-text'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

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
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      {/* VS Code-style Dock Drop-Zone Overlay while dragging Goal panel */}
      <AnimatePresence>
        {!isMobile && (isDragging || isDockDragging) && dropTarget && (
          <motion.div
            key={`drop-zone-${dropTarget}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="absolute inset-0 z-25 pointer-events-none"
          >
            {dropTarget === 'top' && (
              <div className="absolute top-2 inset-x-2 h-24 rounded-[4px] border-2 border-dashed border-marker bg-marker/15 backdrop-blur-[1px] flex items-center justify-center">
                <span className="px-3 py-1 rounded-[3px] bg-paper/95 border border-marker text-xs font-hand font-bold text-ink shadow-xs">
                  {t('goal.dropTop')}
                </span>
              </div>
            )}
            {dropTarget === 'bottom' && (
              <div className="absolute bottom-2 inset-x-2 h-24 rounded-[4px] border-2 border-dashed border-marker bg-marker/15 backdrop-blur-[1px] flex items-center justify-center">
                <span className="px-3 py-1 rounded-[3px] bg-paper/95 border border-marker text-xs font-hand font-bold text-ink shadow-xs">
                  {t('goal.dropBottom')}
                </span>
              </div>
            )}
            {dropTarget === 'float' && (
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-24 rounded-[4px] border-2 border-dashed border-marker bg-sticky-yellow/25 backdrop-blur-[1px] flex items-center justify-center">
                <span className="px-3 py-1 rounded-[3px] bg-paper/95 border border-marker text-xs font-hand font-bold text-ink shadow-xs">
                  {t('goal.dropFloat')}
                </span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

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

          {/* Live Acceptance Checklist in expanded modal (essential on mobile) */}
          {liveChecks.length > 0 && (
            <div className="rounded-[4px] border border-ink/20 bg-paper/80 px-3 py-2 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-ink">
                <span>{t('goal.checklistTitle')}</span>
                <span className="font-mono-tabular text-pencil-text">
                  {t('goal.checklistProgress', {
                    done: passedChecksCount,
                    total: liveChecks.length,
                  })}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 max-h-28 overflow-y-auto">
                {liveChecks.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center gap-1.5 text-xs ${
                      item.passed ? 'text-green font-medium' : 'text-ink-soft'
                    }`}
                  >
                    <AppIcon
                      icon={item.passed ? Check : Circle}
                      size={12}
                      className={`size-3 shrink-0 ${
                        item.passed ? 'text-green' : 'text-pencil-text'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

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
