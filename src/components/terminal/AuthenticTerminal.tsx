import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowUp, KeyboardOff } from 'lucide';
import { AppIcon } from '@/components/ui/morph-icon';
import { getAutocomplete } from '@/engine/parser';
import { getWorkingTreeSummary } from '@/engine/vfs';
import { useIsCoarsePointer } from '@/hooks/use-mobile-viewport';
import { useI18n } from '@/i18n';
import { getLevelById } from '@/levels/registry';
import { useUIStore } from '@/store/useUIStore';
import { getPromptDescriptor, useWorkspaceStore } from '@/store/useWorkspaceStore';
import { InlineNanoEditor, MatrixRainOverlay, SteamTrainOverlay } from './TerminalModes';
import { TerminalOutputBlock } from './TerminalOutputBlock';

interface ColoredToken {
  text: string;
  color: string;
  bold?: boolean;
}

/** Warm ink-notebook shell syntax highlighter supporting pipes, chains, redirects, env vars, and Git refs */
function highlightShellLine(text: string): ColoredToken[] {
  if (!text) return [];
  const parts = text.match(/(\s+|&&|>>|[|;>]|"(?:\\.|[^"\\])*"?|'[^']*'?|[^\s"'|;>&]+)/g) ?? [text];
  const tokens: ColoredToken[] = [];
  let cmdWordIdx = 0;
  let prevProgram = '';

  for (const part of parts) {
    if (/^\s+$/.test(part)) {
      tokens.push({ text: part, color: 'var(--term-fg)' });
      continue;
    }

    if (part === '&&' || part === ';' || part === '|' || part === '>' || part === '>>') {
      tokens.push({ text: part, color: '#f8dc4c', bold: true });
      if (part === '&&' || part === ';' || part === '|') {
        cmdWordIdx = 0;
        prevProgram = '';
      }
      continue;
    }

    if (cmdWordIdx === 0) {
      prevProgram = part;
      tokens.push({ text: part, color: 'var(--term-cmd)', bold: true });
    } else if (cmdWordIdx === 1 && prevProgram === 'git') {
      tokens.push({ text: part, color: '#f2885c', bold: true });
    } else if (part.startsWith('$')) {
      tokens.push({ text: part, color: '#80d6c6', bold: true });
    } else if (part.startsWith('-')) {
      tokens.push({ text: part, color: 'var(--term-flag)' });
    } else if (part.startsWith('"') || part.startsWith("'")) {
      tokens.push({ text: part, color: '#a3d9a5' });
    } else if (part.includes('^') || part.includes('~') || part === 'HEAD') {
      tokens.push({ text: part, color: '#f8dc4c' });
    } else {
      tokens.push({ text: part, color: 'var(--term-fg)' });
    }
    cmdWordIdx += 1;
  }

  return tokens;
}

/**
 * Highlights the entire input string once, then slices tokens cleanly around `caret`
 * so moving the cursor inside a word or quoted string never breaks syntax coloring.
 */
function splitHighlightedAtCaret(
  text: string,
  caret: number
): {
  before: ColoredToken[];
  caretChar: string;
  caretColor: string;
  after: ColoredToken[];
} {
  const tokens = highlightShellLine(text);
  const before: ColoredToken[] = [];
  const after: ColoredToken[] = [];
  let caretChar = ' ';
  let caretColor = 'var(--term-fg)';
  let pos = 0;

  for (const tok of tokens) {
    const start = pos;
    const end = pos + tok.text.length;
    if (end <= caret) {
      before.push(tok);
    } else if (start > caret) {
      after.push(tok);
    } else {
      const localIdx = caret - start;
      if (localIdx > 0) {
        before.push({ ...tok, text: tok.text.slice(0, localIdx) });
      }
      caretChar = tok.text[localIdx] ?? ' ';
      caretColor = tok.color;
      if (localIdx + 1 < tok.text.length) {
        after.push({ ...tok, text: tok.text.slice(localIdx + 1) });
      }
    }
    pos = end;
  }

  return { before, caretChar, caretColor, after };
}

function findLongestCommonPrefix(items: string[]): string {
  if (items.length === 0) return '';
  let prefix = items[0];
  for (let i = 1; i < items.length; i++) {
    while (!items[i].toLowerCase().startsWith(prefix.toLowerCase()) && prefix.length > 0) {
      prefix = prefix.slice(0, -1);
    }
  }
  return prefix;
}

interface AuthenticTerminalProps {
  isMobile?: boolean;
  isKeyboardOpen?: boolean;
}

