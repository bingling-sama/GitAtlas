import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, BookOpen, Flag, Play } from 'lucide';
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
import { Highlight } from '@/components/ui/highlight';
import { AppIcon } from '@/components/ui/morph-icon';
import { getLocalizedLevel, useI18n } from '@/i18n';
import { getChapterById, getLevelById } from '@/levels/registry';
import { useUIStore } from '@/store/useUIStore';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';

const HEIGHT_SPRING = { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.8 };

export function LevelIntroModal() {
  const { locale, t } = useI18n();
  const mode = useWorkspaceStore((s) => s.mode);
  const activeLevelId = useWorkspaceStore((s) => s.activeLevelId);
  const introModalOpen = useUIStore((s) => s.introModalOpen);
  const setIntroModalOpen = useUIStore((s) => s.setIntroModalOpen);

  const [slideIdx, setSlideIdx] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [contentHeight, setContentHeight] = useState<number | 'auto'>('auto');
  const measureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSlideIdx(0);
    setDirection(1);
    setContentHeight('auto');
  }, [activeLevelId, introModalOpen]);

  const rawLevel = activeLevelId ? getLevelById(activeLevelId) : undefined;
  const level = rawLevel ? getLocalizedLevel(rawLevel, locale) : undefined;
  const chapter = rawLevel ? getChapterById(rawLevel.chapterId) : undefined;
  const slides = level?.introSlides ?? [];

  const goToSlide = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(slides.length - 1, nextIdx));
    if (clamped === slideIdx) return;
    setDirection(clamped > slideIdx ? 1 : -1);
    setSlideIdx(clamped);
  };

  useEffect(() => {
    if (!introModalOpen || slides.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setDirection(1);
        setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setDirection(-1);
        setSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (slideIdx >= slides.length - 1) {
          setIntroModalOpen(false);
        } else {
          setDirection(1);
          setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [introModalOpen, slides.length, slideIdx, setIntroModalOpen]);

  const isOpen = mode === 'level' && introModalOpen && Boolean(level) && slides.length > 0;
  const slide = slides[Math.min(slideIdx, Math.max(0, slides.length - 1))];
  const isLast = slideIdx >= slides.length - 1;

  useEffect(() => {
    if (!isOpen) return;
    const el = measureRef.current;
    if (!el) return;

    const update = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) setContentHeight(Math.ceil(h));
    };

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isOpen, slideIdx, activeLevelId, locale]);

  if (!level || !slide) return null;

  return (
    <Dialog open={isOpen} onOpenChange={setIntroModalOpen}>
      <DialogContent
        instant
        stock="paper"
        tape="both"
        seed={`intro-${level.id}`}
        tabIndex={-1}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const target = e.currentTarget as HTMLElement;
          requestAnimationFrame(() => target.focus({ preventScroll: true }));
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
            return;
          }
          document.querySelector<HTMLInputElement>('[data-terminal-input="true"]')?.focus();
        }}
        className="sm:max-w-lg font-sans focus:outline-none"
      >
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <Badge variant="default" size="sm" seed="intro-ch" className="font-mono-tabular">
              {chapter?.badge ?? t('map.customBadge')}
            </Badge>
            <DialogTitle className="font-hand text-xl text-ink">{level.title}</DialogTitle>
          </div>
          <DialogDescription className="text-xs font-sans text-ink-soft">
            {level.subtitle}
          </DialogDescription>
        </DialogHeader>

        {/* Spring-animated height container so switching slides never snaps the modal harshly */}
        <motion.div
          initial={false}
          animate={contentHeight === 'auto' ? undefined : { height: contentHeight }}
          transition={HEIGHT_SPRING}
          className="overflow-hidden"
        >
          <div ref={measureRef} className="py-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${level.id}-${slideIdx}`}
                initial={{ opacity: 0, x: direction * 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -14 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="space-y-4"
              >
                <div className="flex items-center gap-2">
                  <AppIcon
                    icon={isLast ? Flag : BookOpen}
                    spring="bouncy"
                    size={16}
                    className="size-4 text-marker shrink-0"
                  />
                  <h3 className="font-hand text-lg font-bold text-ink">
                    <Highlight tone="yellow" cover="under" seed={`slide-h-${slideIdx}`}>
                      {slide.title}
                    </Highlight>
                  </h3>
                </div>

                <p className="text-sm leading-relaxed text-ink-soft whitespace-pre-line">
                  {slide.body}
                </p>

                {slide.commandExample && (
                  <div className="rounded-[4px] border-2 border-ink bg-[var(--term-bg)] px-3.5 py-2.5 font-mono-tabular text-xs text-[var(--term-fg)] flex items-center gap-2 shadow-xs">
                    <span className="text-marker font-bold">$</span>
                    <code>{slide.commandExample}</code>
                  </div>
                )}

                {slide.realGitNote && (
                  <div className="rounded-[3px] border border-ink-you/30 bg-sticky-blue/50 px-3.5 py-2.5 text-xs leading-relaxed text-ink">
                    <span className="font-mono-tabular font-bold text-ink-you mr-1.5">
                      {t('intro.realGit')}
                    </span>
                    {slide.realGitNote}
                  </div>
                )}

                {slide.note && (
                  <div className="rounded-[3px] border border-ink/25 bg-sticky-yellow/60 px-3.5 py-2.5 text-xs leading-relaxed text-ink">
                    <span className="font-mono-tabular font-bold text-orange-text mr-1.5">
                      {t('intro.objective')}
                    </span>
                    {slide.note}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-3 pt-2 border-t border-pencil-mark/40">
          <div className="flex items-center gap-0.5">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goToSlide(i)}
                className="min-w-6 min-h-6 flex items-center justify-center rounded-full cursor-pointer"
                aria-label={t('intro.pageAria', { page: i + 1 })}
              >
                <span
                  aria-hidden="true"
                  className="block h-2 rounded-full transition-all"
                  style={{
                    width: i === slideIdx ? 20 : 8,
                    backgroundColor:
                      i === slideIdx ? 'var(--ll-marker)' : 'var(--ll-pencil-mark)',
                  }}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {slideIdx > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                seed="intro-prev"
                onClick={() => goToSlide(slideIdx - 1)}
                className="text-xs cursor-pointer"
              >
                <AppIcon icon={ArrowLeft} size={14} className="size-3.5" />
                <span>{t('intro.prev')}</span>
              </Button>
            )}

            <Button
              type="button"
              variant="default"
              size="sm"
              seed="intro-action"
              onClick={() => {
                if (isLast) {
                  setIntroModalOpen(false);
                } else {
                  goToSlide(slideIdx + 1);
                }
              }}
              className="text-xs font-bold cursor-pointer"
            >
              <span>{isLast ? t('intro.start') : t('intro.next')}</span>
              <AppIcon
                icon={isLast ? Play : ArrowRight}
                spring="bouncy"
                size={14}
                className="size-3.5"
              />
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
