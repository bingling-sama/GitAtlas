import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Focus, Minus, Plus } from 'lucide';
import { AppIcon, useTransientIcon } from '@/components/ui/morph-icon';
import { Paper } from '@/components/ui/paper';
import type { RepoState } from '@/engine/types';
import { useI18n } from '@/i18n';
import { computeDagLayout, type LayoutNode } from '@/layout/dagLayout';

const CAMERA_SPRING = { type: 'spring' as const, stiffness: 280, damping: 30, mass: 0.9 };
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3.0;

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

interface RefChip {
  key: string;
  label: string;
  width: number;
  bg: string;
  border: string;
  text: string;
}

interface ComputedMiniScene {
  nodes: Array<
    LayoutNode & {
      sx: number;
      sy: number;
      refs: RefChip[];
      tagWidths: number[];
    }
  >;
  edges: Array<{
    id: string;
    path: string;
    isMergeEdge: boolean;
  }>;
  bounds: {
    minX: number;
    minY: number;
    width: number;
    height: number;
  };
  radius: number;
}

function buildMiniScene(
  repo: RepoState,
  options: { showHead: boolean; hideOrphans: boolean; isOrigin: boolean; compact: boolean }
): ComputedMiniScene {
  const { showHead, hideOrphans, isOrigin, compact } = options;
  const layout = computeDagLayout(repo);
  const visibleRaw = hideOrphans ? layout.nodes.filter((n) => !n.isOrphan) : layout.nodes;

  const xScale = compact ? 0.88 : 1;
  const yScale = compact ? 0.78 : 1;
  const radius = compact ? 22 : 20;
  const headHalo = radius + 6.5;
  const refGap = compact ? 30 : 32;
  const refHeight = 24;
  const refStep = 27;
  const tagHeight = 22;
  const tagStep = 25;

  const headIsDetached = !isOrigin && repo.head.type === 'detached';
  const lockedSet = new Set(repo.lockedBranches ?? []);

  const nodeMap = new Map<string, { sx: number; sy: number }>();
  const nodes = visibleRaw.map((node) => {
    const sx = node.x * xScale;
    const sy = node.y * yScale;
    nodeMap.set(node.id, { sx, sy });

    const highlightHead = !isOrigin && showHead && node.isHead;
    const refs: RefChip[] = [];

    for (const branch of node.branches) {
      const isLocked = isOrigin && lockedSet.has(branch.name);
      const style = isLocked
        ? {
            bg: 'var(--dag-branch-locked-bg)',
            border: 'var(--dag-branch-locked-border)',
            text: 'var(--dag-branch-locked-text)',
          }
        : getBranchStyle(branch.name, branch.isMain);
      const label = `${isLocked ? '🔒 ' : ''}${branch.name}${!isOrigin && showHead && branch.isHead ? '*' : ''}`;
      refs.push({
        key: `b-${branch.name}`,
        label,
        width: Math.max(58, label.length * 7.8 + 18),
        ...style,
      });
    }

    if (!isOrigin) {
      for (const rb of node.remoteBranches) {
        refs.push({
          key: `rb-${rb.name}`,
          label: rb.name,
          width: Math.max(60, rb.name.length * 7.8 + 18),
          bg: 'var(--dag-remote-branch-bg)',
          border: 'var(--dag-remote-branch-border)',
          text: 'var(--dag-remote-branch-text)',
        });
      }
    }

    if (highlightHead && headIsDetached) {
      refs.push({
        key: 'detached-head',
        label: 'HEAD*',
        width: 62,
        bg: 'var(--ll-marker)',
        border: 'var(--ll-ink)',
        text: 'var(--dag-node-head-text)',
      });
    }

    const tagWidths = node.tags.map((tg) => Math.max(50, tg.name.length * 7.8 + 18));

    return {
      ...node,
      sx,
      sy,
      refs,
      tagWidths,
    };
  });

  const edges = layout.edges
    .filter((e) => nodeMap.has(e.fromId) && nodeMap.has(e.toId))
    .map((e) => {
      const from = nodeMap.get(e.fromId)!;
      const to = nodeMap.get(e.toId)!;
      const path =
        Math.abs(from.sx - to.sx) < 1
          ? `M ${from.sx} ${from.sy} L ${to.sx} ${to.sy}`
          : `M ${from.sx} ${from.sy} C ${from.sx} ${(from.sy + to.sy) / 2}, ${to.sx} ${(from.sy + to.sy) / 2}, ${to.sx} ${to.sy}`;
      return {
        id: e.id,
        path,
        isMergeEdge: e.isMergeEdge,
      };
    });

  if (nodes.length === 0) {
    return {
      nodes,
      edges,
      bounds: { minX: -90, minY: -90, width: 180, height: 180 },
      radius,
    };
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const n of nodes) {
    const highlightHead = !isOrigin && showHead && n.isHead;
    const nodeExtent = highlightHead ? headHalo : radius + 2;
    let left = n.sx - nodeExtent;
    let right = n.sx + nodeExtent;
    let top = n.sy - nodeExtent;
    let bottom = n.sy + nodeExtent;

    if (n.refs.length > 0) {
      const maxRefW = Math.max(...n.refs.map((r) => r.width));
      if (n.refSide === 'top') {
        left = Math.min(left, n.sx - maxRefW / 2);
        right = Math.max(right, n.sx + maxRefW / 2);
        top = Math.min(top, n.sy - (radius + 14 + n.refs.length * refStep));
      } else if (n.refSide === 'right') {
        right = Math.max(right, n.sx + refGap + maxRefW);
        bottom = Math.max(bottom, n.sy - 12 + (n.refs.length - 1) * refStep + refHeight);
      } else {
        left = Math.min(left, n.sx - refGap - maxRefW);
        bottom = Math.max(bottom, n.sy - 12 + (n.refs.length - 1) * refStep + refHeight);
      }
    }

    if (n.tagWidths.length > 0) {
      const maxTagW = Math.max(...n.tagWidths);
      if (n.tagSide === 'bottom') {
        left = Math.min(left, n.sx - maxTagW / 2);
        right = Math.max(right, n.sx + maxTagW / 2);
        bottom = Math.max(bottom, n.sy + radius + 12 + n.tagWidths.length * tagStep);
      } else if (n.tagSide === 'right') {
        right = Math.max(right, n.sx + refGap + maxTagW);
        bottom = Math.max(bottom, n.sy - 11 + (n.tagWidths.length - 1) * tagStep + tagHeight);
      } else {
        left = Math.min(left, n.sx - refGap - maxTagW);
        bottom = Math.max(bottom, n.sy - 11 + (n.tagWidths.length - 1) * tagStep + tagHeight);
      }
    }

    minX = Math.min(minX, left);
    maxX = Math.max(maxX, right);
    minY = Math.min(minY, top);
    maxY = Math.max(maxY, bottom);
  }

  const margin = compact ? 16 : 24;
  const rawW = maxX - minX + margin * 2;
  const rawH = maxY - minY + margin * 2;
  const width = Math.max(compact ? 140 : 200, rawW);
  const height = Math.max(compact ? 120 : 160, rawH);

  // Keep content centered when hitting minimum width/height floor
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return {
    nodes,
    edges,
    bounds: {
      minX: centerX - width / 2,
      minY: centerY - height / 2,
      width,
      height,
    },
    radius,
  };
}

