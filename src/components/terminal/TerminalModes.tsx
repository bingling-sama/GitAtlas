import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { hasConflictMarkers } from '@/engine/diffEngine';
import { useI18n } from '@/i18n';
import type { EditorSession } from '@/store/useWorkspaceStore';

interface InlineNanoEditorProps {
  session: EditorSession;
  onSave: (filePath: string, content: string) => void;
  onClose: () => void;
}

export function InlineNanoEditor({ session, onSave, onClose }: InlineNanoEditorProps) {
  const { locale } = useI18n();
  const [content, setContent] = useState(session.initialContent);
  const [savedContent, setSavedContent] = useState(session.initialContent);
  const [savedToast, setSavedToast] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dirty = content !== savedContent;

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const handleSave = () => {
    if (session.readOnly) return;
    onSave(session.filePath, content);
    setSavedContent(content);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1200);
  };

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const top = e.currentTarget.scrollTop;
    if (gutterRef.current) gutterRef.current.scrollTop = top;
    if (backdropRef.current) backdropRef.current.scrollTop = top;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleSave();
      return;
    }
    if ((e.ctrlKey && e.key.toLowerCase() === 'x') || e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${content.slice(0, start)}  ${content.slice(end)}`;
      setContent(next);
      requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  const lines = content === '' ? [''] : content.split('\n');
  const lineCount = lines.length;
  const hasConflicts = hasConflictMarkers(content);

  // Classify each line for subtle conflict-zone highlighting in the synced backdrop
  const lineZones: Array<'normal' | 'ours-marker' | 'ours-body' | 'sep' | 'theirs-body' | 'theirs-marker'> = [];
  let zone: 'normal' | 'ours' | 'theirs' = 'normal';
  for (const line of lines) {
    if (line.startsWith('<<<<<<<')) {
      lineZones.push('ours-marker');
      zone = 'ours';
    } else if (line.startsWith('=======') && zone === 'ours') {
      lineZones.push('sep');
      zone = 'theirs';
    } else if (line.startsWith('>>>>>>>') && zone !== 'normal') {
      lineZones.push('theirs-marker');
      zone = 'normal';
    } else if (zone === 'ours') {
      lineZones.push('ours-body');
    } else if (zone === 'theirs') {
      lineZones.push('theirs-body');
    } else {
      lineZones.push('normal');
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.14 }}
      className="absolute inset-0 z-20 flex flex-col font-mono-tabular text-xs"
      style={{ backgroundColor: '#1a1613', color: '#f4efe6' }}
    >
      {/* Top Nano Header */}
      <div
        className="h-9 px-3 flex items-center justify-between border-b shrink-0 select-none"
        style={{ backgroundColor: '#28221d', borderColor: '#413830' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 rounded-[2px] bg-[#df6b3c] text-[#1a1613] font-bold text-[11px]">
            NANO
          </span>
          <span className="truncate font-semibold text-[#f8f5ee]">{session.filePath}</span>
          {session.readOnly ? (
            <span className="text-[11px] text-[#f8dc4c]">
              {locale === 'zh' ? '[只读]' : '[read-only]'}
            </span>
          ) : dirty ? (
            <span className="text-[11px] text-[#f2885c]">
              {locale === 'zh' ? '● 未保存' : '● modified'}
            </span>
          ) : (
            <span className="text-[11px] text-[#86c993]/85">
              {locale === 'zh' ? '✓ 已同步' : '✓ saved'}
            </span>
          )}
        </div>
        <span className="text-[11px] text-[#a89f92] shrink-0">
          {lineCount} {locale === 'zh' ? '行' : 'lines'}
        </span>
      </div>

      {hasConflicts && (
        <div
          className="px-3 py-1.5 border-b text-[11px] text-[#f8dc4c] shrink-0 select-none flex items-center gap-1.5"
          style={{ backgroundColor: '#36231c', borderColor: '#663829' }}
        >
          <span>⚠️</span>
          <span>
            {locale === 'zh'
              ? '检测到合并冲突标记：保留需要的代码并删除 <<<<<<< / ======= / >>>>>>>，再按 ^S 保存。'
              : 'Merge conflict markers detected: keep desired code, remove <<<<<<< / ======= / >>>>>>>, then press ^S.'}
          </span>
        </div>
      )}

      {/* Editor Body with Synced Line-Number Gutter & Conflict Backdrop */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Line Number Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-10 shrink-0 overflow-hidden py-3 pr-2.5 pl-1.5 text-right text-[12px] leading-[1.68] select-none border-r"
          style={{
            backgroundColor: '#161310',
            borderColor: '#322b25',
            color: '#6e655c',
          }}
        >
          {lines.map((_, idx) => {
            const z = lineZones[idx];
            const isMarker = z === 'ours-marker' || z === 'sep' || z === 'theirs-marker';
            return (
              <div
                key={idx}
                className="h-[1.68em]"
                style={{
                  color:
                    z === 'ours-marker'
                      ? '#86c993'
                      : z === 'sep'
                        ? '#f8dc4c'
                        : z === 'theirs-marker'
                          ? '#f2885c'
                          : undefined,
                  fontWeight: isMarker ? 700 : 400,
                }}
              >
                {idx + 1}
              </div>
            );
          })}
        </div>

        {/* Textarea + Synced Highlight Backdrop */}
        <div className="relative flex-1 min-w-0 overflow-hidden">
          {hasConflicts && (
            <div
              ref={backdropRef}
              aria-hidden="true"
              className="absolute inset-0 overflow-hidden pointer-events-none px-3.5 py-3 text-[13px] leading-[1.68] whitespace-pre-wrap break-words"
            >
              {lines.map((line, idx) => {
                const z = lineZones[idx];
                const bgClass =
                  z === 'ours-marker'
                    ? 'bg-[#86c993]/22 border-l-2 border-[#86c993] -ml-2 pl-2'
                    : z === 'ours-body'
                      ? 'bg-[#86c993]/8 -ml-2 pl-2'
                      : z === 'sep'
                        ? 'bg-[#f8dc4c]/18 border-l-2 border-[#f8dc4c] -ml-2 pl-2'
                        : z === 'theirs-body'
                          ? 'bg-[#f2885c]/8 -ml-2 pl-2'
                          : z === 'theirs-marker'
                            ? 'bg-[#f2885c]/22 border-l-2 border-[#f2885c] -ml-2 pl-2'
                            : '';
                return (
                  <div key={idx} className={`text-transparent select-none ${bgClass}`}>
                    {line || ' '}
                  </div>
                );
              })}
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={content}
            readOnly={session.readOnly}
            onChange={(e) => setContent(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            className="tty-scroll relative z-10 w-full h-full resize-none bg-transparent px-3.5 py-3 text-[16px] md:text-[13px] leading-[1.68] text-[#f4efe6] focus:outline-none whitespace-pre-wrap break-words"
          />
        </div>
      </div>

      {/* Bottom Shortcut Strip */}
      <div
        className="px-3 py-2 border-t flex items-center justify-between gap-2 shrink-0 select-none"
        style={{ backgroundColor: '#241e1a', borderColor: '#413830' }}
      >
        <div className="flex items-center gap-3 text-[11px]">
          {!session.readOnly && (
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center gap-1 hover:text-[#86c993] transition cursor-pointer"
            >
              <span className="px-1 rounded bg-[#383029] text-[#f8dc4c] font-bold">^S</span>
              <span>{locale === 'zh' ? '保存' : 'Save'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 hover:text-[#f28b82] transition cursor-pointer"
          >
            <span className="px-1 rounded bg-[#383029] text-[#f8dc4c] font-bold">^X</span>
            <span>{locale === 'zh' ? '退出 (Esc)' : 'Exit (Esc)'}</span>
          </button>
        </div>

        {savedToast && (
          <span className="text-[11px] font-semibold text-[#86c993]">
            {locale === 'zh' ? '✓ 已保存到虚拟工作区' : '✓ Saved to workspace'}
          </span>
        )}
      </div>
    </motion.div>
  );
}

export function MatrixRainOverlay({ onExit }: { onExit: () => void }) {
  const { locale } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'q' || (e.ctrlKey && e.key.toLowerCase() === 'c')) {
        e.preventDefault();
        onExit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const glyphs = 'GITATLAS01C0C1HEADMAINREBASEMERGEアイウエオカキクケコサシスセソ';
    const fontSize = 14;
    let rafId = 0;
    let drops: number[] = [];

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
      const cols = Math.max(1, Math.floor(canvas.width / fontSize));
      drops = Array.from({ length: cols }, () => Math.floor(Math.random() * -25));
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    let last = 0;
    const draw = (ts: number) => {
      rafId = requestAnimationFrame(draw);
      if (ts - last < 45) return;
      last = ts;

      ctx.fillStyle = 'rgba(20, 18, 15, 0.16)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.font = `600 ${fontSize}px "Maple Mono NF CN", "Maple Mono CN", monospace`;
      for (let i = 0; i < drops.length; i++) {
        const ch = glyphs[Math.floor(Math.random() * glyphs.length)];
        const x = i * fontSize;
        const y = drops[i] * fontSize;
        ctx.fillStyle = Math.random() > 0.92 ? '#f8dc4c' : '#86c993';
        ctx.fillText(ch, x, y);
        if (y > canvas.height && Math.random() > 0.965) {
          drops[i] = 0;
        }
        drops[i] += 1;
      }
    };

    ctx.fillStyle = '#14120f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onExit}
      className="absolute inset-0 z-20 cursor-pointer overflow-hidden"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-[3px] border border-[#86c993]/50 bg-[#14120f]/90 font-mono-tabular text-[11px] text-[#86c993] whitespace-nowrap">
        {locale === 'zh'
          ? 'MATRIX 模式 · 按 q / Esc / Ctrl+C 或点击退出'
          : 'MATRIX · press q / Esc / Ctrl+C or click to exit'}
      </div>
    </motion.div>
  );
}

const SL_TRAIN_ART = [
  '      ====        ________                ___________ ',
  '  _D _|  |_______/        \\__I_I_____===__|_________| ',
  '   |(_)---  |   H\\________/ |   |        =|___ ___|   ',
  '   /     |  |   H  |  |     |   |         ||_| |_||   ',
  '  |      |  |   H  |__--------------------| [___] |   ',
  '  | ________|___H__/__|_____/[][]~\\_______|       |   ',
  '  |/ |   |-----------I_____I [][] []  D   |=======|__ ',
  '__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ',
  ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ',
  '  \\_/      \\O=====O=====O=====O_/      \\_/            ',
].join('\n');

export function SteamTrainOverlay({ onDone }: { onDone: () => void }) {
  const { locale } = useI18n();

  useEffect(() => {
    const timer = window.setTimeout(onDone, 3100);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'q' || (e.ctrlKey && e.key.toLowerCase() === 'c')) {
        e.preventDefault();
        onDone();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [onDone]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      onClick={onDone}
      className="absolute inset-0 z-20 flex flex-col items-center justify-center overflow-hidden cursor-pointer select-none"
      style={{ backgroundColor: 'rgba(26, 22, 19, 0.94)' }}
    >
      <motion.pre
        initial={{ x: '105%' }}
        animate={{ x: '-115%' }}
        transition={{ duration: 3, ease: 'linear' }}
        className="font-mono-tabular text-[11px] leading-[1.25] text-[#f8dc4c] whitespace-pre"
      >
        {SL_TRAIN_ART}
      </motion.pre>
      <div className="mt-4 font-mono-tabular text-[11px] text-[#a89f92]">
        {locale === 'zh'
          ? '🚂 sl — 把 ls 打反时的经典彩蛋（点击或按 Esc 跳过）'
          : '🚂 sl — classic typo easter egg for ls (click or Esc to skip)'}
      </div>
    </motion.div>
  );
}
