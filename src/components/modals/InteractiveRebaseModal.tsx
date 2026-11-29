import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Trash } from 'lucide';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { InteractiveRebaseAction, InteractiveRebaseInstruction } from '@/engine/types';
import { useI18n } from '@/i18n';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

interface EditableItem {
  commitId: string;
  message?: string;
  editedMessage: string;
  action: InteractiveRebaseAction;
}

const ACTION_BADGE_STYLES: Record<InteractiveRebaseAction, string> = {
  pick: 'bg-green text-[#fffdf6]',
  reword: 'bg-ink-you text-[#fffdf6]',
  squash: 'bg-marker text-[#fffdf6]',
  fixup: 'bg-[#8f6fd6] text-[#fffdf6]',
  drop: 'bg-pencil-mark text-[#fffdf6]',
};

const ACTION_DOT_STYLES: Record<InteractiveRebaseAction, string> = {
  pick: 'bg-green',
  reword: 'bg-ink-you',
  squash: 'bg-marker',
  fixup: 'bg-[#8f6fd6]',
  drop: 'bg-pencil-mark',
};

const ACTION_ORDER: InteractiveRebaseAction[] = ['pick', 'reword', 'squash', 'fixup', 'drop'];

/** Ensure the oldest non-dropped commit (closest to bottom) is never squash/fixup */
function normalizeActions(list: EditableItem[]): EditableItem[] {
  let oldestActiveIdx = -1;
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].action !== 'drop') {
      oldestActiveIdx = i;
      break;
    }
  }
  if (
    oldestActiveIdx !== -1 &&
    (list[oldestActiveIdx].action === 'squash' || list[oldestActiveIdx].action === 'fixup')
  ) {
    return list.map((item, idx) =>
      idx === oldestActiveIdx ? { ...item, action: 'pick' } : item
    );
  }
  return list;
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
          editedMessage: e.message ?? '',
          action: 'pick',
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
    setItems(normalizeActions(copy));
  };

  const setAction = (idx: number, action: InteractiveRebaseAction) => {
    setItems((prev) =>
      normalizeActions(prev.map((item, i) => (i === idx ? { ...item, action } : item)))
    );
  };

  const setEditedMessage = (idx: number, value: string) => {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, editedMessage: value } : item))
    );
  };

  const handleConfirm = () => {
    // Convert visual top-to-bottom order back to chronological bottom-to-top replay order for Git engine
    const instructions: InteractiveRebaseInstruction[] = [...items].reverse().map((i) => ({
      commitId: i.commitId,
      action: i.action,
      message: i.action === 'reword' ? i.editedMessage.trim() || i.message : undefined,
    }));
    confirmInteractiveRebase(instructions);
  };

  // Determine the oldest active commit index (cannot be squash/fixup because nothing precedes it)
  let oldestActiveIdx = -1;
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i].action !== 'drop') {
      oldestActiveIdx = i;
      break;
    }
  }

  // Compute 1-based replay step order (bottom-most pick/reword item is #1, squash/fixup shows ↳)
  const replayStepMap = new Map<string, string>();
  let stepNum = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    const act = items[i].action;
    if (act === 'drop') continue;
    if (act === 'squash' || act === 'fixup') {
      replayStepMap.set(items[i].commitId, '↳');
    } else {
      stepNum += 1;
      replayStepMap.set(items[i].commitId, `#${stepNum}`);
    }
  }

  const actionLabels: Record<InteractiveRebaseAction, string> = {
    pick: t('rebase.pickTag'),
    reword: t('rebase.rewordTag'),
    squash: t('rebase.squashTag'),
    fixup: t('rebase.fixupTag'),
    drop: t('rebase.dropTag'),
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
        tabIndex={-1}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onKeyDown={(e) => {
          if (
            e.key === 'Enter' &&
            !(e.target instanceof HTMLButtonElement) &&
            !(e.target instanceof HTMLInputElement) &&
            !(e.target instanceof HTMLSelectElement)
          ) {
            e.preventDefault();
            handleConfirm();
          }
        }}
        className="sm:max-w-lg font-sans focus:outline-none"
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

        <div className="-mx-1 px-1 space-y-2 max-h-80 overflow-y-auto py-1.5">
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
            const isDropped = item.action === 'drop';
            const isSquashed = item.action === 'squash' || item.action === 'fixup';
            const canSquashHere = oldestActiveIdx !== -1 && idx < oldestActiveIdx;

            return (
              <motion.div
                key={item.commitId}
                layout
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                className={`flex flex-col gap-1.5 px-3 py-2 rounded-[3px] border transition-colors ${
                  isDropped
                    ? 'border-dashed border-pencil-mark bg-paper-shade/60 opacity-60'
                    : isSquashed
                      ? 'border-marker/70 bg-slip/90'
                      : 'border-ink/70 bg-slip'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 text-center font-mono-tabular text-[11px] font-semibold text-pencil-text shrink-0">
                      {step ?? '—'}
                    </span>

                    <Select
                      value={item.action}
                      onValueChange={(val) => setAction(idx, val as InteractiveRebaseAction)}
                    >
                      <SelectTrigger
                        variant="pill"
                        aria-label={t('rebase.actionSelect')}
                        className={`shrink-0 ${ACTION_BADGE_STYLES[item.action]}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent seed={`rebase-act-${item.commitId}`}>
                        {ACTION_ORDER.map((act) => {
                          const disabled =
                            (act === 'squash' || act === 'fixup') && !canSquashHere;
                          return (
                            <SelectItem
                              key={act}
                              value={act}
                              disabled={disabled}
                              className="font-mono-tabular"
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className={`size-2 rounded-full shrink-0 ${ACTION_DOT_STYLES[act]}`}
                                />
                                <span>{actionLabels[act]}</span>
                              </span>
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>

                    <span
                      className={`font-mono-tabular text-xs font-bold text-ink shrink-0 ${
                        isDropped ? 'line-through' : ''
                      }`}
                    >
                      {item.commitId}
                    </span>
                    {item.message && (
                      <span
                        className={`text-xs text-ink-soft truncate ${
                          isDropped ? 'line-through' : ''
                        }`}
                      >
                        {item.message}
                      </span>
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
                      onClick={() => setAction(idx, isDropped ? 'pick' : 'drop')}
                      className="min-w-6 min-h-6 inline-flex items-center justify-center rounded hover:bg-ink/10 active:scale-90 transition-transform cursor-pointer"
                      title={isDropped ? t('rebase.pick') : t('rebase.drop')}
                      aria-label={isDropped ? t('rebase.pick') : t('rebase.drop')}
                    >
                      <AppIcon
                        icon={Trash}
                        spring="bouncy"
                        size={14}
                        className={`size-3.5 ${isDropped ? 'text-pencil-text' : 'text-red'}`}
                      />
                    </button>
                  </div>
                </div>

                {item.action === 'reword' && (
                  <div className="pl-7 pr-1">
                    <input
                      type="text"
                      value={item.editedMessage}
                      onChange={(e) => setEditedMessage(idx, e.target.value)}
                      placeholder={t('rebase.rewordPlaceholder')}
                      className="w-full px-2 py-1 text-xs font-mono-tabular rounded-[3px] border border-ink-you/60 bg-paper text-ink placeholder:text-pencil-text focus:outline-none focus:border-ink-you"
                    />
                  </div>
                )}

                {isSquashed && (
                  <div className="pl-7 text-[11px] font-mono-tabular text-marker">
                    {t('rebase.squashHint')}
                  </div>
                )}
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
