import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Cloud,
  Focus,
  GitCommitHorizontal,
  GitMerge,
  Minus,
  Plus,
  X,
} from 'lucide';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AppIcon, useTransientIcon } from '@/components/ui/morph-icon';
import { Paper } from '@/components/ui/paper';
import { computeTreeDiffSummary } from '@/engine/diffEngine';
import type { RepoState } from '@/engine/types';
import { useI18n } from '@/i18n';
import { computeDagLayout, type LayoutNode } from '@/layout/dagLayout';
import { useUIStore } from '@/store/useUIStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

/** Looseleaf stationery sticky-note color palette for feature branches (adapts to light & dark) */
const BRANCH_PALETTE = [
  { bg: 'var(--dag-branch-0-bg)', border: 'var(--dag-branch-0-border)', text: 'var(--dag-branch-0-text)' },
  { bg: 'var(--dag-branch-1-bg)', border: 'var(--dag-branch-1-border)', text: 'var(--dag-branch-1-text)' },
  { bg: 'var(--dag-branch-2-bg)', border: 'var(--dag-branch-2-border)', text: 'var(--dag-branch-2-text)' },
  { bg: 'var(--dag-branch-3-bg)', border: 'var(--dag-branch-3-border)', text: 'var(--dag-branch-3-text)' },
];

function getBranchStyle(name: string, isMain: boolean) {
  if (isMain) {
    return {
      bg: 'var(--dag-branch-main-bg)',
      border: 'var(--dag-branch-main-border)',
      text: 'var(--dag-branch-main-text)',
    };
  }
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return BRANCH_PALETTE[hash % BRANCH_PALETTE.length];
}

const SPRING = { type: 'spring' as const, stiffness: 380, damping: 28, mass: 0.85 };
const CAMERA_SPRING = { type: 'spring' as const, stiffness: 280, damping: 30, mass: 0.9 };

interface RepoStageProps {
  repo: RepoState;
  isOrigin: boolean;
  selectedCommitId: string | null;
  onSelectCommit: (id: string | null) => void;
  isMobile?: boolean;
  isKeyboardOpen?: boolean;
  hideSheetLabel?: boolean;
}