export function AuthenticTerminal({
  isMobile = false,
  isKeyboardOpen = false,
}: AuthenticTerminalProps) {
  const { locale, t } = useI18n();
  const isCoarsePointer = useIsCoarsePointer();
  const suppressAutoFocus = isMobile || isCoarsePointer;
  const world = useWorkspaceStore((s) => s.world);
  const shell = useWorkspaceStore((s) => s.shell);
  const mode = useWorkspaceStore((s) => s.mode);
  const activeLevelId = useWorkspaceStore((s) => s.activeLevelId);
  const terminalEntries = useWorkspaceStore((s) => s.terminalEntries);
  const commandHistory = useWorkspaceStore((s) => s.commandHistory);
  const stepCount = useWorkspaceStore((s) => s.stepCount);
  const ledStatus = useWorkspaceStore((s) => s.ledStatus);
  const pendingRebase = useWorkspaceStore((s) => s.pendingRebase);
  const editorSession = useWorkspaceStore((s) => s.editorSession);
  const terminalOverlay = useWorkspaceStore((s) => s.terminalOverlay);
  const runCommand = useWorkspaceStore((s) => s.runCommand);
  const interruptLine = useWorkspaceStore((s) => s.interruptLine);
  const clearTerminal = useWorkspaceStore((s) => s.clearTerminal);
  const saveEditorFile = useWorkspaceStore((s) => s.saveEditorFile);
  const closeEditor = useWorkspaceStore((s) => s.closeEditor);
  const closeTerminalOverlay = useWorkspaceStore((s) => s.closeTerminalOverlay);

  const setSelectedCommitId = useUIStore((s) => s.setSelectedCommitId);
  const anyModalOpen = useUIStore(
    (s) =>
      s.introModalOpen ||
      s.levelMapOpen ||
      s.goalModalOpen ||
      s.victoryModalOpen ||
      s.levelBuilderOpen
  );
  const isBlockedByModal =
    anyModalOpen || Boolean(pendingRebase) || Boolean(editorSession) || terminalOverlay !== 'none';

  const activeLevel = useMemo(
    () => (mode === 'level' && activeLevelId ? getLevelById(activeLevelId) : undefined),
    [mode, activeLevelId]
  );

  const [input, setInput] = useState('');
  const [caret, setCaret] = useState(0);
  const [isFocused, setIsFocused] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [historyIdx, setHistoryIdx] = useState<number | null>(null);
  const [draftBeforeHistory, setDraftBeforeHistory] = useState('');
  const [tabCandidates, setTabCandidates] = useState<string[]>([]);

  // Ctrl+R reverse-i-search state
  const [searchActive, setSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOffset, setSearchOffset] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isComposingRef = useRef(false);
  const initialEntryIdsRef = useRef<Set<string> | null>(null);
  if (initialEntryIdsRef.current === null) {
    initialEntryIdsRef.current = new Set(terminalEntries.map((e) => e.id));
  }

  const focusInputSafely = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  };

  const markTyping = () => {
    setIsTyping(true);
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      setIsTyping(false);
      typingTimerRef.current = null;
    }, 520);
  };

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  const prompt = useMemo(() => getPromptDescriptor(world), [world]);
  const promptUpstream = useMemo(() => {
    if (world.local.head.type !== 'branch') return undefined;
    return world.local.branches[world.local.head.ref]?.upstream;
  }, [world]);
  const wtSummary = useMemo(() => getWorkingTreeSummary(shell), [shell]);
  const hasRemote = Boolean(world.origin);
  const autocomplete = useMemo(() => getAutocomplete(input, world, shell), [input, world, shell]);

  const searchMatches = useMemo(() => {
    if (!searchActive) return [];
    const q = searchQuery.toLowerCase();
    const uniqueRev: string[] = [];
    const seen = new Set<string>();
    for (let i = commandHistory.length - 1; i >= 0; i--) {
      const cmd = commandHistory[i];
      if (seen.has(cmd)) continue;
      if (!q || cmd.toLowerCase().includes(q)) {
        seen.add(cmd);
        uniqueRev.push(cmd);
      }
    }
    return uniqueRev;
  }, [searchActive, searchQuery, commandHistory]);

  const currentSearchMatch =
    searchMatches.length > 0 ? searchMatches[searchOffset % searchMatches.length] : '';

  // Always scroll to bottom when new command output arrives
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
      setIsNearBottom(true);
    }
  }, [terminalEntries]);

  // Only keep pinned to bottom on tab-complete / search updates if user is already near bottom
  useEffect(() => {
    if (!isNearBottom) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [tabCandidates, searchActive, searchQuery, isNearBottom]);

  // Keep prompt pinned above the soft keyboard whenever keyboard opens on mobile
  useEffect(() => {
    if (!isKeyboardOpen) return;
    const raf = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
        setIsNearBottom(true);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [isKeyboardOpen]);

  const handleScrollArea = () => {
    const el = scrollRef.current;
    if (!el) return;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsNearBottom(gap < 36);
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      setIsNearBottom(true);
    }
    if (!suppressAutoFocus) {
      focusInputSafely();
    }
  };

  useEffect(() => {
    if (!suppressAutoFocus) {
      focusInputSafely();
    }
  }, [suppressAutoFocus]);

  // Automatically restore focus to the terminal prompt whenever a modal, nano editor, or overlay closes (desktop only)
  const wasBlockedRef = useRef(isBlockedByModal);
  useEffect(() => {
    const wasBlocked = wasBlockedRef.current;
    wasBlockedRef.current = isBlockedByModal;
    if (wasBlocked && !isBlockedByModal && !suppressAutoFocus) {
      const raf = requestAnimationFrame(() => {
        focusInputSafely();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isBlockedByModal, suppressAutoFocus]);

  const syncCaret = () => {
    const el = inputRef.current;
    if (el) {
      setCaret(el.selectionStart ?? el.value.length);
    }
  };

  const focusTerminal = () => {
    if (editorSession || terminalOverlay !== 'none') return;
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    focusInputSafely();
  };

  const acceptAutocomplete = (valueToSet: string, shouldFocus = true) => {
    setInput(valueToSet);
    setCaret(valueToSet.length);
    setTabCandidates([]);
    requestAnimationFrame(() => {
      if (inputRef.current) {
        if (shouldFocus) focusInputSafely();
        inputRef.current.setSelectionRange(valueToSet.length, valueToSet.length);
      }
    });
  };

  const insertAtCaret = (snippet: string) => {
    const before = input.slice(0, caret);
    const after = input.slice(caret);
    const next = `${before}${snippet}${after}`;
    const nextCaret = before.length + snippet.length;
    setInput(next);
    setCaret(nextCaret);
    setHistoryIdx(null);
    setTabCandidates([]);
    requestAnimationFrame(() => {
      if (inputRef.current) {
        focusInputSafely();
        inputRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const triggerTabComplete = () => {
    if (caret === input.length && autocomplete.ghostSuffix && autocomplete.candidates.length === 0) {
      acceptAutocomplete(`${input}${autocomplete.ghostSuffix}`);
      return;
    }
    if (autocomplete.candidates.length === 0) {
      if (autocomplete.ghostSuffix) {
        acceptAutocomplete(`${input}${autocomplete.ghostSuffix}`);
      }
      return;
    }

    if (autocomplete.candidates.length === 1) {
      const match = autocomplete.candidates[0];
      const suffix = match.endsWith('/') ? '' : ' ';
      const completed = `${input.slice(0, autocomplete.replaceStart)}${match}${suffix}`;
      acceptAutocomplete(completed);
      return;
    }

    const lcp = findLongestCommonPrefix(autocomplete.candidates);
    const currentFragment = input.slice(autocomplete.replaceStart);
    if (lcp.length > currentFragment.length) {
      const completed = `${input.slice(0, autocomplete.replaceStart)}${lcp}`;
      acceptAutocomplete(completed);
      setTabCandidates(autocomplete.candidates);
    } else {
      setTabCandidates(autocomplete.candidates);
    }
  };

  const triggerHistoryPrev = () => {
    if (commandHistory.length === 0) return;
    if (historyIdx === null) {
      setDraftBeforeHistory(input);
      const idx = commandHistory.length - 1;
      setHistoryIdx(idx);
      acceptAutocomplete(commandHistory[idx]);
    } else if (historyIdx > 0) {
      const idx = historyIdx - 1;
      setHistoryIdx(idx);
      acceptAutocomplete(commandHistory[idx]);
    }
  };

  const triggerHistoryNext = () => {
    if (historyIdx === null) return;
    if (historyIdx < commandHistory.length - 1) {
      const idx = historyIdx + 1;
      setHistoryIdx(idx);
      acceptAutocomplete(commandHistory[idx]);
    } else {
      setHistoryIdx(null);
      acceptAutocomplete(draftBeforeHistory);
    }
  };

  const triggerInterrupt = () => {
    interruptLine(input);
    setInput('');
    setCaret(0);
    setHistoryIdx(null);
    setTabCandidates([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Never intercept keys while IME composition (e.g., Chinese Pinyin / Japanese) is active
    if (e.nativeEvent.isComposing || isComposingRef.current || e.keyCode === 229) {
      return;
    }
    // Handle Ctrl+R reverse-i-search mode
    if (searchActive) {
      if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (searchMatches.length > 1) {
          setSearchOffset((o) => (o + 1) % searchMatches.length);
        }
        return;
      }
      if (e.key === 'Escape' || (e.ctrlKey && e.key.toLowerCase() === 'c') || (e.ctrlKey && e.key.toLowerCase() === 'g')) {
        e.preventDefault();
        setSearchActive(false);
        setSearchQuery('');
        setSearchOffset(0);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = currentSearchMatch;
        setSearchActive(false);
        setSearchQuery('');
        setSearchOffset(0);
        if (chosen) {
          runCommand(chosen);
          setInput('');
          setCaret(0);
          setHistoryIdx(null);
          setTabCandidates([]);
        }
        return;
      }
      if (e.key === 'Tab' || e.key === 'ArrowRight') {
        e.preventDefault();
        const chosen = currentSearchMatch;
        setSearchActive(false);
        setSearchQuery('');
        setSearchOffset(0);
        if (chosen) acceptAutocomplete(chosen);
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        setSearchQuery((q) => q.slice(0, -1));
        setSearchOffset(0);
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setSearchQuery((q) => q + e.key);
        setSearchOffset(0);
        return;
      }
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      setSearchActive(true);
      setSearchQuery('');
      setSearchOffset(0);
      setTabCandidates([]);
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      triggerInterrupt();
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      clearTerminal();
      setTabCandidates([]);
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'u') {
      e.preventDefault();
      const remaining = input.slice(caret);
      setInput(remaining);
      setCaret(0);
      setTabCandidates([]);
      requestAnimationFrame(() => inputRef.current?.setSelectionRange(0, 0));
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const kept = input.slice(0, caret);
      setInput(kept);
      setTabCandidates([]);
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'w') {
      e.preventDefault();
      const left = input.slice(0, caret);
      const right = input.slice(caret);
      const trimmedLeft = left.replace(/\S+\s*$/, '');
      setInput(trimmedLeft + right);
      setCaret(trimmedLeft.length);
      setTabCandidates([]);
      requestAnimationFrame(() =>
        inputRef.current?.setSelectionRange(trimmedLeft.length, trimmedLeft.length)
      );
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      setCaret(0);
      requestAnimationFrame(() => inputRef.current?.setSelectionRange(0, 0));
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      setCaret(input.length);
      requestAnimationFrame(() => inputRef.current?.setSelectionRange(input.length, input.length));
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      runCommand(input);
      setInput('');
      setCaret(0);
      setHistoryIdx(null);
      setDraftBeforeHistory('');
      setTabCandidates([]);
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      triggerTabComplete();
      return;
    }

    if (e.key === 'ArrowRight' && caret === input.length && autocomplete.ghostSuffix) {
      e.preventDefault();
      const completed = `${input}${autocomplete.ghostSuffix}`;
      acceptAutocomplete(completed);
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      triggerHistoryPrev();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      triggerHistoryNext();
      return;
    }
  };

  const highlighted = useMemo(() => splitHighlightedAtCaret(input, caret), [input, caret]);
  const showGhost = !searchActive && caret === input.length && autocomplete.ghostSuffix.length > 0;

  const ledColor =
    ledStatus === 'error'
      ? '#e8483a'
      : isFocused && input.length > 0
        ? '#df6b3c'
        : '#5db85c';

  return (
    <section
      className="tty-screen @container relative flex flex-col h-full select-text overflow-hidden"
      style={{
        boxShadow: 'inset 0 2px 14px rgba(0, 0, 0, 0.42)',
      }}
      onClick={focusTerminal}
    >
      {/* Warm Ink-Slate Terminal Header */}
      <header
        className={`flex items-center justify-between border-b shrink-0 select-none ${
          isMobile ? 'h-8 px-2.5' : 'h-9 px-3.5'
        }`}
        style={{
          backgroundColor: 'var(--term-header)',
          borderColor: 'var(--term-border)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0 transition-colors"
            style={{
              backgroundColor: ledColor,
              boxShadow: `0 0 8px ${ledColor}`,
            }}
            title={t('term.ledTitle')}
          />
          <span className="font-mono-tabular text-xs font-medium tracking-wide truncate text-[#dcd4c7]">
            zsh<span className="hidden @[340px]:inline"> · git-atlas</span>
          </span>
          {shell.pendingOp ? (
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#6e2116] text-[10px] font-mono-tabular font-bold text-[#f6b8b0]">
              {shell.pendingOp.kind.toUpperCase()}!
            </span>
          ) : shell.bisect?.active ? (
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#4a3908] text-[10px] font-mono-tabular font-bold text-[#f8dc4c]">
              BISECT
            </span>
          ) : wtSummary.isDirty ? (
            <span
              className="hidden @[380px]:inline px-1.5 py-0.5 rounded-[2px] bg-[#3a3129] text-[10px] font-mono-tabular text-[#f8dc4c]"
              title={
                locale === 'zh'
                  ? '虚拟工作区有未提交改动（输入 git status 查看）'
                  : 'Virtual working tree has uncommitted changes (run git status)'
              }
            >
              {wtSummary.hasStaged ? '+' : ''}
              {wtSummary.hasUnstaged ? '*' : ''}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2 shrink-0 font-mono-tabular text-xs text-[#a89f92]">
          <motion.span
            key={`${activeLevelId ?? 'sb'}-${stepCount}`}
            initial={{ opacity: 0.55, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 28 }}
          >
            {activeLevel
              ? t('term.stepsWithPar', {
                  steps: String(stepCount).padStart(2, '0'),
                  par: String(activeLevel.optimalSteps).padStart(2, '0'),
                })
              : t('term.stepsOnly', { steps: String(stepCount).padStart(2, '0') })}
          </motion.span>
          <span className="opacity-30">|</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSearchActive((prev) => !prev);
                setSearchQuery('');
                setSearchOffset(0);
                setTabCandidates([]);
                inputRef.current?.focus();
              }}
              className={`px-1 py-0.5 rounded-[2px] text-[11px] transition cursor-pointer ${
                searchActive
                  ? 'bg-[#463a2f] text-[#f8dc4c]'
                  : 'text-[#a89f92] hover:bg-[#352d26] hover:text-[#f8dc4c]'
              }`}
              title={locale === 'zh' ? '搜索命令历史 (Ctrl+R)' : 'Reverse search history (Ctrl+R)'}
            >
              ^R
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                clearTerminal();
                setTabCandidates([]);
                inputRef.current?.focus();
              }}
              className="px-1 py-0.5 rounded-[2px] text-[11px] text-[#a89f92] hover:bg-[#352d26] hover:text-[#f8dc4c] transition cursor-pointer"
              title={locale === 'zh' ? '清空终端屏幕 (Ctrl+L)' : 'Clear terminal (Ctrl+L)'}
            >
              ^L
            </button>
          </div>
        </div>
      </header>

      {/* Authentic Scrollback + Live Inline Prompt */}
      <div
        ref={scrollRef}
        onScroll={handleScrollArea}
        className={`tty-scroll flex-1 overflow-y-auto font-mono-tabular leading-[1.68] cursor-text ${
          isMobile ? 'px-3 py-2.5 text-[13px]' : 'px-4 py-3.5 text-[13px]'
        }`}
      >
        <div className="space-y-2.5">
          {terminalEntries.map((entry, entryIdx) => {
            const hasCmd = entry.command !== '' || entry.interrupted;
            return (
              <motion.div
                key={entry.id}
                initial={initialEntryIdsRef.current?.has(entry.id) ? false : { opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                className={`group relative space-y-1 ${
                  entryIdx > 0 && hasCmd ? 'pt-2 border-t border-[#2c251f]/80' : ''
                }`}
              >
                {hasCmd && (
                  <div className="relative pr-6 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    <PromptPrefix
                      refName={entry.promptRef}
                      detached={entry.promptDetached}
                      cwd={entry.promptCwd}
                      isRemoteMode={hasRemote}
                    />{' '}
                    <span>
                      {highlightShellLine(entry.command).map((tok, i) => (
                        <span
                          key={i}
                          style={{
                            color: tok.color,
                            fontWeight: tok.bold ? 600 : 400,
                          }}
                        >
                          {tok.text}
                        </span>
                      ))}
                    </span>
                    {entry.interrupted && (
                      <span className="ml-1 text-[#f28b82] font-semibold">^C</span>
                    )}
                    {entry.command.trim() !== '' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          acceptAutocomplete(entry.command);
                        }}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute right-0 top-0.5 px-1 py-0 rounded-[2px] text-[11px] leading-[1.4] bg-[#2c251f] border border-[#433930] text-[#a89f92] hover:text-[#f8dc4c] hover:border-[#df6b3c] transition-opacity cursor-pointer select-none"
                        title={locale === 'zh' ? '填入命令行' : 'Fill into prompt'}
                      >
                        ↻
                      </button>
                    )}
                  </div>
                )}

                <TerminalOutputBlock
                  lines={entry.output}
                  commits={world.local.commits}
                  onSelectCommit={setSelectedCommitId}
                  onFillCommand={(cmd) => acceptAutocomplete(cmd)}
                />
              </motion.div>
            );
          })}
        </div>

        {/* Live Interactive Prompt Line (or Ctrl+R Reverse Search) */}
        <div className="mt-3 pt-2 border-t border-[#2c251f]/75 relative">
          {searchActive ? (
            <div className="whitespace-pre-wrap break-words text-[13px]">
              <span className="text-[#f8dc4c] font-semibold select-none">
                (reverse-i-search)&apos;{searchQuery}&apos;:{' '}
              </span>
              <span className="text-[#f8f5ee]">
                {currentSearchMatch || (
                  <span className="text-[#8e8579] italic">
                    {locale === 'zh' ? '无匹配历史' : 'no match'}
                  </span>
                )}
              </span>
            </div>
          ) : (
            <div className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              <PromptPrefix
                refName={prompt.ref}
                detached={prompt.detached}
                cwd={shell.cwd}
                upstream={promptUpstream}
                isRemoteMode={hasRemote}
                hasStaged={wtSummary.hasStaged}
                hasUnstaged={wtSummary.hasUnstaged}
                stateTag={
                  shell.pendingOp
                    ? shell.pendingOp.kind.toUpperCase()
                    : shell.bisect?.active
                      ? 'BISECT'
                      : undefined
                }
              />{' '}
              <span>
                {highlighted.before.map((tok, i) => (
                  <span
                    key={`pre-${i}`}
                    style={{
                      color: tok.color,
                      fontWeight: tok.bold ? 600 : 400,
                    }}
                  >
                    {tok.text}
                  </span>
                ))}
                <span
                  className={`inline-block min-w-[0.6em] text-center align-baseline rounded-[1px] ${
                    isFocused && !isTyping ? 'tty-cursor-blink' : ''
                  }`}
                  style={{
                    backgroundColor: isFocused ? 'var(--term-cursor)' : 'transparent',
                    color: isFocused ? '#1c1815' : highlighted.caretColor,
                    boxShadow: isFocused ? 'none' : 'inset 0 0 0 1px var(--term-cursor)',
                    fontWeight: 700,
                  }}
                >
                  {highlighted.caretChar}
                </span>
                {highlighted.after.map((tok, i) => (
                  <span
                    key={`post-${i}`}
                    style={{
                      color: tok.color,
                      fontWeight: tok.bold ? 600 : 400,
                    }}
                  >
                    {tok.text}
                  </span>
                ))}
                {showGhost && (
                  <span style={{ color: 'var(--term-muted)' }}>{autocomplete.ghostSuffix}</span>
                )}
              </span>
            </div>
          )}

          <AnimatePresence>
            {tabCandidates.length > 1 && (
              <motion.div
                key="tab-candidates"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#b8afa2] pl-2 border-l border-[#473f37]"
              >
                {tabCandidates.slice(0, 14).map((cand) => (
                  <button
                    key={cand}
                    type="button"
                    className="hover:text-[#f8dc4c] transition cursor-pointer"
                    onMouseDown={(ev) => {
                      ev.preventDefault();
                      const suffix = cand.endsWith('/') ? '' : ' ';
                      const completed = `${input.slice(0, autocomplete.replaceStart)}${cand}${suffix}`;
                      acceptAutocomplete(completed);
                    }}
                  >
                    {cand}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          <input
            ref={inputRef}
            data-terminal-input="true"
            type="text"
            inputMode="text"
            enterKeyHint="send"
            value={input}
            aria-label={t('term.inputAria')}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className="absolute opacity-0 pointer-events-none w-px h-px bottom-0 left-0 text-[16px]"
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={(e) => {
              isComposingRef.current = false;
              if (searchActive) return;
              markTyping();
              setInput(e.currentTarget.value);
              setCaret(e.currentTarget.selectionStart ?? e.currentTarget.value.length);
              setHistoryIdx(null);
              setTabCandidates([]);
            }}
            onChange={(e) => {
              if (searchActive) return;
              markTyping();
              setInput(e.target.value);
              setCaret(e.target.selectionStart ?? e.target.value.length);
              setHistoryIdx(null);
              setTabCandidates([]);
            }}
            onKeyDown={(e) => {
              markTyping();
              handleKeyDown(e);
            }}
            onKeyUp={syncCaret}
            onClick={syncCaret}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
          />
        </div>
      </div>

      {/* Floating Scroll-to-Bottom Pill when user scrolled up to read history */}
      <AnimatePresence>
        {!isNearBottom && !editorSession && terminalOverlay === 'none' && (
          <motion.button
            key="scroll-bottom"
            type="button"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.14 }}
            onClick={(e) => {
              e.stopPropagation();
              scrollToBottom();
            }}
            className="absolute right-3.5 bottom-12 z-10 px-2.5 py-1 rounded-full border border-[#52463c] bg-[#26201c]/95 text-[11px] font-mono-tabular text-[#f8dc4c] shadow-md hover:border-[#df6b3c] hover:text-[#fff3a1] transition cursor-pointer select-none"
          >
            {locale === 'zh' ? '↓ 回到底部' : '↓ Bottom'}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Warm Footer Macro Strip (Desktop) / Touch Accessory Bar (Mobile) */}
      {isMobile ? (
        <footer
          className="px-2 py-1.5 border-t flex items-center gap-1.5 shrink-0 select-none"
          style={{
            backgroundColor: 'var(--term-header)',
            borderColor: 'var(--term-border)',
          }}
        >
          {/* Horizontally scrollable keybar; onPointerDown preventDefault prevents blurring input / dismissing keyboard */}
          <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0">
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                triggerTabComplete();
              }}
              className="px-2 py-1 rounded-[3px] text-xs font-mono-tabular font-semibold border border-[#5a4e43] bg-[#2e2722] text-[#f8dc4c] active:scale-95 transition shrink-0 cursor-pointer"
              aria-label="Tab"
            >
              Tab
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                triggerHistoryPrev();
              }}
              className="px-2 py-1 rounded-[3px] text-xs font-mono-tabular border border-[#52463c] bg-[#2a241f] text-[#e6dfd1] active:scale-95 transition shrink-0 cursor-pointer flex items-center"
              aria-label={locale === 'zh' ? '上一条命令' : 'Previous command'}
            >
              <AppIcon icon={ArrowUp} size={13} className="size-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                triggerHistoryNext();
              }}
              className="px-2 py-1 rounded-[3px] text-xs font-mono-tabular border border-[#52463c] bg-[#2a241f] text-[#e6dfd1] active:scale-95 transition shrink-0 cursor-pointer flex items-center"
              aria-label={locale === 'zh' ? '下一条命令' : 'Next command'}
            >
              <AppIcon icon={ArrowDown} size={13} className="size-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                triggerInterrupt();
              }}
              className="px-2 py-1 rounded-[3px] text-xs font-mono-tabular border border-[#52463c] bg-[#2a241f] text-[#f28b82] active:scale-95 transition shrink-0 cursor-pointer"
              aria-label="Ctrl+C"
            >
              ^C
            </button>

            <span className="w-px h-4 bg-[#473f37] shrink-0 mx-0.5" />

            {(hasRemote
              ? [
                  { label: 'commit', cmd: 'git commit', run: true },
                  { label: 'fetch', cmd: 'git fetch', run: true },
                  { label: 'pull', cmd: 'git pull', run: true },
                  { label: 'push', cmd: 'git push', run: true },
                  { label: 'checkout', cmd: 'git checkout ', run: false },
                ]
              : [
                  { label: 'commit', cmd: 'git commit', run: true },
                  { label: 'branch', cmd: 'git checkout -b ', run: false },
                  { label: 'merge', cmd: 'git merge ', run: false },
                  { label: 'rebase', cmd: 'git rebase ', run: false },
                  { label: 'cherry-pick', cmd: 'git cherry-pick ', run: false },
                ]
            ).map((macro) => (
              <button
                key={macro.label}
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (macro.run) {
                    runCommand(macro.cmd);
                  } else {
                    acceptAutocomplete(macro.cmd);
                  }
                }}
                className="px-2 py-1 rounded-[3px] text-xs font-mono-tabular border border-[#473f37] bg-[#241f1b] text-[#d5cdc0] active:border-[#df6b3c] active:text-[#f8dc4c] active:scale-95 transition shrink-0 cursor-pointer"
              >
                {macro.label}
              </button>
            ))}

            <span className="w-px h-4 bg-[#473f37] shrink-0 mx-0.5" />

            {['^', '~', '-', '/'].map((sym) => (
              <button
                key={sym}
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  insertAtCaret(sym);
                }}
                className="px-2 py-1 rounded-[3px] text-xs font-mono-tabular font-bold border border-[#473f37] bg-[#241f1b] text-[#9ec5eb] active:border-[#df6b3c] active:scale-95 transition shrink-0 cursor-pointer"
              >
                {sym}
              </button>
            ))}
          </div>

          {(isKeyboardOpen || isFocused) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                inputRef.current?.blur();
              }}
              className="px-2 py-1 rounded-[3px] text-xs font-mono-tabular border border-[#52463c] bg-[#2e2722] text-[#d5cdc0] active:scale-95 transition shrink-0 cursor-pointer flex items-center"
              title={locale === 'zh' ? '收起键盘' : 'Hide keyboard'}
              aria-label={locale === 'zh' ? '收起键盘' : 'Hide keyboard'}
            >
              <AppIcon icon={KeyboardOff} size={14} className="size-3.5" />
            </button>
          )}
        </footer>
      ) : (
        <footer
          className="px-3 py-2 border-t flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 shrink-0 select-none"
          style={{
            backgroundColor: 'var(--term-header)',
            borderColor: 'var(--term-border)',
          }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(hasRemote
              ? [
                  { label: 'commit', cmd: 'git commit' },
                  { label: 'fetch', cmd: 'git fetch' },
                  { label: 'pull', cmd: 'git pull' },
                  { label: 'push', cmd: 'git push' },
                  { label: 'ls', cmd: 'ls -la' },
                  { label: 'neofetch', cmd: 'neofetch' },
                  { label: 'help', cmd: 'help' },
                ]
              : [
                  { label: 'commit', cmd: 'git commit' },
                  { label: 'branch', cmd: 'git checkout -b ' },
                  { label: 'merge', cmd: 'git merge ' },
                  { label: 'rebase', cmd: 'git rebase ' },
                  { label: 'ls', cmd: 'ls -la' },
                  { label: 'neofetch', cmd: 'neofetch' },
                  { label: 'help', cmd: 'help' },
                ]
            ).map((macro) => (
              <button
                key={macro.label}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (macro.cmd.endsWith(' ')) {
                    acceptAutocomplete(macro.cmd);
                  } else {
                    runCommand(macro.cmd);
                    focusInputSafely();
                  }
                }}
                className="px-1.5 py-0.5 rounded-[3px] text-xs font-mono-tabular border border-[#473f37] bg-[#241f1b] text-[#d5cdc0] hover:text-[#f8dc4c] hover:border-[#df6b3c] active:scale-95 transition cursor-pointer shrink-0"
              >
                {macro.label}
              </button>
            ))}
          </div>
          <span className="hidden @[480px]:inline font-mono-tabular text-xs text-[#8e8579] shrink-0">
            {t('term.footerHint')}
          </span>
        </footer>
      )}

      {/* Interactive Inline Overlays: nano editor, Matrix rain, SL locomotive */}
      <AnimatePresence>
        {editorSession && (
          <InlineNanoEditor
            key={editorSession.filePath}
            session={editorSession}
            onSave={saveEditorFile}
            onClose={closeEditor}
          />
        )}
        {!editorSession && terminalOverlay === 'matrix' && (
          <MatrixRainOverlay key="matrix-overlay" onExit={closeTerminalOverlay} />
        )}
        {!editorSession && terminalOverlay === 'sl' && (
          <SteamTrainOverlay key="sl-overlay" onDone={closeTerminalOverlay} />
        )}
      </AnimatePresence>
    </section>
  );
}