/** Measures the tight natural dimensions of a mini DAG for content-adaptive container sizing. */
export function measureMiniDagBounds(
  repo: RepoState,
  options?: { showHead?: boolean; hideOrphans?: boolean; isOrigin?: boolean; compact?: boolean }
): { width: number; height: number } {
  const scene = buildMiniScene(repo, {
    showHead: options?.showHead ?? true,
    hideOrphans: options?.hideOrphans ?? true,
    isOrigin: options?.isOrigin ?? false,
    compact: options?.compact ?? true,
  });
  return { width: scene.bounds.width, height: scene.bounds.height };
}

interface MiniDagSvgProps {
  repo: RepoState;
  showHead?: boolean;
  hideOrphans?: boolean;
  isOrigin?: boolean;
  /** Tighter spacing & larger relative typography for small PiP thumbnails */
  compact?: boolean;
  className?: string;
}

function MiniDagSceneLayers({
  scene,
  showHead,
  isOrigin,
  compact,
}: {
  scene: ComputedMiniScene;
  showHead: boolean;
  isOrigin: boolean;
  compact: boolean;
}) {
  const r = scene.radius;
  const refGap = compact ? 30 : 32;
  const refStep = 27;

  return (
    <>
      {/* LAYER 1: Edges */}
      {scene.edges.map((edge) => (
        <path
          key={edge.id}
          d={edge.path}
          fill="none"
          stroke={
            edge.isMergeEdge
              ? 'var(--ll-green)'
              : isOrigin
                ? 'var(--ll-ink-you)'
                : 'var(--ll-ink-soft)'
          }
          strokeWidth={compact ? 2.8 : 2.4}
          strokeDasharray={edge.isMergeEdge ? '6 4' : undefined}
          strokeLinecap="round"
        />
      ))}

      {/* LAYER 2: Commit Circles */}
      {scene.nodes.map((node) => {
        const highlightHead = !isOrigin && showHead && node.isHead;
        return (
          <g key={`c-${node.id}`} transform={`translate(${node.sx}, ${node.sy})`}>
            {highlightHead && (
              <circle
                r={r + 6.5}
                fill="var(--ll-hi)"
                fillOpacity={0.44}
                stroke="var(--ll-marker)"
                strokeWidth={2}
                strokeDasharray="5 3"
              />
            )}
            <circle
              r={r}
              fill={
                highlightHead
                  ? 'var(--ll-marker)'
                  : isOrigin
                    ? 'var(--dag-node-remote-fill)'
                    : 'var(--ll-slip)'
              }
              stroke={isOrigin && !highlightHead ? 'var(--ll-ink-you)' : 'var(--ll-ink)'}
              strokeWidth={compact ? 2.5 : 2.2}
            />
            <text
              y={4.5}
              textAnchor="middle"
              fill={highlightHead ? 'var(--dag-node-head-text)' : 'var(--ll-ink)'}
              fontSize={compact ? 13 : 12}
              fontWeight={700}
              className="font-mono-tabular pointer-events-none"
            >
              {node.id}
            </text>
          </g>
        );
      })}

      {/* LAYER 3: Collision-Free Ref Badges */}
      {scene.nodes.map((node) => {
        const side = node.refSide;
        return (
          <g key={`r-${node.id}`} transform={`translate(${node.sx}, ${node.sy})`}>
            {node.refs.map((ref, idx) => {
              const bw = ref.width;
              if (side === 'top') {
                const bx = -bw / 2;
                const by = -(r + 34) - idx * refStep;
                return (
                  <g key={ref.key}>
                    {idx === 0 && (
                      <line
                        x1={0}
                        y1={-(r + 2)}
                        x2={0}
                        y2={by + 24}
                        stroke={ref.border}
                        strokeWidth={1.6}
                        strokeDasharray="3 2"
                      />
                    )}
                    <rect
                      x={bx}
                      y={by}
                      width={bw}
                      height={24}
                      rx={3}
                      fill={ref.bg}
                      stroke={ref.border}
                      strokeWidth={1.6}
                    />
                    <text
                      x={0}
                      y={by + 16}
                      textAnchor="middle"
                      fill={ref.text}
                      fontSize={12}
                      fontWeight={700}
                      className="font-mono-tabular pointer-events-none"
                    >
                      {ref.label}
                    </text>
                  </g>
                );
              }

              const placeRight = side === 'right';
              const bx = placeRight ? refGap : -(refGap + bw);
              const by = -12 + idx * refStep;
              return (
                <g key={ref.key}>
                  <line
                    x1={placeRight ? r + 1 : -(r + 1)}
                    y1={0}
                    x2={placeRight ? bx : bx + bw}
                    y2={by + 12}
                    stroke={ref.border}
                    strokeWidth={1.6}
                    strokeDasharray="3 2"
                  />
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={24}
                    rx={3}
                    fill={ref.bg}
                    stroke={ref.border}
                    strokeWidth={1.6}
                  />
                  <text
                    x={bx + bw / 2}
                    y={by + 16}
                    textAnchor="middle"
                    fill={ref.text}
                    fontSize={12}
                    fontWeight={700}
                    className="font-mono-tabular pointer-events-none"
                  >
                    {ref.label}
                  </text>
                </g>
              );
            })}

            {/* Tags */}
            {node.tags.map((tag, idx) => {
              const tw = node.tagWidths[idx];
              if (node.tagSide === 'bottom') {
                const tx = -tw / 2;
                const ty = r + 10 + idx * 25;
                return (
                  <g key={tag.name}>
                    {idx === 0 && (
                      <line
                        x1={0}
                        y1={r + 1}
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
                      height={22}
                      rx={3}
                      fill="var(--dag-tag-bg)"
                      stroke="var(--dag-tag-border)"
                      strokeWidth={1.6}
                    />
                    <text
                      x={0}
                      y={ty + 15}
                      textAnchor="middle"
                      fill="var(--dag-tag-text)"
                      fontSize={12}
                      fontWeight={700}
                      className="font-mono-tabular pointer-events-none"
                    >
                      #{tag.name}
                    </text>
                  </g>
                );
              }

              const tagSideRight = node.tagSide === 'right';
              const tx = tagSideRight ? refGap : -(refGap + tw);
              const ty = -11 + idx * 25;
              return (
                <g key={tag.name}>
                  <line
                    x1={tagSideRight ? r + 1 : -(r + 1)}
                    y1={0}
                    x2={tagSideRight ? tx : tx + tw}
                    y2={ty + 11}
                    stroke="var(--ll-hi-deep)"
                    strokeWidth={1.6}
                  />
                  <rect
                    x={tx}
                    y={ty}
                    width={tw}
                    height={22}
                    rx={3}
                    fill="var(--dag-tag-bg)"
                    stroke="var(--dag-tag-border)"
                    strokeWidth={1.6}
                  />
                  <text
                    x={tx + tw / 2}
                    y={ty + 15}
                    textAnchor="middle"
                    fill="var(--dag-tag-text)"
                    fontSize={12}
                    fontWeight={700}
                    className="font-mono-tabular pointer-events-none"
                  >
                    #{tag.name}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
}

/**
 * Clean, collision-free Looseleaf ink-style read-only SVG renderer for Goal Trees.
 */
export function MiniDagSvg({
  repo,
  showHead = true,
  hideOrphans = true,
  isOrigin = false,
  compact = false,
  className = 'w-full h-full',
}: MiniDagSvgProps) {
  const scene = useMemo(
    () => buildMiniScene(repo, { showHead, hideOrphans, isOrigin, compact }),
    [repo, showHead, hideOrphans, isOrigin, compact]
  );

  const viewBox = `${scene.bounds.minX} ${scene.bounds.minY} ${scene.bounds.width} ${scene.bounds.height}`;

  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet" className={className}>
      <MiniDagSceneLayers
        scene={scene}
        showHead={showHead}
        isOrigin={isOrigin}
        compact={compact}
      />
    </svg>
  );
}

interface InteractiveMiniDagProps {
  repo: RepoState;
  showHead?: boolean;
  hideOrphans?: boolean;
  isOrigin?: boolean;
  /** Extra top clearance (px) when a top-left label badge is overlaid */
  topInset?: number;
  className?: string;
}

/**
 * Interactive pan-and-zoom viewport for inspecting complex Goal Trees in the expanded modal.
 */
export function InteractiveMiniDag({
  repo,
  showHead = true,
  hideOrphans = true,
  isOrigin = false,
  topInset = 12,
  className = 'w-full h-full',
}: InteractiveMiniDagProps) {
  const { t } = useI18n();
  const scene = useMemo(
    () => buildMiniScene(repo, { showHead, hideOrphans, isOrigin, compact: false }),
    [repo, showHead, hideOrphans, isOrigin]
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [animateCamera, setAnimateCamera] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  const cameraRef = useRef({ x: 0, y: 0, zoom: 1 });
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const fittedRepoRef = useRef<RepoState | null>(null);
  const fitIcon = useTransientIcon(Focus, Check, 480);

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
      if (size.width === 0 || size.height === 0) return;
      const padLeft = 16;
      const padRight = 16;
      const padTop = topInset;
      const padBottom = 52;
      const availW = Math.max(40, size.width - padLeft - padRight);
      const availH = Math.max(40, size.height - padTop - padBottom);
      const scaleX = availW / scene.bounds.width;
      const scaleY = availH / scene.bounds.height;
      const nextZoom = Math.min(1.35, Math.max(MIN_ZOOM, Math.min(scaleX, scaleY)));
      const sceneCenterX = scene.bounds.minX + scene.bounds.width / 2;
      const sceneCenterY = scene.bounds.minY + scene.bounds.height / 2;
      const viewCenterX = padLeft + availW / 2;
      const viewCenterY = padTop + availH / 2;
      const nextX = viewCenterX - sceneCenterX * nextZoom;
      const nextY = viewCenterY - sceneCenterY * nextZoom;

      cameraRef.current = { x: nextX, y: nextY, zoom: nextZoom };
      setAnimateCamera(smooth);
      setZoom(nextZoom);
      setPan({ x: nextX, y: nextY });
    },
    [scene.bounds, size.width, size.height, topInset]
  );

  // Auto-fit once per repo when the container becomes measured
  useEffect(() => {
    if (size.width === 0 || size.height === 0) return;
    if (fittedRepoRef.current !== repo) {
      fittedRepoRef.current = repo;
      fitToView(false);
    }
  }, [repo, size.width, size.height, fitToView]);

  const zoomAroundCenter = useCallback(
    (factor: number) => {
      if (size.width === 0 || size.height === 0) return;
      const { x: currX, y: currY, zoom: currZoom } = cameraRef.current;
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, currZoom * factor));
      const ratio = nextZoom / currZoom;
      const cx = size.width / 2;
      const cy = size.height / 2;
      const nextX = cx - (cx - currX) * ratio;
      const nextY = cy - (cy - currY) * ratio;

      cameraRef.current = { x: nextX, y: nextY, zoom: nextZoom };
      setAnimateCamera(true);
      setZoom(nextZoom);
      setPan({ x: nextX, y: nextY });
    },
    [size.width, size.height]
  );

  // Use a non-passive native wheel listener so scrolling zooms cleanly without scrolling the dialog
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const deltaY =
        e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 120 : e.deltaY;
      const sensitivity = e.ctrlKey ? 0.01 : 0.002;
      const factor = Math.min(1.25, Math.max(0.8, Math.exp(-deltaY * sensitivity)));

      const { x: currX, y: currY, zoom: currZoom } = cameraRef.current;
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, currZoom * factor));
      const ratio = nextZoom / currZoom;
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const nextX = cursorX - (cursorX - currX) * ratio;
      const nextY = cursorY - (cursorY - currY) * ratio;

      cameraRef.current = { x: nextX, y: nextY, zoom: nextZoom };
      setAnimateCamera(false);
      setZoom(nextZoom);
      setPan({ x: nextX, y: nextY });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-interactive="true"]')) return;
    setAnimateCamera(false);
    setIsPanning(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: cameraRef.current.x,
      panY: cameraRef.current.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    const nextX = dragOriginRef.current.panX + (e.clientX - dragOriginRef.current.x);
    const nextY = dragOriginRef.current.panY + (e.clientY - dragOriginRef.current.y);
    cameraRef.current = { ...cameraRef.current, x: nextX, y: nextY };
    setPan({ x: nextX, y: nextY });
  };

  const handlePointerEnd = () => {
    setIsPanning(false);
    dragOriginRef.current = null;
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-interactive="true"]')) return;
    fitToView(true);
    fitIcon.trigger();
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onDoubleClick={handleDoubleClick}
      className={`relative overflow-hidden select-none touch-none ${
        isPanning ? 'cursor-grabbing' : 'cursor-grab'
      } ${className}`}
    >
      <svg className="w-full h-full block">
        <motion.g
          initial={false}
          animate={{ x: pan.x, y: pan.y, scale: zoom }}
          transition={animateCamera && !isPanning ? CAMERA_SPRING : { duration: 0 }}
          style={{ originX: 0, originY: 0, transformBox: 'view-box' }}
        >
          <MiniDagSceneLayers
            scene={scene}
            showHead={showHead}
            isOrigin={isOrigin}
            compact={false}
          />
        </motion.g>
      </svg>

      {/* Floating Viewport Control Dock */}
      <Paper
        data-interactive="true"
        stock="slip"
        tilt={false}
        shadow="slip"
        seed={isOrigin ? 'goal-dock-origin' : 'goal-dock-local'}
        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 px-2 py-1 border border-pencil-mark/70 whitespace-nowrap"
      >
        <button
          type="button"
          onClick={() => zoomAroundCenter(0.8)}
          className="p-1 rounded hover:bg-ink/10 active:scale-90 transition-transform text-ink cursor-pointer"
          aria-label={t('canvas.zoomOut')}
          title={t('canvas.zoomOutShort')}
        >
          <AppIcon icon={Minus} size={13} className="size-3.5" />
        </button>
        <span className="w-10 text-center font-mono-tabular text-[11px] font-semibold text-ink-soft">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomAroundCenter(1.25)}
          className="p-1 rounded hover:bg-ink/10 active:scale-90 transition-transform text-ink cursor-pointer"
          aria-label={t('canvas.zoomIn')}
          title={t('canvas.zoomInShort')}
        >
          <AppIcon icon={Plus} size={13} className="size-3.5" />
        </button>
        <div className="w-px h-3.5 bg-pencil-mark/50 mx-0.5" />
        <button
          type="button"
          onClick={() => {
            fitToView(true);
            fitIcon.trigger();
          }}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-sans font-semibold text-ink hover:bg-ink/10 active:scale-95 transition-transform cursor-pointer"
          title={t('canvas.fitTitle')}
        >
          <AppIcon
            icon={fitIcon.icon}
            spring="bouncy"
            size={13}
            className={`size-3.5 ${fitIcon.active ? 'text-green' : ''}`}
          />
          <span>{t('canvas.fit')}</span>
        </button>
      </Paper>
    </div>
  );
}