function RepoStage({
  repo,
  isOrigin,
  selectedCommitId,
  onSelectCommit,
  isMobile = false,
  isKeyboardOpen = false,
  hideSheetLabel = false,
}: RepoStageProps) {
  const { t } = useI18n();
  const layout = useMemo(() => computeDagLayout(repo), [repo]);
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 600, height: 560 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [animateCamera, setAnimateCamera] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchOriginRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    zoom: number;
    panX: number;
    panY: number;
  } | null>(null);
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  panRef.current = pan;
  zoomRef.current = zoom;

  const fitIcon = useTransientIcon(Focus, Check, 480);
  const hasFittedOnceRef = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fitToView = useCallback(
    (smooth = true) => {
      const { bounds } = layout;
      const padX = isMobile ? 36 : 64;
      const padY = isMobile ? (isKeyboardOpen ? 28 : 48) : 88;
      const minZoom = isMobile ? 0.34 : 0.45;
      const scaleX = (size.width - padX) / bounds.width;
      const scaleY = (size.height - padY) / bounds.height;
      const nextZoom = Math.min(1.12, Math.max(minZoom, Math.min(scaleX, scaleY)));
      const centerX = (bounds.minX + bounds.maxX) / 2;
      const centerY = (bounds.minY + bounds.maxY) / 2;

      setAnimateCamera(smooth);
      setZoom(nextZoom);
      setPan({
        x: size.width / 2 - centerX * nextZoom,
        y: size.height / 2 - centerY * nextZoom,
      });
    },
    [layout, size.width, size.height, isMobile, isKeyboardOpen]
  );

  const zoomAroundCenter = useCallback(
    (factor: number) => {
      const nextZoom = Math.min(2.2, Math.max(0.35, zoom * factor));
      const ratio = nextZoom / zoom;
      const cx = size.width / 2;
      const cy = size.height / 2;
      setAnimateCamera(true);
      setPan((prev) => ({
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      }));
      setZoom(nextZoom);
    },
    [zoom, size.width, size.height]
  );

  const prevSignatureRef = useRef<string>('');
  useEffect(() => {
    if (size.width === 0 || size.height === 0) return;
    const sig = `${layout.nodes.length}:${Math.round(size.width / 50)}:${Math.round(size.height / 50)}`;
    if (prevSignatureRef.current !== sig) {
      prevSignatureRef.current = sig;
      const smooth = hasFittedOnceRef.current;
      hasFittedOnceRef.current = true;
      fitToView(smooth);
    }
  }, [layout.nodes.length, size.width, size.height, fitToView]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextZoom = Math.min(2.2, Math.max(0.35, zoom * factor));
    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;
    const ratio = nextZoom / zoom;
    setAnimateCamera(false);
    setPan({
      x: cursorX - (cursorX - pan.x) * ratio,
      y: cursorY - (cursorY - pan.y) * ratio,
    });
    setZoom(nextZoom);
  };

  const startPinchFromPointers = () => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    const dist = Math.max(10, Math.hypot(dx, dy));
    const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
    const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
    pinchOriginRef.current = {
      dist,
      midX,
      midY,
      zoom: zoomRef.current,
      panX: panRef.current.x,
      panY: panRef.current.y,
    };
    dragOriginRef.current = null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-interactive="true"]')) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setAnimateCamera(false);
    setIsPanning(true);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (activePointersRef.current.size >= 2) {
      startPinchFromPointers();
    } else {
      pinchOriginRef.current = null;
      dragOriginRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: panRef.current.x,
        panY: panRef.current.y,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size >= 2 && pinchOriginRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const dist = Math.max(10, Math.hypot(dx, dy));
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;

      const origin = pinchOriginRef.current;
      const nextZoom = Math.min(2.2, Math.max(0.34, origin.zoom * (dist / origin.dist)));
      const ratio = nextZoom / origin.zoom;

      setZoom(nextZoom);
      setPan({
        x: midX - (origin.midX - origin.panX) * ratio,
        y: midY - (origin.midY - origin.panY) * ratio,
      });
      return;
    }

    if (!isPanning || !dragOriginRef.current) return;
    setPan({
      x: dragOriginRef.current.panX + (e.clientX - dragOriginRef.current.x),
      y: dragOriginRef.current.panY + (e.clientY - dragOriginRef.current.y),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size === 1) {
      // Transition cleanly back to single-finger pan
      const [remaining] = Array.from(activePointersRef.current.values());
      pinchOriginRef.current = null;
      dragOriginRef.current = {
        x: remaining.x,
        y: remaining.y,
        panX: panRef.current.x,
        panY: panRef.current.y,
      };
      return;
    }
    setIsPanning(false);
    dragOriginRef.current = null;
    pinchOriginRef.current = null;
  };

  const headIsDetached = !isOrigin && repo.head.type === 'detached';
  const lockedSet = new Set(repo.lockedBranches ?? []);

  return (
    <div
      ref={containerRef}
      className={`relative flex-1 h-full overflow-hidden select-none touch-none ${
        isPanning ? 'cursor-grabbing' : 'cursor-grab'
      } ${isOrigin ? 'dag-remote-grid' : 'dag-dot-grid'}`}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest('[data-interactive="true"]')) {
          onSelectCommit(null);
        }
      }}
    >
      {/* Classic Looseleaf Red Notebook Margin Line (Local Sheet, desktop only) */}
      {!isOrigin && !isMobile && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-9 w-px opacity-55"
          style={{ backgroundColor: 'var(--ll-rule-red)' }}
        />
      )}

      {/* Top-Left Notebook Sheet Label */}
      {!hideSheetLabel && (
        <div
          className={`absolute z-10 pointer-events-none flex flex-wrap items-center gap-x-2 gap-y-1 ${
            isMobile ? 'top-2 left-2.5 right-24' : 'top-3.5 left-12 right-4'
          }`}
        >
          <Badge
            variant={isOrigin ? 'secondary' : 'outline'}
            size={isMobile ? 'sm' : 'default'}
            seed={isOrigin ? 'sheet-origin' : 'sheet-local'}
            className={`whitespace-nowrap shrink-0 ${isOrigin ? 'text-ink-you' : 'text-ink'}`}
          >
            {isOrigin && <AppIcon icon={Cloud} size={13} className="size-3" />}
            <span>
              {isMobile
                ? isOrigin
                  ? t('canvas.originShort')
                  : t('canvas.localShort')
                : isOrigin
                  ? t('canvas.originSheet')
                  : t('canvas.localSheet')}
            </span>
          </Badge>
          {!isMobile && (
            <span className="font-mono-tabular text-xs text-pencil-text whitespace-nowrap">
              {t('canvas.stats', {
                commits: layout.nodes.length,
                branches: Object.keys(repo.branches).length,
              })}
            </span>
          )}
        </div>
      )}

      {/* Main SVG Stage (3 Clean Layers: Edges -> Commit Nodes -> Ref Badges) */}
      <svg className="w-full h-full block">
        <AnimatePresence initial={false}>
        <motion.g
          initial={false}
          animate={{ x: pan.x, y: pan.y, scale: zoom }}
          transition={animateCamera && !isPanning ? CAMERA_SPRING : { duration: 0 }}
          style={{ originX: 0, originY: 0, transformBox: 'view-box' }}
        >
          {/* LAYER 1: Fountain-Pen Ink Edges */}
          {layout.edges.map((edge) => (
            <motion.path
              key={edge.id}
              d={edge.path}
              fill="none"
              stroke={
                edge.isOrphan
                  ? 'var(--ll-pencil-mark)'
                  : edge.isMergeEdge
                    ? 'var(--ll-green)'
                    : isOrigin
                      ? 'var(--ll-ink-you)'
                      : 'var(--ll-ink-soft)'
              }
              strokeWidth={edge.isOrphan ? 2 : 2.6}
              strokeDasharray={edge.isOrphan ? '5 4' : edge.isMergeEdge ? '7 4' : undefined}
              strokeLinecap="round"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: edge.isOrphan ? 0.55 : 1 }}
              transition={{ duration: 0.28 }}
            />
          ))}

          {/* LAYER 2: Hand-Inked Commit Circles */}
          {layout.nodes.map((node) => {
            const isSelected = !isOrigin && node.id === selectedCommitId;
            const highlightHead = !isOrigin && node.isHead;

            return (
              <motion.g
                key={`node-${node.id}`}
                initial={{ opacity: 0, scale: 0.65, x: node.x, y: node.y + 24 }}
                animate={{
                  opacity: node.isOrphan ? 0.44 : 1,
                  scale: 1,
                  x: node.x,
                  y: node.y,
                }}
                transition={SPRING}
              >
                {/* Looseleaf Highlighter Yellow Halo on Active HEAD Commit */}
                {highlightHead && (
                  <motion.circle
                    r={31}
                    fill="var(--ll-hi)"
                    fillOpacity={0.38}
                    stroke="var(--ll-marker)"
                    strokeWidth={2}
                    strokeDasharray="6 3"
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={SPRING}
                  />
                )}

                <AnimatePresence>
                  {isSelected && (
                    <motion.circle
                      key={`sel-${node.id}`}
                      r={28}
                      fill="none"
                      stroke="var(--ll-ink-you)"
                      strokeWidth={2}
                      strokeDasharray="3 2"
                      initial={{ scale: 0.78, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.82, opacity: 0 }}
                      transition={SPRING}
                    />
                  )}
                </AnimatePresence>

                <motion.g
                  data-interactive="true"
                  whileHover={isOrigin ? undefined : { scale: 1.07 }}
                  whileTap={isOrigin ? undefined : { scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 480, damping: 26 }}
                  className={isOrigin ? 'cursor-default' : 'cursor-pointer'}
                  onClick={(e) => {
                    if (isOrigin) return;
                    e.stopPropagation();
                    onSelectCommit(node.id === selectedCommitId ? null : node.id);
                  }}
                >
                  {/* Subtle risograph offset fill shadow */}
                  <circle
                    cx={2.5}
                    cy={2.5}
                    r={21.5}
                    fill={
                      highlightHead
                        ? 'var(--ll-marker)'
                        : isOrigin
                          ? 'var(--ll-sticky-blue)'
                          : 'var(--dag-node-orphan-fill)'
                    }
                    fillOpacity={highlightHead ? 0.42 : 0.7}
                  />
                  <circle
                    r={22}
                    fill={
                      highlightHead
                        ? 'var(--ll-marker)'
                        : isOrigin
                          ? 'var(--dag-node-remote-fill)'
                          : 'var(--dag-node-fill)'
                    }
                    stroke={
                      isOrigin && !highlightHead ? 'var(--ll-ink-you)' : 'var(--ll-ink)'
                    }
                    strokeWidth={2.4}
                    strokeDasharray={node.isOrphan ? '4 3' : undefined}
                  />
                  <text
                    y={4.5}
                    textAnchor="middle"
                    fill={highlightHead ? 'var(--dag-node-head-text)' : 'var(--ll-ink)'}
                    fontSize={12}
                    fontWeight={700}
                    className="font-mono-tabular pointer-events-none"
                  >
                    {node.id}
                  </text>
                </motion.g>
              </motion.g>
            );
          })}

          {/* LAYER 3: Collision-Free Stationery Ref Badges */}
          {layout.nodes.map((node) => {
            const highlightHead = !isOrigin && node.isHead;
            const totalRefs =
              node.branches.length +
              (!isOrigin ? node.remoteBranches.length : 0) +
              (highlightHead && headIsDetached ? 1 : 0);

            if (totalRefs === 0 && node.tags.length === 0) return null;
            const side = node.refSide;

            return (
              <motion.g
                key={`refs-${node.id}`}
                initial={{ opacity: 0, x: node.x, y: node.y + 12 }}
                animate={{ opacity: 1, x: node.x, y: node.y }}
                transition={SPRING}
              >
                {node.branches.map((branch, idx) => {
                  const isLocked = isOrigin && lockedSet.has(branch.name);
                  const style = isLocked
                    ? {
                        bg: 'var(--dag-branch-locked-bg)',
                        border: 'var(--dag-branch-locked-border)',
                        text: 'var(--dag-branch-locked-text)',
                      }
                    : getBranchStyle(branch.name, branch.isMain);
                  const displayLabel = isLocked ? `🔒 ${branch.name}` : branch.name;
                  const badgeWidth = Math.max(76, displayLabel.length * 8.4 + 26);
                  const showHead = !isOrigin && branch.isHead;
                  const headWidth = 54;
                  const headGap = 6;

                  if (side === 'top') {
                    const combinedW = showHead ? badgeWidth + headGap + headWidth : badgeWidth;
                    const bx = -combinedW / 2;
                    const by = -62 - idx * 32;
                    return (
                      <motion.g
                        key={branch.name}
                        layoutId={`${isOrigin ? 'origin' : 'local'}-branch-${branch.name}`}
                        transition={SPRING}
                      >
                        {idx === 0 && (
                          <line
                            x1={0}
                            y1={-24}
                            x2={0}
                            y2={by + 26}
                            stroke={style.border}
                            strokeWidth={1.6}
                            strokeDasharray="3 2"
                          />
                        )}
                        <rect
                          x={bx + 2}
                          y={by + 2}
                          width={badgeWidth}
                          height={26}
                          rx={3}
                          fill="rgba(58,44,30,0.14)"
                        />
                        <rect
                          x={bx}
                          y={by}
                          width={badgeWidth}
                          height={26}
                          rx={3}
                          fill={style.bg}
                          stroke={style.border}
                          strokeWidth={1.7}
                        />
                        <text
                          x={bx + badgeWidth / 2}
                          y={by + 17}
                          textAnchor="middle"
                          fill={style.text}
                          fontSize={12}
                          fontWeight={700}
                          className="font-mono-tabular"
                        >
                          {displayLabel}
                        </text>
                        {showHead && (
                          <g>
                            <rect
                              x={bx + badgeWidth + headGap}
                              y={by + 1}
                              width={headWidth}
                              height={24}
                              rx={3}
                              fill="var(--ll-marker)"
                              stroke="var(--ll-ink)"
                              strokeWidth={1.5}
                            />
                            <text
                              x={bx + badgeWidth + headGap + headWidth / 2}
                              y={by + 17}
                              textAnchor="middle"
                              fill="#fffdf6"
                              fontSize={12}
                              fontWeight={700}
                              className="font-mono-tabular"
                            >
                              HEAD
                            </text>
                          </g>
                        )}
                      </motion.g>
                    );
                  }

                  const placeRight = side === 'right';
                  const bx = placeRight ? 38 : -(38 + badgeWidth);
                  const by = -13 + idx * 32;
                  const lineStartX = placeRight ? 24 : -24;
                  const lineEndX = placeRight ? bx : bx + badgeWidth;

                  return (
                    <motion.g
                      key={branch.name}
                      layoutId={`${isOrigin ? 'origin' : 'local'}-branch-${branch.name}`}
                      transition={SPRING}
                    >
                      <line
                        x1={lineStartX}
                        y1={0}
                        x2={lineEndX}
                        y2={by + 13}
                        stroke={style.border}
                        strokeWidth={1.6}
                        strokeDasharray="3 2"
                      />
                      <rect
                        x={bx + 2}
                        y={by + 2}
                        width={badgeWidth}
                        height={26}
                        rx={3}
                        fill="rgba(58,44,30,0.14)"
                      />
                      <rect
                        x={bx}
                        y={by}
                        width={badgeWidth}
                        height={26}
                        rx={3}
                        fill={style.bg}
                        stroke={style.border}
                        strokeWidth={1.7}
                      />
                      <text
                        x={bx + badgeWidth / 2}
                        y={by + 17}
                        textAnchor="middle"
                        fill={style.text}
                        fontSize={12}
                        fontWeight={700}
                        className="font-mono-tabular"
                      >
                        {displayLabel}
                      </text>

                      {showHead && (
                        <g>
                          <rect
                            x={placeRight ? bx + badgeWidth + headGap : bx - headWidth - headGap}
                            y={by + 1}
                            width={headWidth}
                            height={24}
                            rx={3}
                            fill="var(--ll-marker)"
                            stroke="var(--ll-ink)"
                            strokeWidth={1.5}
                          />
                          <text
                            x={
                              placeRight
                                ? bx + badgeWidth + headGap + headWidth / 2
                                : bx - headGap - headWidth / 2
                            }
                            y={by + 17}
                            textAnchor="middle"
                            fill="#fffdf6"
                            fontSize={12}
                            fontWeight={700}
                            className="font-mono-tabular"
                          >
                            HEAD
                          </text>
                        </g>
                      )}
                    </motion.g>
                  );
                })}

                {/* Remote Tracking Branches (o/main, o/foo) */}
                {!isOrigin &&
                  node.remoteBranches.map((rb, idx) => {
                    const slotIdx = node.branches.length + idx;
                    const badgeWidth = Math.max(82, rb.name.length * 8.4 + 28);

                    if (side === 'top') {
                      const bx = -badgeWidth / 2;
                      const by = -62 - slotIdx * 32;
                      return (
                        <motion.g
                          key={rb.name}
                          layoutId={`remote-track-${rb.name}`}
                          transition={SPRING}
                        >
                          {slotIdx === 0 && (
                            <line
                              x1={0}
                              y1={-24}
                              x2={0}
                              y2={by + 26}
                              stroke="var(--ll-grape)"
                              strokeWidth={1.6}
                              strokeDasharray="2 2"
                            />
                          )}
                          <rect
                            x={bx}
                            y={by}
                            width={badgeWidth}
                            height={26}
                            rx={3}
                            fill="var(--dag-remote-branch-bg)"
                            stroke="var(--dag-remote-branch-border)"
                            strokeWidth={1.6}
                          />
                          <circle cx={bx + 11} cy={by + 13} r={3} fill="var(--dag-remote-branch-border)" />
                          <text
                            x={bx + badgeWidth / 2 + 5}
                            y={by + 17}
                            textAnchor="middle"
                            fill="var(--dag-remote-branch-text)"
                            fontSize={12}
                            fontWeight={700}
                            className="font-mono-tabular"
                          >
                            {rb.name}
                          </text>
                        </motion.g>
                      );
                    }

                    const placeRight = side === 'right';
                    const bx = placeRight ? 38 : -(38 + badgeWidth);
                    const by = -13 + slotIdx * 32;
                    const lineStartX = placeRight ? 24 : -24;
                    const lineEndX = placeRight ? bx : bx + badgeWidth;

                    return (
                      <motion.g
                        key={rb.name}
                        layoutId={`remote-track-${rb.name}`}
                        transition={SPRING}
                      >
                        <line
                          x1={lineStartX}
                          y1={0}
                          x2={lineEndX}
                          y2={by + 13}
                          stroke="var(--ll-grape)"
                          strokeWidth={1.6}
                          strokeDasharray="2 2"
                        />
                        <rect
                          x={bx}
                          y={by}
                          width={badgeWidth}
                          height={26}
                          rx={3}
                          fill="var(--dag-remote-branch-bg)"
                          stroke="var(--dag-remote-branch-border)"
                          strokeWidth={1.6}
                        />
                        <circle cx={bx + 11} cy={by + 13} r={3} fill="var(--dag-remote-branch-border)" />
                        <text
                          x={bx + badgeWidth / 2 + 5}
                          y={by + 17}
                          textAnchor="middle"
                          fill="var(--dag-remote-branch-text)"
                          fontSize={12}
                          fontWeight={700}
                          className="font-mono-tabular"
                        >
                          {rb.name}
                        </text>
                      </motion.g>
                    );
                  })}

                {/* Detached HEAD Capsule */}
                {highlightHead && headIsDetached && (
                  <motion.g
                    layoutId="local-detached-head"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={SPRING}
                  >
                    {(() => {
                      const slotIdx = node.branches.length + node.remoteBranches.length;
                      if (side === 'top') {
                        const hx = -38;
                        const hy = -62 - slotIdx * 32;
                        return (
                          <>
                            {slotIdx === 0 && (
                              <line
                                x1={0}
                                y1={-24}
                                x2={0}
                                y2={hy + 26}
                                stroke="var(--ll-marker)"
                                strokeWidth={1.6}
                                strokeDasharray="3 2"
                              />
                            )}
                            <rect
                              x={hx}
                              y={hy}
                              width={76}
                              height={26}
                              rx={3}
                              fill="var(--ll-marker)"
                              stroke="var(--ll-ink)"
                              strokeWidth={1.6}
                            />
                            <text
                              x={0}
                              y={hy + 17}
                              textAnchor="middle"
                              fill="#fffdf6"
                              fontSize={12}
                              fontWeight={700}
                              className="font-mono-tabular"
                            >
                              HEAD*
                            </text>
                          </>
                        );
                      }

                      const placeRight = side === 'right';
                      const offsetY = slotIdx * 32 - 13;
                      const hx = placeRight ? 38 : -114;
                      return (
                        <>
                          <line
                            x1={placeRight ? 24 : -24}
                            y1={0}
                            x2={placeRight ? hx : hx + 76}
                            y2={offsetY + 13}
                            stroke="var(--ll-marker)"
                            strokeWidth={1.6}
                            strokeDasharray="3 2"
                          />
                          <rect
                            x={hx}
                            y={offsetY}
                            width={76}
                            height={26}
                            rx={3}
                            fill="var(--ll-marker)"
                            stroke="var(--ll-ink)"
                            strokeWidth={1.6}
                          />
                          <text
                            x={hx + 38}
                            y={offsetY + 17}
                            textAnchor="middle"
                            fill="#fffdf6"
                            fontSize={12}
                            fontWeight={700}
                            className="font-mono-tabular"
                          >
                            HEAD*
                          </text>
                        </>
                      );
                    })()}
                  </motion.g>
                )}

                {/* Tag Sticky Tabs */}
                {node.tags.map((tag, idx) => {
                  const tw = Math.max(58, tag.name.length * 8.2 + 22);
                  if (node.tagSide === 'bottom') {
                    const tx = -tw / 2;
                    const ty = 34 + idx * 28;
                    return (
                      <motion.g
                        key={tag.name}
                        initial={{ opacity: 0, scale: 0.72, y: -6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={SPRING}
                      >
                        {idx === 0 && (
                          <line
                            x1={0}
                            y1={24}
                            x2={0}
                            y2={ty}
                            stroke="var(--ll-hi-deep)"
                            strokeWidth={1.6}
                          />
                        )}
                        <rect
                          x={tx}
                          y={ty}
                          width={tw}
                          height={24}
                          rx={3}
                          fill="var(--dag-tag-bg)"
                          stroke="var(--dag-tag-border)"
                          strokeWidth={1.6}
                        />
                        <text
                          x={0}
                          y={ty + 16}
                          textAnchor="middle"
                          fill="var(--dag-tag-text)"
                          fontSize={12}
                          fontWeight={700}
                          className="font-mono-tabular"
                        >
                          #{tag.name}
                        </text>
                      </motion.g>
                    );
                  }

                  const tagSideRight = node.tagSide === 'right';
                  const tx = tagSideRight ? 38 : -(38 + tw);
                  const ty = -12 + idx * 30;
                  return (
                    <motion.g
                      key={tag.name}
                      initial={{ opacity: 0, scale: 0.72, x: tagSideRight ? -8 : 8 }}
                      animate={{ opacity: 1, scale: 1, x: 0 }}
                      transition={SPRING}
                    >
                      <line
                        x1={tagSideRight ? 24 : -24}
                        y1={0}
                        x2={tagSideRight ? tx : tx + tw}
                        y2={ty + 12}
                        stroke="var(--ll-hi-deep)"
                        strokeWidth={1.6}
                      />
                      <rect
                        x={tx}
                        y={ty}
                        width={tw}
                        height={24}
                        rx={3}
                        fill="var(--dag-tag-bg)"
                        stroke="var(--dag-tag-border)"
                        strokeWidth={1.6}
                      />
                      <text
                        x={tx + tw / 2}
                        y={ty + 16}
                        textAnchor="middle"
                        fill="var(--dag-tag-text)"
                        fontSize={12}
                        fontWeight={700}
                        className="font-mono-tabular"
                      >
                        #{tag.name}
                      </text>
                    </motion.g>
                  );
                })}
              </motion.g>
            );
          })}
        </motion.g>
        </AnimatePresence>
      </svg>

      {/* Looseleaf Paper Slip Viewport Control Dock (hidden on mobile while soft keyboard is open) */}
      {!(isMobile && isKeyboardOpen) && (
        <Paper
          data-interactive="true"
          stock="slip"
          tilt={false}
          shadow="slip"
          seed={isOrigin ? 'dock-origin' : 'dock-local'}
          className={`absolute z-10 flex items-center gap-1 border border-pencil-mark/70 whitespace-nowrap ${
            isMobile
              ? 'bottom-2 right-2 px-1.5 py-1'
              : 'bottom-4 left-1/2 -translate-x-1/2 px-2.5 py-1.5'
          }`}
        >
          <button
            type="button"
            onClick={() => zoomAroundCenter(0.85)}
            className="p-1 rounded hover:bg-ink/10 active:scale-90 transition-transform text-ink cursor-pointer"
            aria-label={t('canvas.zoomOut')}
            title={t('canvas.zoomOutShort')}
          >
            <AppIcon icon={Minus} size={14} className="size-3.5" />
          </button>
          {!isMobile && (
            <span className="w-11 text-center font-mono-tabular text-xs font-semibold text-ink-soft">
              {Math.round(zoom * 100)}%
            </span>
          )}
          <button
            type="button"
            onClick={() => zoomAroundCenter(1.15)}
            className="p-1 rounded hover:bg-ink/10 active:scale-90 transition-transform text-ink cursor-pointer"
            aria-label={t('canvas.zoomIn')}
            title={t('canvas.zoomInShort')}
          >
            <AppIcon icon={Plus} size={14} className="size-3.5" />
          </button>
          <div className="w-px h-4 bg-pencil-mark/50 mx-0.5 sm:mx-1" />
          <button
            type="button"
            onClick={() => {
              fitToView(true);
              fitIcon.trigger();
            }}
            className="flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded text-xs font-sans font-semibold text-ink hover:bg-ink/10 active:scale-95 transition-transform cursor-pointer"
            title={t('canvas.fitTitle')}
          >
            <AppIcon
              icon={fitIcon.icon}
              spring="bouncy"
              size={14}
              className={`size-3.5 ${fitIcon.active ? 'text-green' : ''}`}
            />
            {!isMobile && <span>{t('canvas.fit')}</span>}
          </button>
        </Paper>
      )}
    </div>
  );
}

