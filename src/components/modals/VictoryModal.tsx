import { useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, RotateCcw } from 'lucide';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Highlight } from '@/components/ui/highlight';
import { AppIcon } from '@/components/ui/morph-icon';
import { Paper } from '@/components/ui/paper';
import { Stamp } from '@/components/ui/stamp';
import { getLocalizedLevel, useI18n } from '@/i18n';
import { getLevelById, getNextLevel } from '@/levels/registry';
import { useUIStore } from '@/store/useUIStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

export function VictoryModal() {
  const { locale, t } = useI18n();
  const activeLevelId = useWorkspaceStore((s) => s.activeLevelId);
  const stepCount = useWorkspaceStore((s) => s.stepCount);
  const startLevel = useWorkspaceStore((s) => s.startLevel);
  const resetWorkspace = useWorkspaceStore((s) => s.resetWorkspace);

  const victoryModalOpen = useUIStore((s) => s.victoryModalOpen);
  const setVictoryModalOpen = useUIStore((s) => s.setVictoryModalOpen);
  const setLevelMapOpen = useUIStore((s) => s.setLevelMapOpen);

  const rawLevel = activeLevelId ? getLevelById(activeLevelId) : undefined;
  const rawNext = rawLevel ? getNextLevel(rawLevel.id) : undefined;

  useEffect(() => {
    if (!victoryModalOpen || !rawLevel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (rawNext) {
          startLevel(rawNext.id, { openIntro: true });
        } else {
          setVictoryModalOpen(false);
          setLevelMapOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [victoryModalOpen, rawLevel, rawNext, startLevel, setVictoryModalOpen, setLevelMapOpen]);

  if (!rawLevel) return null;
  const level = getLocalizedLevel(rawLevel, locale);

  const nextLevel = rawNext ? getLocalizedLevel(rawNext, locale) : undefined;
  const isOptimal = stepCount <= level.optimalSteps;

  return (
    <Dialog open={victoryModalOpen} onOpenChange={setVictoryModalOpen}>
      <DialogContent
        stock="paper"
        tape="both"
        seed={`victory-${level.id}`}
        tabIndex={-1}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        className="sm:max-w-md font-sans focus:outline-none"
      >
        <DialogHeader>
          <DialogTitle className="font-hand text-2xl text-ink">
            <Highlight tone={isOptimal ? 'yellow' : 'green'} seed="vic-hi">
              {isOptimal ? t('victory.perfectTitle') : t('victory.passedTitle')}
            </Highlight>
          </DialogTitle>
          <DialogDescription className="text-xs font-sans text-ink-soft">
            {t('victory.desc', { title: level.title })}
          </DialogDescription>
        </DialogHeader>

        <div className="py-2 flex items-center justify-between gap-4">
          <div className="grid grid-cols-2 gap-2.5 flex-1">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28, delay: 0.06 }}
            >
              <Paper stock="slip" tilt={-0.6} seed="vic-steps" className="p-3 border border-pencil-mark/60">
                <div className="font-mono-tabular text-xs text-pencil-text">{t('victory.yourSteps')}</div>
                <div className="font-mono-tabular text-2xl font-bold text-ink mt-0.5">
                  {stepCount}
                </div>
              </Paper>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28, delay: 0.12 }}
            >
              <Paper stock="card" tilt={0.8} seed="vic-par" className="p-3 border border-pencil-mark/60">
                <div className="font-mono-tabular text-xs text-pencil-text">{t('victory.bestPar')}</div>
                <div className="font-mono-tabular text-2xl font-bold text-marker mt-0.5">
                  {level.optimalSteps}
                </div>
              </Paper>
            </motion.div>
          </div>

          <motion.div
            key={`stamp-anim-${level.id}-${victoryModalOpen}`}
            initial={{ scale: 2.05, opacity: 0, rotate: -26 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 21, delay: 0.18 }}
            className="shrink-0 pr-1"
          >
            <Stamp
              text={isOptimal ? t('victory.stampPerfect') : t('victory.stampPassed')}
              sub={
                isOptimal
                  ? t('victory.stampSubOptimal', { par: level.optimalSteps })
                  : t('victory.stampSteps', { steps: stepCount })
              }
              shape="round"
              ink={isOptimal ? 'red' : 'green'}
              size={88}
              tilt={-12}
              seed={`stamp-${level.id}-${isOptimal}`}
            />
          </motion.div>
        </div>

        {!isOptimal && <p className="text-xs text-ink-soft">{t('victory.tryOptimal')}</p>}

        <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2 pt-2 border-t border-pencil-mark/40">
          <Button
            type="button"
            variant="outline"
            size="sm"
            seed="vic-replay"
            onClick={resetWorkspace}
            className="text-xs cursor-pointer"
          >
            <AppIcon icon={RotateCcw} size={14} className="size-3.5" />
            <span>{t('victory.replay')}</span>
          </Button>

          {nextLevel ? (
            <Button
              type="button"
              variant="default"
              size="sm"
              seed="vic-next"
              onClick={() => startLevel(nextLevel.id, { openIntro: true })}
              className="text-xs font-bold cursor-pointer"
            >
              <span>{t('victory.nextLevel', { title: nextLevel.title })}</span>
              <AppIcon icon={ArrowRight} size={14} className="size-3.5" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="default"
              size="sm"
              seed="vic-map"
              onClick={() => {
                setVictoryModalOpen(false);
                setLevelMapOpen(true);
              }}
              className="text-xs font-bold cursor-pointer"
            >
              {t('victory.viewAll')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
