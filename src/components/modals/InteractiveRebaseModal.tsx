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

  const [items, setItems] = useState<EditableItem[]>([]);

  useEffect(() => {
    if (pendingRebase) {
      setItems(
        pendingRebase.entries.map((e) => ({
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
    const selected = items.filter((i) => i.picked).map((i) => i.commitId);
    confirmInteractiveRebase(selected);
  };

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
        className="sm:max-w-md font-sans"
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
          {items.map((item, idx) => (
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
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`px-1.5 py-0.5 rounded-[3px] font-mono-tabular text-xs font-bold transition-colors ${
                    item.picked
                      ? 'bg-green text-[#fffdf6]'
                      : 'bg-pencil-mark text-[#fffdf6]'
                  }`}
                >
                  {item.picked ? t('rebase.pickTag') : t('rebase.dropTag')}
                </span>
                <span className="font-mono-tabular text-xs font-bold text-ink">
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
                  className="p-1 rounded hover:bg-ink/10 active:scale-90 transition-transform disabled:opacity-30 text-ink cursor-pointer"
                  title={t('rebase.moveUp')}
                >
                  <AppIcon icon={ArrowUp} size={14} className="size-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => move(idx, 1)}
                  className="p-1 rounded hover:bg-ink/10 active:scale-90 transition-transform disabled:opacity-30 text-ink cursor-pointer"
                  title={t('rebase.moveDown')}
                >
                  <AppIcon icon={ArrowDown} size={14} className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => togglePick(idx)}
                  className="p-1 rounded hover:bg-ink/10 active:scale-90 transition-transform cursor-pointer"
                  title={item.picked ? t('rebase.drop') : t('rebase.pick')}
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
          ))}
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
