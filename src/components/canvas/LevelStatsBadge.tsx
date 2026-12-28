import { Swords, Users } from 'lucide';
import { useI18n } from '@/i18n';
import { AppIcon } from '@/components/ui/morph-icon';
import { useLevelStatsStore } from '@/store/useLevelStatsStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

/**
 * 当前关卡全局挑战统计浮层（一行小字）：
 * - 仅关卡模式、且统计数据属于当前关卡时显示；数据未到/失败/本地开发不渲染。
 * - 桌面端画布右下角、移动端左下角（与缩放 dock 对称）；软键盘弹起时隐藏。
 * - 纯展示，pointer-events-none，不挡画布交互。
 */
export function LevelStatsBadge({
  isMobile,
  isKeyboardOpen,
}: {
  isMobile: boolean;
  isKeyboardOpen: boolean;
}) {
  const { t } = useI18n();
  const mode = useWorkspaceStore((s) => s.mode);
  const activeLevelId = useWorkspaceStore((s) => s.activeLevelId);
  const statsLevelId = useLevelStatsStore((s) => s.levelId);
  const stats = useLevelStatsStore((s) => s.stats);

  if (mode !== 'level' || !stats || statsLevelId !== activeLevelId) return null;
  if (isMobile && isKeyboardOpen) return null;

  const pv = stats.page_pv.toLocaleString();
  const uv = stats.page_uv.toLocaleString();
  const label = t('canvas.levelStatsTitle', { pv, uv });

  return (
    <div
      role="status"
      aria-label={label}
      title={label}
      className={`pointer-events-none absolute z-10 flex items-center gap-1 whitespace-nowrap rounded-[3px] border border-pencil-mark/50 bg-desk/85 px-1.5 py-0.5 font-mono-tabular text-[11px] leading-none text-ink-soft backdrop-blur-[2px] ${
        isMobile ? 'bottom-2 left-2' : 'bottom-3 right-3'
      }`}
    >
      <AppIcon icon={Swords} size={12} className="size-3 text-marker shrink-0" aria-hidden="true" />
      <span>{pv}</span>
      <span className="text-pencil-text/70">·</span>
      <AppIcon icon={Users} size={12} className="size-3 text-pencil-text shrink-0" aria-hidden="true" />
      <span>{uv}</span>
    </div>
  );
}