interface GitCanvasProps {
  isMobile?: boolean;
  isKeyboardOpen?: boolean;
}

export function GitCanvas({ isMobile = false, isKeyboardOpen = false }: GitCanvasProps) {
  const { t } = useI18n();
  const world = useWorkspaceStore((s) => s.world);
  const lastEvents = useWorkspaceStore((s) => s.lastEvents);
  const runCommand = useWorkspaceStore((s) => s.runCommand);
  const selectedCommitId = useUIStore((s) => s.selectedCommitId);
  const setSelectedCommitId = useUIStore((s) => s.setSelectedCommitId);
  const mobileRemoteView = useUIStore((s) => s.mobileRemoteView);
  const setMobileRemoteView = useUIStore((s) => s.setMobileRemoteView);

  const localLayout = useMemo(() => computeDagLayout(world.local), [world.local]);
  const selectedNode: LayoutNode | undefined = localLayout.nodes.find(
    (n) => n.id === selectedCommitId
  );

  const [transferToast, setTransferToast] = useState<{
    id: number;
    direction: 'fetch' | 'push';
    count: number;
  } | null>(null);

  useEffect(() => {
    const transfer = lastEvents.find((ev) => ev.type === 'REMOTE_TRANSFER');
    if (transfer && transfer.type === 'REMOTE_TRANSFER') {
      const id = Date.now();
      setTransferToast({ id, direction: transfer.direction, count: transfer.commitIds.length });
      const timer = window.setTimeout(() => {
        setTransferToast((curr) => (curr?.id === id ? null : curr));
      }, 1500);
      return () => window.clearTimeout(timer);
    }
  }, [lastEvents]);

  useEffect(() => {
    if (!selectedCommitId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedCommitId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedCommitId, setSelectedCommitId]);

  const showLocalStage = !isMobile || !world.origin || mobileRemoteView !== 'origin';
  const showOriginStage = Boolean(world.origin) && (!isMobile || mobileRemoteView !== 'local');
  const isSplitWithOrigin = showLocalStage && showOriginStage;

  return (
    <div className="relative w-full h-full flex overflow-hidden">
      {/* Mobile Remote View Switcher (Local / Origin / Split) */}
      {isMobile && world.origin && (
        <div
          data-interactive="true"
          className="absolute top-2 left-2 z-20 flex items-center gap-0.5 p-0.5 rounded-[4px] border border-ink/70 bg-slip/95 shadow-xs select-none"
        >
          {(
            [
              { id: 'local', label: t('canvas.localShort') },
              { id: 'origin', label: t('canvas.originShort') },
              { id: 'split', label: t('canvas.splitShort') },
            ] as const
          ).map((tab) => {
            const active = mobileRemoteView === tab.id;
            const highlightTransfer =
              transferToast &&
              ((tab.id === 'origin' && transferToast.direction === 'push' && !active) ||
                (tab.id === 'local' && transferToast.direction === 'fetch' && !active));
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileRemoteView(tab.id)}
                className={`relative px-2 py-0.5 rounded-[3px] text-[11px] font-mono-tabular font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-ink text-paper shadow-xs'
                    : 'text-ink-soft hover:bg-ink/8'
                }`}
              >
                {tab.label}
                {highlightTransfer && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-marker animate-pulse" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Local Graph Paper Sheet */}
      {showLocalStage && (
        <RepoStage
          repo={world.local}
          isOrigin={false}
          selectedCommitId={selectedCommitId}
          onSelectCommit={setSelectedCommitId}
          isMobile={isMobile}
          isKeyboardOpen={isKeyboardOpen}
          hideSheetLabel={isMobile && Boolean(world.origin)}
        />
      )}

      {/* Dual-Sheet Notebook Fold Divider & Origin Sheet (basis-0 ensures true 50/50 split) */}
      <AnimatePresence initial={false}>
        {world.origin && showOriginStage && (
          <motion.div
            key="origin-sheet-pane"
            initial={{ opacity: 0, flexGrow: 0.0001 }}
            animate={{ opacity: 1, flexGrow: 1 }}
            exit={{ opacity: 0, flexGrow: 0.0001 }}
            transition={CAMERA_SPRING}
            className="flex basis-0 min-w-0 h-full relative overflow-hidden"
          >
            {isSplitWithOrigin && (
              <div className="relative w-0 z-20 flex items-center justify-center">
                <div className="h-full border-l-2 border-dashed border-ink-you/50" />
                <AnimatePresence>
                  {transferToast && (
                    <motion.div
                      key={transferToast.id}
                      initial={{ opacity: 0, scale: 0.7, x: transferToast.direction === 'push' ? -30 : 30 }}
                      animate={{ opacity: 1, scale: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.85, x: transferToast.direction === 'push' ? 30 : -30 }}
                      transition={SPRING}
                      className="absolute px-3 py-1.5 rounded-[3px] border-2 border-ink font-mono-tabular text-xs font-bold text-[#fffdf6] flex items-center gap-1.5 whitespace-nowrap shadow-md"
                      style={{
                        backgroundColor:
                          transferToast.direction === 'push'
                            ? 'var(--ll-marker)'
                            : 'var(--ll-ink-you)',
                      }}
                    >
                      {transferToast.direction === 'fetch' && (
                        <AppIcon icon={ArrowLeft} spring="bouncy" size={14} className="size-3.5" />
                      )}
                      <span>
                        {transferToast.direction === 'push'
                          ? t('canvas.transferPush', { count: transferToast.count })
                          : t('canvas.transferFetch', { count: transferToast.count })}
                      </span>
                      {transferToast.direction === 'push' && (
                        <AppIcon icon={ArrowRight} spring="bouncy" size={14} className="size-3.5" />
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            <RepoStage
              repo={world.origin}
              isOrigin
              selectedCommitId={null}
              onSelectCommit={setSelectedCommitId}
              isMobile={isMobile}
              isKeyboardOpen={isKeyboardOpen}
              hideSheetLabel={isMobile}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Transfer Toast when in single-sheet remote view */}
      <AnimatePresence>
        {isMobile && !isSplitWithOrigin && transferToast && (
          <motion.div
            key={`mobile-toast-${transferToast.id}`}
            initial={{ opacity: 0, y: -8, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.92 }}
            transition={SPRING}
            className="absolute top-10 left-1/2 -translate-x-1/2 z-20 px-2.5 py-1 rounded-[3px] border-2 border-ink font-mono-tabular text-xs font-bold text-[#fffdf6] flex items-center gap-1.5 whitespace-nowrap shadow-md pointer-events-none"
            style={{
              backgroundColor:
                transferToast.direction === 'push'
                  ? 'var(--ll-marker)'
                  : 'var(--ll-ink-you)',
            }}
          >
            {transferToast.direction === 'fetch' && (
              <AppIcon icon={ArrowLeft} spring="bouncy" size={13} className="size-3.5" />
            )}
            <span>
              {transferToast.direction === 'push'
                ? t('canvas.transferPush', { count: transferToast.count })
                : t('canvas.transferFetch', { count: transferToast.count })}
            </span>
            {transferToast.direction === 'push' && (
              <AppIcon icon={ArrowRight} spring="bouncy" size={13} className="size-3.5" />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Looseleaf Index-Card Node Inspector (Bottom-Left on desktop, Bottom-Sheet Strip on mobile) */}
      <AnimatePresence>
        {selectedNode && (
          <motion.div
            data-interactive="true"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.16 }}
            className={
              isMobile
                ? 'absolute bottom-2 left-2 right-2 z-30 max-h-[85%] overflow-y-auto'
                : 'absolute bottom-20 left-4 z-20 w-64 sm:w-72'
            }
          >
            <Paper
              stock="card"
              tape={isMobile ? false : 'top'}
              tilt={isMobile ? 0 : -0.6}
              seed={`inspector-${selectedNode.id}`}
              className={isMobile ? 'p-2.5 border border-ink/70 font-sans' : 'p-3.5 border border-ink/70 font-sans'}
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-pencil-mark/50">
                <div className="flex items-center gap-2">
                  <AppIcon
                    icon={selectedNode.commit.parents.length > 1 ? GitMerge : GitCommitHorizontal}
                    spring="bouncy"
                    size={16}
                    className="size-4 text-marker"
                  />
                  <span className="font-mono-tabular text-sm font-bold text-ink">
                    {selectedNode.id}
                  </span>
                  {selectedNode.isOrphan && (
                    <Badge variant="outline" size="sm" seed="orphan-badge">
                      {t('canvas.orphan')}
                    </Badge>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCommitId(null)}
                  className="p-0.5 rounded hover:bg-ink/10 text-ink cursor-pointer"
                  aria-label={t('canvas.closeInspector')}
                >
                  <AppIcon icon={X} size={14} className="size-3.5" />
                </button>
              </div>

              <div className="mt-2.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-pencil-text">{t('canvas.parents')}</span>
                  <span className="font-mono-tabular font-semibold text-ink">
                    {selectedNode.commit.parents.length > 0
                      ? selectedNode.commit.parents.join(', ')
                      : t('canvas.noParents')}
                  </span>
                </div>
                {selectedNode.commit.originId && (
                  <div className="flex justify-between">
                    <span className="text-pencil-text">{t('canvas.copiedFrom')}</span>
                    <span className="font-mono-tabular font-semibold text-ink-you">
                      {selectedNode.commit.originId}
                    </span>
                  </div>
                )}
                {selectedNode.commit.message && (
                  <div className="pt-1 text-ink-soft italic">
                    “{selectedNode.commit.message}”
                  </div>
                )}

                {(() => {
                  const parentId = selectedNode.commit.parents[0];
                  const parentTree = parentId ? world.local.commits[parentId]?.tree : undefined;
                  const fileChanges = computeTreeDiffSummary(parentTree, selectedNode.commit.tree);
                  if (fileChanges.length === 0) return null;
                  return (
                    <div className="pt-2 mt-1.5 border-t border-pencil-mark/40 space-y-1">
                      <div className="text-[11px] font-mono-tabular font-semibold text-pencil-text">
                        {t('canvas.parents') === 'Parents'
                          ? `Files changed (${fileChanges.length})`
                          : `文件改动 (${fileChanges.length})`}
                      </div>
                      <div className="max-h-24 overflow-y-auto space-y-0.5 pr-1">
                        {fileChanges.map((fc) => (
                          <button
                            key={fc.path}
                            type="button"
                            onClick={() => runCommand(`git show ${selectedNode.id}`)}
                            className="w-full flex items-center justify-between gap-2 px-1.5 py-0.5 rounded-[2px] hover:bg-ink/8 text-left font-mono-tabular text-[11px] cursor-pointer"
                            title={`git show ${selectedNode.id}`}
                          >
                            <span className="truncate text-ink">
                              <span
                                className={
                                  fc.status === 'added'
                                    ? 'text-green font-bold mr-1'
                                    : fc.status === 'deleted'
                                      ? 'text-red font-bold mr-1'
                                      : 'text-marker font-bold mr-1'
                                }
                              >
                                {fc.status === 'added' ? 'A' : fc.status === 'deleted' ? 'D' : 'M'}
                              </span>
                              {fc.path}
                            </span>
                            <span className="shrink-0 text-[10px]">
                              {fc.additions > 0 && <span className="text-green">+{fc.additions}</span>}
                              {fc.deletions > 0 && <span className="text-red ml-1">-{fc.deletions}</span>}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="mt-3 pt-2.5 border-t border-pencil-mark/50 flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  seed="node-show"
                  onClick={() => runCommand(`git show ${selectedNode.id}`)}
                  className="font-mono-tabular cursor-pointer"
                >
                  show
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  seed="node-co"
                  onClick={() => runCommand(`git checkout ${selectedNode.id}`)}
                  className="flex-1 font-mono-tabular cursor-pointer"
                >
                  checkout
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  seed="node-cp"
                  onClick={() => runCommand(`git cherry-pick ${selectedNode.id}`)}
                  className="flex-1 font-mono-tabular cursor-pointer"
                >
                  cherry-pick
                </Button>
              </div>
            </Paper>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