function PromptPrefix({
  refName,
  detached,
  cwd = '/',
  upstream,
  isRemoteMode = false,
  hasStaged = false,
  hasUnstaged = false,
  stateTag,
}: {
  refName: string;
  detached: boolean;
  cwd?: string;
  upstream?: string;
  isRemoteMode?: boolean;
  hasStaged?: boolean;
  hasUnstaged?: boolean;
  stateTag?: string;
}) {
  const baseDir = isRemoteMode ? '~/local' : '~/repo';
  const dirLabel = !cwd || cwd === '/' ? baseDir : `${baseDir}${cwd}`;
  return (
    <span className="select-none shrink-0">
      <span style={{ color: 'var(--term-prompt-user)', fontWeight: 600 }}>{dirLabel}</span>{' '}
      <span
        style={{
          color: detached ? 'var(--term-prompt-detached)' : 'var(--term-prompt-branch)',
          fontWeight: 600,
        }}
      >
        {detached
          ? `((${refName}))`
          : upstream
            ? `(${refName} ↔ ${upstream})`
            : `(${refName})`}
      </span>
      {stateTag && (
        <span style={{ color: '#f28b82', fontWeight: 700 }}>{`|${stateTag}`}</span>
      )}
      {hasStaged && <span style={{ color: '#86c993', fontWeight: 700 }}>+</span>}
      {hasUnstaged && <span style={{ color: '#f8dc4c', fontWeight: 700 }}>*</span>}{' '}
      <span style={{ color: '#9b9286', fontWeight: 700 }}>$</span>
    </span>
  );
}
