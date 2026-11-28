import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Check, Trash } from 'lucide';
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
import { AppIcon } from '@/components/ui/morph-icon';
import { useI18n } from '@/i18n';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

interface EditableItem {
  commitId: string;
  message?: string;
  picked: boolean;
}

export function InteractiveRebaseModal() {
  const { t } = useI18n();
  const pendingRebase = useWorkspaceStore((s) => s.pendingRebase);
  const confirmInteractiveRebase = useWorkspaceStore((s) => s.confirmInteractiveRebase);
  const cancelInteractiveRebase = useWorkspaceStore((s) => s.cancelInteractiveRebase);

  // Stored in visual DAG order: index 0 = TOP (newest / HEAD), last index = BOTTOM (oldest / right above `onto` base)
  const [items, setItems] = useState<EditableItem[]>([]);

  useEffect(() => {
    if (pendingRebase) {
      setItems(
        [...pendingRebase.entries].reverse().map((e) => ({
          commitId: e.commitId,
          message: e.message,
          picked: true,
        }))
      );
    }
  }, [pendingRebase]);

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    setItems(copy);
  };

  const togglePick = (idx: number) => {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, picked: !item.picked } : item))
    );
  };

  const handleConfirm = () => {
    // Convert visual top-to-bottom order back to chronological bottom-to-top replay order for Git engine
    const selected = [...items]
      .reverse()
      .filter((i) => i.picked)
      .map((i) => i.commitId);
    confirmInteractiveRebase(selected);
  };

  // Compute 1-based replay step order (bottom-most picked item is #1, top-most is #N)
  const replayStepMap = new Map<string, number>();
  let stepNum = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i].picked) {
      stepNum += 1;
      replayStepMap.set(items[i].commitId, stepNum);
    }
  }

  return (
    <Dialog
      open={Boolean(pendingRebase)}
      onOpenChange={(open) => {
        if (!open) cancelInteractiveRebase();
      }}
    >
      <DialogContent
        stock="pad"
        rules="pad"
        tape="top"
        seed="interactive-rebase-pad"
        tabIndex={-1}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
            e.preventDefault();
            handleConfirm();
          }
        }}
        className="sm:max-w-md font-sans focus:outline-none"
      >
        <DialogHeader>
          <Badge variant="default" size="sm" seed="rebase-tag" className="font-mono-tabular">
            {t('rebase.badge')}
          </Badge>
          <DialogTitle className="font-hand text-xl text-ink mt-1">
            {t('rebase.title')}
          </DialogTitle>
          <DialogDescription className="text-xs font-sans text-ink-soft">
            {t('rebase.ontoDesc', {
              label: pendingRebase?.ontoLabel ?? '',
              commitId: pendingRebase?.ontoCommitId ?? '',
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-1 px-1 space-y-2 max-h-72 overflow-y-auto py-1.5">
          {/* Top HEAD indicator matching the DAG canvas orientation */}
          <div className="flex items-center justify-between px-1 text-[11px] font-mono-tabular text-pencil-text select-none">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-marker inline-block" />
              {t('rebase.topNewest')}
            </span>
            <span>{t('rebase.replayDirection')}</span>
          </div>

          {items.map((item, idx) => {
            const step = replayStepMap.get(item.commitId);
            return (
              <motion.div
                key={item.commitId}
                layout
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                className={`flex items-center justify-between gap-3 px-3 py-2 rounded-[3px] border transition-colors ${
                  item.picked
                    ? 'border-ink/70 bg-slip'
                    : 'border-dashed border-pencil-mark bg-paper-shade/60 opacity-60 line-through'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 text-center font-mono-tabular text-[11px] font-semibold text-pencil-text shrink-0">
                    {step ? `#${step}` : '—'}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-[3px] font-mono-tabular text-xs font-bold transition-colors shrink-0 ${
                      item.picked
                        ? 'bg-green text-[#fffdf6]'
                        : 'bg-pencil-mark text-[#fffdf6]'
                    }`}
                  >
                    {item.picked ? t('rebase.pickTag') : t('rebase.dropTag')}
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-ink shrink-0">
                    {item.commitId}
                  </span>
                  {item.message && (
                    <span className="text-xs text-ink-soft truncate">{item.message}</span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => move(idx, -1)}
                    className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 active:scale-90 transition-transform disabled:opacity-30 text-ink cursor-pointer"
                    title={t('rebase.moveUp')}
                    aria-label={t('rebase.moveUp')}
                  >
                    <AppIcon icon={ArrowUp} size={14} className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => move(idx, 1)}
                    className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 active:scale-90 transition-transform disabled:opacity-30 text-ink cursor-pointer"
                    title={t('rebase.moveDown')}
                    aria-label={t('rebase.moveDown')}
                  >
                    <AppIcon icon={ArrowDown} size={14} className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePick(idx)}
                    className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 active:scale-90 transition-transform cursor-pointer"
                    title={item.picked ? t('rebase.drop') : t('rebase.pick')}
                    aria-label={item.picked ? t('rebase.drop') : t('rebase.pick')}
                  >
                    <AppIcon
                      icon={item.picked ? Trash : Check}
                      spring="bouncy"
                      size={14}
                      className={`size-3.5 ${item.picked ? 'text-red' : 'text-green'}`}
                    />
                  </button>
                </div>
              </motion.div>
            );
          })}

          {/* Fixed Bottom Base (onto) Anchor Card */}
          {pendingRebase && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[3px] border border-dashed border-ink-you/55 bg-paper-shade/70 font-mono-tabular text-xs text-ink-soft select-none">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-1.5 py-0.5 rounded-[2px] bg-ink-you/15 text-ink-you text-[10px] font-bold shrink-0">
                  {t('rebase.baseBadge')}
                </span>
                <span className="font-bold text-ink">{pendingRebase.ontoCommitId}</span>
                <span className="truncate text-[11px] text-pencil-text">
                  ({pendingRebase.ontoLabel})
                </span>
              </div>
              <span className="text-[10px] text-pencil-text shrink-0">
                {t('rebase.baseFixed')}
              </span>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2 border-t border-pad-rule">
          <Button
            type="button"
            variant="outline"
            size="sm"
            seed="rebase-cancel"
            onClick={cancelInteractiveRebase}
            className="text-xs cursor-pointer"
          >
            {t('rebase.cancel')}
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            seed="rebase-ok"
            onClick={handleConfirm}
            className="text-xs font-bold cursor-pointer"
          >
            {t('rebase.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
