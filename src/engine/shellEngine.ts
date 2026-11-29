import type { Locale } from "@/i18n";
import { hasConflictMarkers } from "./diffEngine";
import { executeCommand } from "./gitEngine";
import {
  applyCheckoutTreeTransition,
  applyResetModeToShell,
  getConflictAwareStatusLines,
  handleGitBisect,
  handleGitBlame,
  handleGitShortlog,
  handleTreeAwareCommit,
  handleTreeAwareMerge,
} from "./gitWorkingTree";
import {
  FUN_COMMANDS,
  GIT_SUBCOMMANDS,
  parseCommand,
  SYSTEM_COMMANDS,
  tokenize,
  UNIX_COMMANDS,
} from "./parser";
import { getHeadCommitId } from "./refResolver";
import type {
  AnimationEvent,
  CommandOutputLine,
  InteractiveRebaseRequest,
  ParsedCommand,
  SystemAction,
  WorldState,
} from "./types";
import {
  buildTreeLines,
  buildUnifiedDiff,
  cloneShellState,
  ensureParentDirs,
  fileExists,
  getAllDirs,
  getAllReadableFiles,
  getHeadTree,
  getWorkingTreeSummary,
  isDirectory,
  listDirectory,
  normalizePath,
  pathToKey,
  readFile,
  type ShellState,
} from "./vfs";

export interface ShellExecutionContext {
  locale: Locale;
  commandHistory: string[];
  mode: "level" | "sandbox";
  activeLevelId: string | null;
  levelTitle?: string;
  stepCount: number;
  completedLevels: number;
  totalLevels: number;
  optimalLevels: number;
}

export interface ShellExecutionResult {
  ok: boolean;
  world: WorldState;
  shell: ShellState;
  events: AnimationEvent[];
  output: CommandOutputLine[];
  gitMutationCount: number;
  executedGitSubcommands: string[];
  systemAction?: SystemAction;
  interactiveRebase?: InteractiveRebaseRequest;
}

const FORTUNES_ZH = [
  "「分支是廉价的，大胆开分支，冷静做变基。」—— GitAtlas 手账",
  "「永远不要对已经推送到公共分支的历史执行 force push（除非你想请全组喝奶茶）。」",
  "「git reflog 是你的时间机器——只要提交过，几乎都能救回来。」",
  "「好提交像一张便利贴：一次只讲清一件事。」",
  "「git merge 保留真实历史，git rebase 打造清晰叙事，两者各有所长。」",
  "「detached HEAD 不是报错，它只是让你自由漫步在历史提交里的观景台。」",
  "「在怀疑 Git 弄丢代码之前，先试试 git log --all --graph --oneline。」",
  "「rebase -i 就像给代码历史做剪辑：pick、drop、重排，让 PR 赏心悦目。」",
];

const FORTUNES_EN = [
  '"Branches are cheap—branch boldly, rebase thoughtfully." — GitAtlas',
  '"Never force-push shared history unless you brought coffee for the whole team."',
  '"git reflog is your time machine: if it was ever committed, it can almost always be rescued."',
  '"A great commit is like an index card: one clear idea per card."',
  '"git merge preserves history; git rebase tells a linear story. Know when to use each."',
  '"Detached HEAD is not an error—it is a scenic overlook into your commit graph."',
  '"Before panicking about lost commits, check git log --all --graph --oneline."',
  '"Interactive rebase turns messy drafts into a clean, reviewable story."',
];

const FIGLET_FONT: Record<string, string[]> = {
  A: [" ███ ", "█   █", "█████", "█   █", "█   █"],
  B: ["████ ", "█   █", "████ ", "█   █", "████ "],
  C: [" ████", "█    ", "█    ", "█    ", " ████"],
  D: ["████ ", "█   █", "█   █", "█   █", "████ "],
  E: ["█████", "█    ", "████ ", "█    ", "█████"],
  F: ["█████", "█    ", "████ ", "█    ", "█    "],
  G: [" ████", "█    ", "█  ██", "█   █", " ████"],
  H: ["█   █", "█   █", "█████", "█   █", "█   █"],
  I: ["█████", "  █  ", "  █  ", "  █  ", "█████"],
  J: ["█████", "   █ ", "   █ ", "█  █ ", " ██  "],
  K: ["█   █", "█  █ ", "███  ", "█  █ ", "█   █"],
  L: ["█    ", "█    ", "█    ", "█    ", "█████"],
  M: ["█   █", "██ ██", "█ █ █", "█   █", "█   █"],
  N: ["█   █", "██  █", "█ █ █", "█  ██", "█   █"],
  O: [" ███ ", "█   █", "█   █", "█   █", " ███ "],
  P: ["████ ", "█   █", "████ ", "█    ", "█    "],
  Q: [" ███ ", "█   █", "█ █ █", "█  ██", " ████"],
  R: ["████ ", "█   █", "████ ", "█  █ ", "█   █"],
  S: [" ████", "█    ", " ███ ", "    █", "████ "],
  T: ["█████", "  █  ", "  █  ", "  █  ", "  █  "],
  U: ["█   █", "█   █", "█   █", "█   █", " ███ "],
  V: ["█   █", "█   █", "█   █", " █ █ ", "  █  "],
  W: ["█   █", "█   █", "█ █ █", "██ ██", "█   █"],
  X: ["█   █", " █ █ ", "  █  ", " █ █ ", "█   █"],
  Y: ["█   █", " █ █ ", "  █  ", "  █  ", "  █  "],
  Z: ["█████", "   █ ", "  █  ", " █   ", "█████"],
  "0": [" ███ ", "█  ██", "█ █ █", "██  █", " ███ "],
  "1": ["  █  ", " ██  ", "  █  ", "  █  ", "█████"],
  "2": ["████ ", "    █", " ███ ", "█    ", "█████"],
  "3": ["████ ", "    █", " ███ ", "    █", "████ "],
  "4": ["█   █", "█   █", "█████", "    █", "    █"],
  "5": ["█████", "█    ", "████ ", "    █", "████ "],
  "6": [" ████", "█    ", "████ ", "█   █", " ███ "],
  "7": ["█████", "    █", "   █ ", "  █  ", "  █  "],
  "8": [" ███ ", "█   █", " ███ ", "█   █", " ███ "],
  "9": [" ███ ", "█   █", " ████", "    █", "████ "],
  "!": ["  █  ", "  █  ", "  █  ", "     ", "  █  "],
  "-": ["     ", "     ", "█████", "     ", "     "],
  "+": ["     ", "  █  ", "█████", "  █  ", "     "],
  ".": ["     ", "     ", "     ", "     ", "  █  "],
  " ": ["   ", "   ", "   ", "   ", "   "],
};

interface ChainedSegment {
  raw: string;
  op: "start" | "&&" | ";";
}

function splitChainedCommands(input: string): ChainedSegment[] {
  const result: ChainedSegment[] = [];
  let buf = "";
  let quote: '"' | "'" | null = null;
  let nextOp: "start" | "&&" | ";" = "start";

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (
        quote === '"' &&
        ch === "\\" &&
        i + 1 < input.length &&
        (input[i + 1] === '"' || input[i + 1] === "\\")
      ) {
        buf += ch + input[i + 1];
        i += 1;
        continue;
      }
      buf += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if ((ch === '"' || ch === "'") && input.indexOf(ch, i + 1) !== -1) {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === "&" && input[i + 1] === "&") {
      if (buf.trim()) result.push({ raw: buf.trim(), op: nextOp });
      buf = "";
      nextOp = "&&";
      i += 1;
      continue;
    }
    if (ch === ";") {
      if (buf.trim()) result.push({ raw: buf.trim(), op: nextOp });
      buf = "";
      nextOp = ";";
      continue;
    }
    buf += ch;
  }

  if (buf.trim()) {
    result.push({ raw: buf.trim(), op: nextOp });
  }
  return result;
}

function splitPipeline(segment: string): string[] {
  const stages: string[] = [];
  let buf = "";
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (quote) {
      if (
        quote === '"' &&
        ch === "\\" &&
        i + 1 < segment.length &&
        (segment[i + 1] === '"' || segment[i + 1] === "\\")
      ) {
        buf += ch + segment[i + 1];
        i += 1;
        continue;
      }
      buf += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if ((ch === '"' || ch === "'") && segment.indexOf(ch, i + 1) !== -1) {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === "|" && segment[i + 1] !== "|") {
      if (buf.trim()) stages.push(buf.trim());
      buf = "";
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) stages.push(buf.trim());
  return stages;
}

function extractRedirection(stage: string): {
  command: string;
  redirect?: { mode: "write" | "append"; target: string };
} {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < stage.length; i++) {
    const ch = stage[i];
    if (quote) {
      if (
        quote === '"' &&
        ch === "\\" &&
        i + 1 < stage.length &&
        (stage[i + 1] === '"' || stage[i + 1] === "\\")
      ) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if ((ch === '"' || ch === "'") && stage.indexOf(ch, i + 1) !== -1) {
      quote = ch;
      continue;
    }
    if (ch === ">") {
      const append = stage[i + 1] === ">";
      const left = stage.slice(0, i).trim();
      const right = stage.slice(i + (append ? 2 : 1)).trim();
      const targetTokens = tokenize(right);
      if (targetTokens.length > 0) {
        return {
          command: left,
          redirect: {
            mode: append ? "append" : "write",
            target: targetTokens[0],
          },
        };
      }
    }
  }
  return { command: stage };
}

function expandEnvVars(
  raw: string,
  world: WorldState,
  shell: ShellState,
  ctx: ShellExecutionContext,
): string {
  const headId = getHeadCommitId(world.local);
  const branch =
    world.local.head.type === "branch"
      ? world.local.head.ref
      : `detached:${headId}`;
  const displayPwd =
    (world.origin ? "/home/git-explorer/local" : "/home/git-explorer/repo") +
    (shell.cwd === "/" ? "" : shell.cwd);

  const dynamicVars: Record<string, string> = {
    ...shell.env,
    PWD: displayPwd,
    BRANCH: branch,
    HEAD: headId,
    LEVEL: ctx.activeLevelId ?? "sandbox",
    STEPS: String(ctx.stepCount),
    "?": String(shell.lastExitCode),
  };

  let out = "";
  let inSingle = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "'" && (inSingle || raw.indexOf("'", i + 1) !== -1)) {
      inSingle = !inSingle;
      out += ch;
      continue;
    }
    if (!inSingle && ch === "$") {
      if (raw[i + 1] === "?") {
        out += dynamicVars["?"];
        i += 1;
        continue;
      }
      const m =
        /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}|^\$([A-Za-z_][A-Za-z0-9_]*)/.exec(
          raw.slice(i),
        );
      if (m) {
        const key = m[1] ?? m[2];
        out += dynamicVars[key] ?? "";
        i += m[0].length - 1;
        continue;
      }
    }
    out += ch;
  }
  return out;
}

function expandHistoryBang(
  raw: string,
  history: string[],
): { expanded: string; error?: string } {
  const trimmed = raw.trim();
  if (trimmed === "!!") {
    const last = history[history.length - 1];
    if (!last)
      return { expanded: raw, error: "zsh: no previous command in history" };
    return { expanded: last };
  }
  const numMatch = /^!(\d+)$/.exec(trimmed);
  if (numMatch) {
    const idx = Number.parseInt(numMatch[1], 10) - 1;
    if (idx < 0 || idx >= history.length) {
      return { expanded: raw, error: `zsh: event not found: ${trimmed}` };
    }
    return { expanded: history[idx] };
  }
  return { expanded: raw };
}

function expandAlias(raw: string, aliases: Record<string, string>): string {
  const tokens = tokenize(raw);
  if (tokens.length === 0) return raw;
  const first = tokens[0];
  const mapped = aliases[first];
  if (!mapped) return raw;
  const rest = raw.slice(raw.indexOf(first) + first.length);
  return `${mapped}${rest}`;
}

function safeEvalMath(expr: string): number | null {
  const cleaned = expr.replace(/\s+/g, "");
  if (!cleaned || !/^[0-9+\-*/().%^]+$/.test(cleaned)) return null;
  const jsExpr = cleaned.replace(/\^/g, "**");
  try {
    const fn = new Function(
      `"use strict"; return (${jsExpr});`,
    ) as () => unknown;
    const val = fn();
    return typeof val === "number" && Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

function charDisplayWidth(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6)
  ) {
    return 2;
  }
  return 1;
}

function displayWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += charDisplayWidth(ch);
  return w;
}

function padDisplayEnd(text: string, targetCols: number): string {
  const pad = Math.max(0, targetCols - displayWidth(text));
  return text + " ".repeat(pad);
}

function formatCowsay(message: string): CommandOutputLine[] {
  const text = message.trim() || "Moo! Try `git log --graph --oneline --all`!";
  const maxWidth = 36;
  const wrapped: string[] = [];
  let line = "";
  let lineCols = 0;

  for (const ch of text) {
    if (ch === "\n") {
      wrapped.push(line);
      line = "";
      lineCols = 0;
      continue;
    }
    const cw = charDisplayWidth(ch);
    if (lineCols + cw > maxWidth && line.length > 0) {
      wrapped.push(line.trimEnd());
      line = ch === " " ? "" : ch;
      lineCols = ch === " " ? 0 : cw;
    } else {
      line += ch;
      lineCols += cw;
    }
  }
  if (line.trim()) wrapped.push(line.trimEnd());
  if (wrapped.length === 0) wrapped.push("Moo!");

  const width = Math.max(...wrapped.map(displayWidth), 4);
  const top = ` ${"_".repeat(width + 2)}`;
  const bot = ` ${"-".repeat(width + 2)}`;
  const bubble: string[] = [top];
  if (wrapped.length === 1) {
    bubble.push(`< ${padDisplayEnd(wrapped[0], width)} >`);
  } else {
    wrapped.forEach((l, i) => {
      const open = i === 0 ? "/" : i === wrapped.length - 1 ? "\\" : "|";
      const close = i === 0 ? "\\" : i === wrapped.length - 1 ? "/" : "|";
      bubble.push(`${open} ${padDisplayEnd(l, width)} ${close}`);
    });
  }
  bubble.push(bot);

  const cow = [
    "        \\   ^__^",
    "         \\  (oo)\\_______",
    "            (__)\\       )\\/\\",
    "                ||----w |",
    "                ||     ||",
  ];

  return [
    ...bubble.map((t) => ({ kind: "warning" as const, text: t })),
    ...cow.map((t) => ({ kind: "git" as const, text: t })),
  ];
}

function formatFiglet(rawText: string): CommandOutputLine[] {
  const text = (rawText.trim() || "GITATLAS").toUpperCase().slice(0, 14);
  const rows = ["", "", "", "", ""];
  for (const ch of text) {
    const glyph = FIGLET_FONT[ch] ?? FIGLET_FONT[" "];
    for (let r = 0; r < 5; r++) {
      rows[r] += `${glyph[r]} `;
    }
  }
  return rows.map((r) => ({ kind: "info", text: r.trimEnd() }));
}

function formatNeofetch(
  world: WorldState,
  shell: ShellState,
  ctx: ShellExecutionContext,
): CommandOutputLine[] {
  const headId = getHeadCommitId(world.local);
  const branch =
    world.local.head.type === "branch"
      ? world.local.head.ref
      : `HEAD@${headId}`;
  const commits = Object.keys(world.local.commits).length;
  const branches = Object.keys(world.local.branches).length;
  const files = Object.keys(shell.files).length;
  const uptimeSec = Math.max(
    1,
    Math.floor((Date.now() - shell.bootTime) / 1000),
  );
  const mins = Math.floor(uptimeSec / 60);
  const secs = uptimeSec % 60;
  const uptimeStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  const user = shell.env.USER ?? "git-explorer";
  const modeLabel =
    ctx.mode === "sandbox"
      ? ctx.locale === "zh"
        ? "自由沙盒模式"
        : "Sandbox Mode"
      : `${ctx.activeLevelId ?? ""} ${ctx.levelTitle ?? ""}`.trim();

  const logo = [
    "   ╭───╮  ",
    "   │ ● │  ",
    "   ╰─┬─╯  ",
    "  ╭──┴──╮ ",
    " ╭┴╮   ╭┴╮",
    " │●│   │●│",
    " ╰─╯   ╰─╯",
    " GitAtlas ",
  ];

  const info = [
    `${user}@gitatlas`,
    "────────────────────────",
    `OS:     GitAtlas`,
    `Shell:  zsh 5.9 (pipes+vfs)`,
    `Git:    2.47 (${commits}c / ${branches}b)`,
    `Branch: ${branch} @ ${headId}`,
    `Mode:   ${modeLabel}`,
    `Stats:  ${ctx.completedLevels}/${ctx.totalLevels} ★${ctx.optimalLevels} · ${files}f · ${uptimeStr}`,
  ];

  const lines: CommandOutputLine[] = [];
  for (let i = 0; i < Math.max(logo.length, info.length); i++) {
    const left = (logo[i] ?? "          ").padEnd(10);
    const right = info[i] ?? "";
    lines.push({
      kind:
        i === 0 ? "warning" : i === 1 ? "hint" : i === 5 ? "success" : "info",
      text: `${left}  ${right}`,
    });
  }
  lines.push({
    kind: "git",
    text: "            ■ ■ ■ ■ ■ ■  Warm Ink",
  });
  return lines;
}

function formatCalendar(): CommandOutputLine[] {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const header = `${monthNames[month]} ${year}`;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const out: CommandOutputLine[] = [
    {
      kind: "warning",
      text: header.padStart(Math.floor((20 + header.length) / 2)),
    },
    { kind: "info", text: "Su Mo Tu We Th Fr Sa" },
  ];

  let row = "   ".repeat(firstDay);
  for (let d = 1; d <= daysInMonth; d++) {
    const cell =
      d === today ? `[${String(d).padStart(2)}]` : String(d).padStart(2);
    row += d === today ? cell.slice(0, 3) : `${cell} `;
    if ((firstDay + d) % 7 === 0 || d === daysInMonth) {
      out.push({
        kind: row.includes("[") ? "success" : "git",
        text: row.trimEnd(),
      });
      row = "";
    }
  }
  return out;
}

interface StageResult {
  ok: boolean;
  world: WorldState;
  shell: ShellState;
  events: AnimationEvent[];
  output: CommandOutputLine[];
  gitMutation: boolean;
  executedGitSubcmd?: string;
  systemAction?: SystemAction;
  interactiveRebase?: InteractiveRebaseRequest;
}

function handleWorkingTreeGit(
  world: WorldState,
  shell: ShellState,
  parsed: ParsedCommand,
  locale: Locale,
): StageResult | null {
  const sub = parsed.subcommand;
  if (!sub) return null;

  if (sub === "status") {
    const base = executeCommand(world, parsed.raw, locale);
    const extra = getConflictAwareStatusLines(world, shell, locale);
    return {
      ok: true,
      world,
      shell,
      events: [],
      output: [...base.output, ...extra],
      gitMutation: false,
    };
  }

  if (sub === "blame") {
    return handleGitBlame(world, shell, parsed, locale);
  }

  if (sub === "shortlog") {
    return handleGitShortlog(world, shell, parsed);
  }

  if (sub === "bisect") {
    return handleGitBisect(world, shell, parsed, locale);
  }

  if (sub === "add") {
    if (
      parsed.args.length === 0 &&
      !parsed.flags["-A"] &&
      !parsed.flags["--all"]
    ) {
      return {
        ok: false,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "error",
            text:
              locale === "zh"
                ? "没有指定文件，也没有文件被添加。"
                : "Nothing specified, nothing added.",
          },
          {
            kind: "hint",
            text:
              locale === "zh"
                ? "提示：也许您想要执行 'git add .'？"
                : "hint: Maybe you wanted to say 'git add .'?",
          },
        ],
        gitMutation: false,
      };
    }

    const nextShell = cloneShellState(shell);
    const stageAll = Boolean(
      parsed.flags["-A"] || parsed.flags["--all"] || parsed.args.includes("."),
    );
    const stagedList: string[] = [];

    if (stageAll) {
      const allKeys = new Set([
        ...Object.keys(nextShell.committedFiles),
        ...Object.keys(nextShell.files),
      ]);
      for (const key of allKeys) {
        if (!(key in nextShell.files) && key in nextShell.committedFiles) {
          nextShell.stagedFiles[key] = null;
          stagedList.push(key);
        } else if (nextShell.files[key] !== nextShell.committedFiles[key]) {
          nextShell.stagedFiles[key] = nextShell.files[key];
          stagedList.push(key);
        }
      }
    } else {
      for (const arg of parsed.args) {
        const abs = normalizePath(nextShell.cwd, arg);
        const key = pathToKey(abs);
        if (key.startsWith(".git")) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [
              {
                kind: "error",
                text: `fatal: cannot add internal path '${arg}'`,
              },
            ],
            gitMutation: false,
          };
        }
        if (key in nextShell.files) {
          if (nextShell.files[key] !== nextShell.committedFiles[key]) {
            nextShell.stagedFiles[key] = nextShell.files[key];
            stagedList.push(key);
          }
        } else if (key in nextShell.committedFiles) {
          nextShell.stagedFiles[key] = null;
          stagedList.push(key);
        } else {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [
              {
                kind: "error",
                text: `fatal: pathspec '${arg}' did not match any files`,
              },
            ],
            gitMutation: false,
          };
        }
      }
    }

    const stillConflicted = stagedList.filter(
      (f) =>
        nextShell.pendingOp?.conflictFiles.includes(f) &&
        hasConflictMarkers(nextShell.files[f] ?? ""),
    );
    if (stillConflicted.length > 0) {
      return {
        ok: false,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "error",
            text:
              locale === "zh"
                ? `error: ${stillConflicted.join(", ")} 中仍残留冲突标记 (<<<<<<< / ======= / >>>>>>>)，请先用 nano 清理后再 git add。`
                : `error: Conflict markers still present in ${stillConflicted.join(", ")}. Clean them up before running git add.`,
          },
        ],
        gitMutation: false,
      };
    }

    return {
      ok: true,
      world,
      shell: nextShell,
      events: [],
      output: [
        {
          kind: "note",
          text:
            stagedList.length > 0
              ? locale === "zh"
                ? `已暂存 ${stagedList.length} 个文件: ${stagedList.join(", ")}（真实 git add 无输出）`
                : `Staged ${stagedList.length} file(s): ${stagedList.join(", ")} (real git add produces no output)`
              : locale === "zh"
                ? "没有需要暂存的新变更（真实 git add 无输出）"
                : "No new changes to stage (real git add produces no output)",
        },
      ],
      gitMutation: false,
      executedGitSubcmd: "add",
    };
  }

  if (sub === "diff") {
    const staged = Boolean(
      parsed.flags["--staged"] || parsed.flags["--cached"],
    );
    const filterKey = parsed.args[0]
      ? pathToKey(normalizePath(shell.cwd, parsed.args[0]))
      : null;
    const lines: CommandOutputLine[] = [];

    const allKeys = Array.from(
      new Set([
        ...Object.keys(shell.committedFiles),
        ...Object.keys(shell.stagedFiles),
        ...Object.keys(shell.files),
      ]),
    ).sort();

    for (const key of allKeys) {
      if (filterKey && key !== filterKey) continue;
      if (staged) {
        if (!(key in shell.stagedFiles)) continue;
        const oldVal = shell.committedFiles[key];
        const newVal =
          shell.stagedFiles[key] === null
            ? undefined
            : (shell.stagedFiles[key] ?? undefined);
        if (oldVal !== newVal) {
          lines.push(...buildUnifiedDiff(key, oldVal, newVal));
        }
      } else {
        const indexHas =
          key in shell.stagedFiles
            ? shell.stagedFiles[key] !== null
            : key in shell.committedFiles;
        const indexVal =
          key in shell.stagedFiles
            ? (shell.stagedFiles[key] ?? undefined)
            : shell.committedFiles[key];
        const workVal = shell.files[key];
        if (!indexHas) continue; // Untracked files aren't in git diff
        if (indexVal !== workVal) {
          lines.push(...buildUnifiedDiff(key, indexVal, workVal));
        }
      }
    }

    if (lines.length === 0) {
      lines.push({
        kind: "note",
        text:
          locale === "zh"
            ? "没有差异（真实 git diff 无差异时无输出）"
            : "No differences (real git diff produces no output when clean)",
      });
    }

    return {
      ok: true,
      world,
      shell,
      events: [],
      output: lines,
      gitMutation: false,
    };
  }

  if (sub === "restore") {
    const target = parsed.args[0];
    if (!target) {
      return {
        ok: false,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "error",
            text:
              locale === "zh"
                ? "fatal: 您必须指定要恢复的路径"
                : "fatal: you must specify path(s) to restore",
          },
        ],
        gitMutation: false,
      };
    }
    const nextShell = cloneShellState(shell);
    const unstage = Boolean(parsed.flags["--staged"]);
    const targets =
      target === "."
        ? Array.from(
            new Set([
              ...Object.keys(nextShell.committedFiles),
              ...Object.keys(nextShell.stagedFiles),
            ]),
          )
        : [pathToKey(normalizePath(nextShell.cwd, target))];

    for (const key of targets) {
      if (unstage) {
        delete nextShell.stagedFiles[key];
      } else {
        const baseVal =
          key in nextShell.stagedFiles
            ? nextShell.stagedFiles[key]
            : nextShell.committedFiles[key];
        if (baseVal === undefined || baseVal === null) {
          delete nextShell.files[key];
        } else {
          nextShell.files[key] = baseVal;
        }
      }
    }

    return {
      ok: true,
      world,
      shell: nextShell,
      events: [],
      output: [
        {
          kind: "note",
          text: unstage
            ? locale === "zh"
              ? `已将 ${target} 从暂存区撤出（真实 git restore 无输出）`
              : `Unstaged ${target} (real git restore produces no output)`
            : locale === "zh"
              ? `已恢复工作区文件 ${target}（真实 git restore 无输出）`
              : `Restored ${target} (real git restore produces no output)`,
        },
      ],
      gitMutation: false,
    };
  }

  if (sub === "rm") {
    const target = parsed.args[0];
    if (!target) {
      return {
        ok: false,
        world,
        shell,
        events: [],
        output: [
          { kind: "error", text: "fatal: pathspec required for git rm" },
        ],
        gitMutation: false,
      };
    }
    const nextShell = cloneShellState(shell);
    const key = pathToKey(normalizePath(nextShell.cwd, target));
    if (!(key in nextShell.files)) {
      return {
        ok: false,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "error",
            text: `fatal: pathspec '${target}' did not match any files`,
          },
        ],
        gitMutation: false,
      };
    }
    delete nextShell.files[key];
    if (key in nextShell.committedFiles) {
      nextShell.stagedFiles[key] = null;
    } else {
      delete nextShell.stagedFiles[key];
    }
    return {
      ok: true,
      world,
      shell: nextShell,
      events: [],
      output: [{ kind: "success", text: `rm '${key}'` }],
      gitMutation: false,
    };
  }

  if (sub === "stash") {
    const action = parsed.args[0] ?? "push";
    const nextShell = cloneShellState(shell);
    const branch =
      world.local.head.type === "branch" ? world.local.head.ref : "HEAD";

    if (action === "list") {
      if (nextShell.stashes.length === 0) {
        return {
          ok: true,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "note",
              text:
                locale === "zh"
                  ? "stash 栈为空（真实 git stash list 无输出）"
                  : "No stashes (real git stash list produces no output)",
            },
          ],
          gitMutation: false,
        };
      }
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: nextShell.stashes.map((s, idx) => ({
          kind: "git",
          text: `stash@{${idx}}: WIP on ${s.branch}: ${s.message}`,
        })),
        gitMutation: false,
      };
    }

    if (action === "pop" || action === "apply") {
      const top = nextShell.stashes[0];
      if (!top) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text:
                locale === "zh"
                  ? "error: 未发现贮藏条目。"
                  : "error: No stash entries found.",
            },
          ],
          gitMutation: false,
        };
      }
      if (top.baseFiles) {
        const mergedFiles = { ...nextShell.files };
        const allPaths = new Set([...Object.keys(top.baseFiles), ...Object.keys(top.files)]);
        for (const p of allPaths) {
          const baseVal = top.baseFiles[p];
          const stashVal = top.files[p];
          if (baseVal === stashVal) continue;
          if (stashVal === undefined) {
            delete mergedFiles[p];
          } else {
            mergedFiles[p] = stashVal;
          }
        }
        nextShell.files = mergedFiles;
      } else {
        nextShell.files = { ...top.files };
      }
      nextShell.stagedFiles = { ...nextShell.stagedFiles, ...top.stagedFiles };
      if (action === "pop") nextShell.stashes.shift();
      const statusHeader = executeCommand(world, "git status", locale).output;
      const statusBody = getConflictAwareStatusLines(world, nextShell, locale);
      const out: CommandOutputLine[] = [...statusHeader, ...statusBody];
      if (action === "pop") {
        out.push({
          kind: "git",
          text:
            locale === "zh"
              ? `丢弃了 refs/stash@{0} (${top.message})`
              : `Dropped refs/stash@{0} (${top.message})`,
        });
      }
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: out,
        gitMutation: false,
      };
    }

    if (action === "drop") {
      if (nextShell.stashes.length === 0) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text:
                locale === "zh"
                  ? "error: 未发现贮藏条目。"
                  : "error: No stash entries found.",
            },
          ],
          gitMutation: false,
        };
      }
      const dropped = nextShell.stashes.shift()!;
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: [
          {
            kind: "git",
            text:
              locale === "zh"
                ? `丢弃了 refs/stash@{0} (${dropped.message})`
                : `Dropped refs/stash@{0} (${dropped.message})`,
          },
        ],
        gitMutation: false,
      };
    }

    // Default: push
    const summary = getWorkingTreeSummary(nextShell);
    if (!summary.isDirty) {
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "git",
            text:
              locale === "zh"
                ? "没有要保存的本地修改"
                : "No local changes to save",
          },
        ],
        gitMutation: false,
      };
    }
    const msg =
      typeof parsed.flags["-m"] === "string"
        ? parsed.flags["-m"]
        : `${getHeadCommitId(world.local)} ${world.local.commits[getHeadCommitId(world.local)]?.message ?? "saved changes"}`;
    nextShell.stashes.unshift({
      id: Date.now(),
      message: msg,
      branch,
      files: { ...nextShell.files },
      baseFiles: { ...nextShell.committedFiles },
      stagedFiles: { ...nextShell.stagedFiles },
    });
    nextShell.files = { ...nextShell.committedFiles };
    nextShell.stagedFiles = {};
    return {
      ok: true,
      world,
      shell: nextShell,
      events: [],
      output: [
        {
          kind: "git",
          text:
            locale === "zh"
              ? `保存工作目录和索引状态 WIP on ${branch}: ${msg}`
              : `Saved working directory and index state WIP on ${branch}: ${msg}`,
        },
      ],
      gitMutation: false,
    };
  }

  if (sub === "reflog") {
    const out: CommandOutputLine[] = shell.reflog.slice(0, 18).map((r, i) => ({
      kind: "git",
      text: `${r.commitId.padEnd(5)} HEAD@{${i}}: ${r.action}: ${r.detail}`,
    }));
    return {
      ok: true,
      world,
      shell,
      events: [],
      output: out,
      gitMutation: false,
    };
  }

  if (sub === "config") {
    if (
      parsed.flags["--list"] ||
      parsed.flags["-l"] ||
      parsed.args.length === 0
    ) {
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: Object.entries(shell.gitConfig).map(([k, v]) => ({
          kind: "git",
          text: `${k}=${v}`,
        })),
        gitMutation: false,
      };
    }
    const key = parsed.args[0];
    const val = parsed.args[1];
    if (val === undefined) {
      const existing = shell.gitConfig[key];
      return {
        ok: existing !== undefined,
        world,
        shell,
        events: [],
        output: existing !== undefined ? [{ kind: "git", text: existing }] : [],
        gitMutation: false,
      };
    }
    const nextShell = cloneShellState(shell);
    nextShell.gitConfig[key] = val;
    return {
      ok: true,
      world,
      shell: nextShell,
      events: [],
      output: [
        {
          kind: "note",
          text:
            locale === "zh"
              ? `已设置 ${key} = ${val}（真实 git config 写入时无输出）`
              : `Set ${key} = ${val} (real git config produces no output)`,
        },
      ],
      gitMutation: false,
    };
  }

  return null;
}

function executeSingleStage(
  world: WorldState,
  shell: ShellState,
  stageRaw: string,
  stdin: string | null,
  ctx: ShellExecutionContext,
): StageResult {
  const expanded = expandEnvVars(
    expandAlias(stageRaw.trim(), shell.aliases),
    world,
    shell,
    ctx,
  );
  const parsed = parseCommand(expanded);
  if (!parsed) {
    return {
      ok: true,
      world,
      shell,
      events: [],
      output: [],
      gitMutation: false,
    };
  }

  const locale = ctx.locale;
  const prog = parsed.program;

  // 1. Git commands (working tree extensions + commit-tree sync + conflict resolution + core DAG engine)
  if (prog === "git") {
    const withSubcmd = (res: StageResult): StageResult =>
      (res.ok || res.shell.pendingOp) && !res.executedGitSubcmd && parsed.subcommand
        ? { ...res, executedGitSubcmd: parsed.subcommand }
        : res;

    const wtRes = handleWorkingTreeGit(world, shell, parsed, locale);
    if (wtRes) return withSubcmd(wtRes);

    if (parsed.subcommand === "commit") {
      return withSubcmd(handleTreeAwareCommit(world, shell, parsed, expanded, locale));
    }

    if (parsed.subcommand === "merge") {
      return withSubcmd(handleTreeAwareMerge(world, shell, parsed, expanded, locale));
    }

    const gitRes = executeCommand(world, expanded, locale);
    let nextShell = cloneShellState(shell);

    if (gitRes.ok && gitRes.isGitMutation) {
      const sub = parsed.subcommand;

      if (sub === "checkout" || sub === "switch") {
        const transitioned = applyCheckoutTreeTransition(
          world,
          gitRes.world,
          nextShell,
          locale,
        );
        if (!transitioned.ok) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [{ kind: "error", text: transitioned.error }],
            gitMutation: false,
          };
        }
        nextShell = transitioned.shell;
      } else if (sub === "reset") {
        nextShell = applyResetModeToShell(gitRes.world, nextShell, parsed);
        if (!parsed.flags["--hard"] && !parsed.flags["--soft"]) {
          const summary = getWorkingTreeSummary(nextShell);
          const changed = [
            ...summary.unstagedModified.map((f) => `M\t${f}`),
            ...summary.unstagedDeleted.map((f) => `D\t${f}`),
          ];
          if (changed.length > 0) {
            gitRes.output = [
              {
                kind: "git",
                text:
                  locale === "zh"
                    ? "重置后取消暂存的变更："
                    : "Unstaged changes after reset:",
              },
              ...changed.map((c) => ({ kind: "git" as const, text: c })),
            ];
          }
        }
      } else if (
        sub === "rebase" ||
        sub === "cherry-pick" ||
        sub === "revert" ||
        sub === "pull"
      ) {
        const nextTree = getHeadTree(gitRes.world);
        nextShell.files = { ...nextTree };
        for (const k of Object.keys(nextTree)) ensureParentDirs(nextShell, k);
        nextShell.committedFiles = { ...nextTree };
        nextShell.stagedFiles = {};
      }

      const newHead = getHeadCommitId(gitRes.world.local);
      nextShell.reflog.unshift({
        commitId: newHead,
        action: sub ?? "git",
        detail: expanded,
      });
      if (nextShell.reflog.length > 40) nextShell.reflog.length = 40;
    }

    return {
      ok: gitRes.ok,
      world: gitRes.world,
      shell: nextShell,
      events: gitRes.events,
      output: gitRes.output,
      gitMutation: gitRes.isGitMutation,
      executedGitSubcmd: gitRes.ok ? parsed.subcommand : undefined,
      systemAction: gitRes.systemAction,
      interactiveRebase: gitRes.interactiveRebase,
    };
  }

  // 2. Built-in GitAtlas workbench commands (help enhanced!)
  if (prog === "help") {
    const base = executeCommand(world, "help", locale);
    const extra: CommandOutputLine[] =
      locale === "zh"
        ? [
            { kind: "info", text: "── Shell 工具与文件操作 ──" },
            {
              kind: "git",
              text: "  ls [-la] / cd / pwd / tree / cat / head / tail / touch / mkdir / rm / cp / mv",
            },
            {
              kind: "git",
              text: '  nano <file> (内置编辑器) · echo "hi" > note.txt · grep / wc / find / sort',
            },
            {
              kind: "git",
              text: "  管道与串联: cmd1 && cmd2 · git log | grep C1 · alias / export / history / Ctrl+R",
            },
            {
              kind: "git",
              text: "  进阶 Git: git add / diff / restore / stash / show / reflog / remote -v / rev-parse",
            },
            { kind: "info", text: "── 终端彩蛋 & 玩具 ──" },
            {
              kind: "warning",
              text: "  neofetch · fortune | cowsay · figlet <字> · sl · matrix · ping origin · cal · coffee · sudo",
            },
          ]
        : [
            { kind: "info", text: "── Shell & Virtual Filesystem ──" },
            {
              kind: "git",
              text: "  ls [-la] / cd / pwd / tree / cat / head / tail / touch / mkdir / rm / cp / mv",
            },
            {
              kind: "git",
              text: '  nano <file> (inline editor) · echo "hi" > note.txt · grep / wc / find / sort',
            },
            {
              kind: "git",
              text: "  Operators: cmd1 && cmd2 · git log | grep C1 · alias / export / history / Ctrl+R",
            },
            {
              kind: "git",
              text: "  More Git: git add / diff / restore / stash / show / reflog / remote -v / rev-parse",
            },
            { kind: "info", text: "── Fun & Terminal Toys ──" },
            {
              kind: "warning",
              text: "  neofetch · fortune | cowsay · figlet <txt> · sl · matrix · ping origin · cal · coffee · sudo",
            },
          ];
    return {
      ok: true,
      world,
      shell,
      events: [],
      output: [...base.output, ...extra],
      gitMutation: false,
      systemAction: { type: "SHOW_HELP" },
    };
  }

  if (
    [
      "clear",
      "undo",
      "reset",
      "goal",
      "show",
      "hide",
      "levels",
      "next",
      "prev",
      "sandbox",
    ].includes(prog)
  ) {
    const sysRes = executeCommand(world, expanded, locale);
    return {
      ok: sysRes.ok,
      world: sysRes.world,
      shell,
      events: sysRes.events,
      output: sysRes.output,
      gitMutation: false,
      systemAction: sysRes.systemAction,
    };
  }

  // 3. Unix Filesystem & Shell Commands
  switch (prog) {
    case "pwd": {
      const rootPrefix = world.origin
        ? "/home/git-explorer/local"
        : "/home/git-explorer/repo";
      const display =
        shell.cwd === "/" ? rootPrefix : `${rootPrefix}${shell.cwd}`;
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [{ kind: "git", text: display }],
        gitMutation: false,
      };
    }

    case "cd": {
      const target = parsed.args[0] ?? "~";
      const nextPath = normalizePath(shell.cwd, target);
      if (!isDirectory(shell, world, nextPath)) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            { kind: "error", text: `cd: no such file or directory: ${target}` },
          ],
          gitMutation: false,
        };
      }
      const nextShell = cloneShellState(shell);
      nextShell.cwd = nextPath;
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: [],
        gitMutation: false,
      };
    }

    case "ls": {
      const showAll = Boolean(parsed.flags["-a"] || parsed.flags["--all"]);
      const longFmt = Boolean(parsed.flags["-l"]);
      const targetPath = parsed.args[0]
        ? normalizePath(shell.cwd, parsed.args[0])
        : shell.cwd;

      if (!isDirectory(shell, world, targetPath)) {
        if (fileExists(shell, world, targetPath)) {
          const content = readFile(shell, world, targetPath) ?? "";
          const name = pathToKey(targetPath);
          return {
            ok: true,
            world,
            shell,
            events: [],
            output: [
              {
                kind: "git",
                text: longFmt
                  ? `-rw-r--r--  1 explorer staff ${String(content.length).padStart(5)} Nov 29 09:00 ${name}`
                  : name,
              },
            ],
            gitMutation: false,
          };
        }
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text: `ls: ${parsed.args[0]}: No such file or directory`,
            },
          ],
          gitMutation: false,
        };
      }

      const entries = listDirectory(shell, world, targetPath, showAll);
      if (entries.length === 0) {
        return {
          ok: true,
          world,
          shell,
          events: [],
          output: longFmt ? [{ kind: "git", text: "total 0" }] : [],
          gitMutation: false,
        };
      }

      if (longFmt) {
        const totalBlocks = entries.reduce(
          (acc, e) => acc + Math.max(1, Math.ceil(e.size / 512)) * 8,
          0,
        );
        const lines: CommandOutputLine[] = [
          { kind: "git", text: `total ${totalBlocks}` },
          ...entries.map((e) => ({
            kind: (e.isDir ? "info" : "git") as "info" | "git",
            text: `${e.isDir ? "drwxr-xr-x" : "-rw-r--r--"}  1 explorer staff ${String(e.size).padStart(5)} Nov 29 09:00 ${e.name}${e.isDir ? "/" : ""}`,
          })),
        ];
        return {
          ok: true,
          world,
          shell,
          events: [],
          output: lines,
          gitMutation: false,
        };
      }

      const row = entries
        .map((e) => (e.isDir ? `${e.name}/` : e.name))
        .join("   ");
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [{ kind: "git", text: row }],
        gitMutation: false,
      };
    }

    case "tree": {
      const showAll = Boolean(parsed.flags["-a"]);
      const targetPath = parsed.args[0]
        ? normalizePath(shell.cwd, parsed.args[0])
        : shell.cwd;
      if (!isDirectory(shell, world, targetPath)) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text: `tree: '${parsed.args[0]}' is not a directory`,
            },
          ],
          gitMutation: false,
        };
      }
      const res = buildTreeLines(shell, world, targetPath, showAll);
      const output: CommandOutputLine[] = res.lines.map((l, idx) => ({
        kind: idx === 0 || l.endsWith("/") ? "info" : "git",
        text: l,
      }));
      output.push({
        kind: "hint",
        text: `${res.dirCount} directories, ${res.fileCount} files`,
      });
      return { ok: true, world, shell, events: [], output, gitMutation: false };
    }

    case "cat": {
      if (parsed.args.length === 0) {
        if (stdin !== null) {
          return {
            ok: true,
            world,
            shell,
            events: [],
            output: stdin.split("\n").map((t) => ({ kind: "git", text: t })),
            gitMutation: false,
          };
        }
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [{ kind: "error", text: "cat: missing file operand" }],
          gitMutation: false,
        };
      }
      const out: CommandOutputLine[] = [];
      for (const arg of parsed.args) {
        const abs = normalizePath(shell.cwd, arg);
        if (isDirectory(shell, world, abs)) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [{ kind: "error", text: `cat: ${arg}: Is a directory` }],
            gitMutation: false,
          };
        }
        const content = readFile(shell, world, abs);
        if (content === null) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [
              { kind: "error", text: `cat: ${arg}: No such file or directory` },
            ],
            gitMutation: false,
          };
        }
        for (const line of content.replace(/\n$/, "").split("\n")) {
          out.push({ kind: "git", text: line });
        }
      }
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: out,
        gitMutation: false,
      };
    }

    case "head":
    case "tail": {
      const nRaw = parsed.flags["-n"];
      const count =
        typeof nRaw === "string" && /^\d+$/.test(nRaw)
          ? Number.parseInt(nRaw, 10)
          : 10;
      let text = stdin;
      if (parsed.args[0]) {
        const abs = normalizePath(shell.cwd, parsed.args[0]);
        text = readFile(shell, world, abs);
        if (text === null) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [
              {
                kind: "error",
                text: `${prog}: ${parsed.args[0]}: No such file or directory`,
              },
            ],
            gitMutation: false,
          };
        }
      }
      if (text === null) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            { kind: "error", text: `${prog}: missing file or piped input` },
          ],
          gitMutation: false,
        };
      }
      const allLines = text.split("\n");
      const sliced =
        prog === "head" ? allLines.slice(0, count) : allLines.slice(-count);
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: sliced.map((l) => ({ kind: "git", text: l })),
        gitMutation: false,
      };
    }

    case "touch": {
      if (parsed.args.length === 0) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [{ kind: "error", text: "touch: missing file operand" }],
          gitMutation: false,
        };
      }
      const nextShell = cloneShellState(shell);
      for (const arg of parsed.args) {
        const abs = normalizePath(nextShell.cwd, arg);
        const key = pathToKey(abs);
        if (!key || key.startsWith(".git")) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [
              {
                kind: "error",
                text: `touch: cannot modify protected path '${arg}'`,
              },
            ],
            gitMutation: false,
          };
        }
        ensureParentDirs(nextShell, key);
        if (!(key in nextShell.files)) {
          nextShell.files[key] = "";
        }
      }
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: [],
        gitMutation: false,
      };
    }

    case "mkdir": {
      if (parsed.args.length === 0) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [{ kind: "error", text: "mkdir: missing operand" }],
          gitMutation: false,
        };
      }
      const nextShell = cloneShellState(shell);
      for (const arg of parsed.args) {
        const abs = normalizePath(nextShell.cwd, arg);
        const key = pathToKey(abs);
        if (!key || key.startsWith(".git")) continue;
        ensureParentDirs(nextShell, `${key}/_`);
      }
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: [],
        gitMutation: false,
      };
    }

    case "rm": {
      if (parsed.args.length === 0) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [{ kind: "error", text: "rm: missing operand" }],
          gitMutation: false,
        };
      }
      // Classic rm -rf / Easter egg!
      if (parsed.args.some((a) => a === "/" || a === "/*" || a === "~")) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text: "rm: it is dangerous to operate recursively on '/'",
            },
            {
              kind: "note",
              text:
                locale === "zh"
                  ? "安全气囊已拦截 `rm -rf /` —— 你的 Git 笔记本和提交历史完好无损。"
                  : "Airbag deployed! Blocked `rm -rf /` — your Git notebook is safe.",
            },
          ],
          gitMutation: false,
        };
      }
      const recursive = Boolean(parsed.flags["-r"] || parsed.flags["-R"]);
      const force = Boolean(parsed.flags["-f"]);
      const nextShell = cloneShellState(shell);

      for (const arg of parsed.args) {
        const abs = normalizePath(nextShell.cwd, arg);
        const key = pathToKey(abs);
        if (key.startsWith(".git")) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [
              {
                kind: "error",
                text: `rm: refusing to destroy .git metadata ('${arg}')`,
              },
            ],
            gitMutation: false,
          };
        }
        if (key in nextShell.files) {
          delete nextShell.files[key];
        } else if (isDirectory(nextShell, world, abs)) {
          if (!recursive) {
            return {
              ok: false,
              world,
              shell,
              events: [],
              output: [
                {
                  kind: "error",
                  text: `rm: cannot remove '${arg}': Is a directory`,
                },
              ],
              gitMutation: false,
            };
          }
          const prefix = `${key}/`;
          for (const fk of Object.keys(nextShell.files)) {
            if (fk.startsWith(prefix)) delete nextShell.files[fk];
          }
          nextShell.dirs = nextShell.dirs.filter(
            (d) => d !== key && !d.startsWith(prefix),
          );
        } else if (!force) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [
              { kind: "error", text: `rm: ${arg}: No such file or directory` },
            ],
            gitMutation: false,
          };
        }
      }
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: [],
        gitMutation: false,
      };
    }

    case "cp":
    case "mv": {
      if (parsed.args.length < 2) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text: `${prog}: missing destination file operand`,
            },
          ],
          gitMutation: false,
        };
      }
      const srcAbs = normalizePath(shell.cwd, parsed.args[0]);
      const srcKey = pathToKey(srcAbs);
      const srcContent = readFile(shell, world, srcAbs);
      if (srcContent === null) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text: `${prog}: cannot stat '${parsed.args[0]}': No such file or directory`,
            },
          ],
          gitMutation: false,
        };
      }
      let dstAbs = normalizePath(shell.cwd, parsed.args[1]);
      if (isDirectory(shell, world, dstAbs)) {
        const baseName = srcKey.split("/").pop()!;
        dstAbs = dstAbs === "/" ? `/${baseName}` : `${dstAbs}/${baseName}`;
      }
      const dstKey = pathToKey(dstAbs);
      if (!dstKey || dstKey.startsWith(".git")) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text: `${prog}: cannot write to protected path '${parsed.args[1]}'`,
            },
          ],
          gitMutation: false,
        };
      }
      const nextShell = cloneShellState(shell);
      ensureParentDirs(nextShell, dstKey);
      nextShell.files[dstKey] = srcContent;
      if (prog === "mv" && srcKey in nextShell.files) {
        delete nextShell.files[srcKey];
      }
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: [],
        gitMutation: false,
      };
    }

    case "find": {
      const startAbs =
        parsed.args[0] && !parsed.args[0].startsWith("-")
          ? normalizePath(shell.cwd, parsed.args[0])
          : shell.cwd;
      const prefix = startAbs === "/" ? "" : `${pathToKey(startAbs)}/`;
      const allFiles = Object.keys(getAllReadableFiles(shell, world)).filter(
        (k) =>
          !k.startsWith(".git/") && (prefix === "" || k.startsWith(prefix)),
      );
      const allDirs = Array.from(getAllDirs(shell, world)).filter(
        (d) => !d.startsWith(".git") && (prefix === "" || d.startsWith(prefix)),
      );
      const nameFilter =
        typeof parsed.flags["-name"] === "string"
          ? parsed.flags["-name"]
          : null;
      const items = [
        ...allDirs.map((d) => `./${d}`),
        ...allFiles.map((f) => `./${f}`),
      ].sort();
      const filtered = nameFilter
        ? items.filter((it) => {
            const re = new RegExp(
              "^" +
                nameFilter
                  .replace(/[.+^${}()|[\]\\]/g, "\\$&")
                  .replace(/\*/g, ".*") +
                "$",
              "i",
            );
            return re.test(it.split("/").pop() ?? it);
          })
        : items;
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: filtered.map((t) => ({ kind: "git", text: t })),
        gitMutation: false,
      };
    }

    case "grep": {
      const pattern = parsed.args[0];
      if (!pattern) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text: "usage: grep [-i] [-v] [-n] <pattern> [file]",
            },
          ],
          gitMutation: false,
        };
      }
      const ignoreCase = Boolean(parsed.flags["-i"]);
      const invert = Boolean(parsed.flags["-v"]);
      const lineNums = Boolean(parsed.flags["-n"]);
      const re = new RegExp(
        pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        ignoreCase ? "i" : "",
      );

      const matches: CommandOutputLine[] = [];
      if (parsed.args[1]) {
        const abs = normalizePath(shell.cwd, parsed.args[1]);
        const text = readFile(shell, world, abs);
        if (text === null) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [
              {
                kind: "error",
                text: `grep: ${parsed.args[1]}: No such file or directory`,
              },
            ],
            gitMutation: false,
          };
        }
        text.split("\n").forEach((line, idx) => {
          const hit = re.test(line);
          if (invert ? !hit : hit) {
            matches.push({
              kind: "success",
              text: lineNums ? `${idx + 1}:${line}` : line,
            });
          }
        });
      } else if (stdin !== null) {
        stdin.split("\n").forEach((line, idx) => {
          const hit = re.test(line);
          if (invert ? !hit : hit) {
            matches.push({
              kind: "success",
              text: lineNums ? `${idx + 1}:${line}` : line,
            });
          }
        });
      } else {
        // Search across all working tree files
        for (const [fk, content] of Object.entries(shell.files)) {
          content.split("\n").forEach((line, idx) => {
            const hit = re.test(line);
            if (invert ? !hit : hit) {
              matches.push({
                kind: "git",
                text: lineNums ? `${fk}:${idx + 1}:${line}` : `${fk}:${line}`,
              });
            }
          });
        }
      }
      return {
        ok: matches.length > 0,
        world,
        shell,
        events: [],
        output: matches,
        gitMutation: false,
      };
    }

    case "wc": {
      let text = stdin;
      let label = "";
      if (parsed.args[0]) {
        const abs = normalizePath(shell.cwd, parsed.args[0]);
        text = readFile(shell, world, abs);
        label = ` ${parsed.args[0]}`;
        if (text === null) {
          return {
            ok: false,
            world,
            shell,
            events: [],
            output: [
              {
                kind: "error",
                text: `wc: ${parsed.args[0]}: No such file or directory`,
              },
            ],
            gitMutation: false,
          };
        }
      }
      const safe = text ?? "";
      const lines = safe === "" ? 0 : safe.split("\n").length;
      const words = safe.trim() ? safe.trim().split(/\s+/).length : 0;
      const chars = safe.length;
      const fmtNum = (n: number) => String(n).padStart(8);
      const out = parsed.flags["-l"]
        ? `${fmtNum(lines)}${label}`
        : parsed.flags["-w"]
          ? `${fmtNum(words)}${label}`
          : parsed.flags["-c"]
            ? `${fmtNum(chars)}${label}`
            : `${fmtNum(lines)}${fmtNum(words)}${fmtNum(chars)}${label}`;
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [{ kind: "git", text: out }],
        gitMutation: false,
      };
    }

    case "sort":
    case "uniq":
    case "rev": {
      let text = stdin;
      if (parsed.args[0]) {
        text = readFile(shell, world, normalizePath(shell.cwd, parsed.args[0]));
      }
      const lines = (text ?? "").split("\n");
      let processed = lines;
      if (prog === "sort") {
        processed = [...lines].sort((a, b) => a.localeCompare(b));
        if (parsed.flags["-r"]) processed.reverse();
      } else if (prog === "uniq") {
        processed = lines.filter((l, i) => i === 0 || l !== lines[i - 1]);
      } else if (prog === "rev") {
        processed = lines.map((l) => [...l].reverse().join(""));
      }
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: processed.map((t) => ({ kind: "git", text: t })),
        gitMutation: false,
      };
    }

    case "echo": {
      const text = parsed.args.join(" ");
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [{ kind: "git", text }],
        gitMutation: false,
      };
    }

    case "env": {
      const headId = getHeadCommitId(world.local);
      const branch =
        world.local.head.type === "branch"
          ? world.local.head.ref
          : `detached:${headId}`;
      const entries: Record<string, string> = {
        ...shell.env,
        BRANCH: branch,
        HEAD: headId,
        LEVEL: ctx.activeLevelId ?? "sandbox",
        STEPS: String(ctx.stepCount),
      };
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: Object.entries(entries).map(([k, v]) => ({
          kind: "git",
          text: `${k}=${v}`,
        })),
        gitMutation: false,
      };
    }

    case "export": {
      const assign = parsed.args[0];
      if (!assign || !assign.includes("=")) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [{ kind: "error", text: "usage: export KEY=VALUE" }],
          gitMutation: false,
        };
      }
      const eq = assign.indexOf("=");
      const k = assign.slice(0, eq).trim();
      const v = assign.slice(eq + 1);
      const nextShell = cloneShellState(shell);
      nextShell.env[k] = v;
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: [
          {
            kind: "note",
            text:
              locale === "zh"
                ? `已导出环境变量 ${k}=${v}（真实 shell 此操作无输出）`
                : `Exported ${k}=${v} (real shell produces no output)`,
          },
        ],
        gitMutation: false,
      };
    }

    case "alias": {
      if (parsed.args.length === 0) {
        return {
          ok: true,
          world,
          shell,
          events: [],
          output: Object.entries(shell.aliases).map(([k, v]) => ({
            kind: "git",
            text: `${k}='${v}'`,
          })),
          gitMutation: false,
        };
      }
      const expr = parsed.args.join(" ");
      const eq = expr.indexOf("=");
      if (eq === -1) {
        const found = shell.aliases[expr];
        return {
          ok: Boolean(found),
          world,
          shell,
          events: [],
          output: [
            found
              ? { kind: "git", text: `${expr}='${found}'` }
              : { kind: "error", text: `alias: ${expr}: not found` },
          ],
          gitMutation: false,
        };
      }
      const k = expr.slice(0, eq).trim();
      const v = expr.slice(eq + 1).replace(/^['"]|['"]$/g, "");
      const nextShell = cloneShellState(shell);
      nextShell.aliases[k] = v;
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: [
          {
            kind: "note",
            text:
              locale === "zh"
                ? `已定义别名 ${k}='${v}'（真实 shell 此操作无输出）`
                : `Defined alias ${k}='${v}' (real shell produces no output)`,
          },
        ],
        gitMutation: false,
      };
    }

    case "unalias": {
      const k = parsed.args[0];
      if (!k || !(k in shell.aliases)) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            { kind: "error", text: `unalias: no such alias: ${k ?? ""}` },
          ],
          gitMutation: false,
        };
      }
      const nextShell = cloneShellState(shell);
      delete nextShell.aliases[k];
      return {
        ok: true,
        world,
        shell: nextShell,
        events: [],
        output: [],
        gitMutation: false,
      };
    }

    case "history": {
      const items = ctx.commandHistory.slice(-30);
      const offset = Math.max(0, ctx.commandHistory.length - items.length);
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: items.map((cmd, idx) => ({
          kind: "git",
          text: `${String(offset + idx + 1).padStart(4)}  ${cmd}`,
        })),
        gitMutation: false,
      };
    }

    case "which": {
      const target = parsed.args[0];
      if (!target) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [],
          gitMutation: false,
        };
      }
      if (target in shell.aliases) {
        return {
          ok: true,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "info",
              text: `${target}: aliased to ${shell.aliases[target]}`,
            },
          ],
          gitMutation: false,
        };
      }
      const known = new Set<string>([
        "git",
        ...SYSTEM_COMMANDS,
        ...UNIX_COMMANDS,
        ...FUN_COMMANDS,
      ]);
      if (known.has(target)) {
        return {
          ok: true,
          world,
          shell,
          events: [],
          output: [{ kind: "git", text: `/usr/local/bin/${target}` }],
          gitMutation: false,
        };
      }
      return {
        ok: false,
        world,
        shell,
        events: [],
        output: [{ kind: "error", text: `${target} not found` }],
        gitMutation: false,
      };
    }

    case "man": {
      const topic = parsed.args[0];
      const docs: Record<string, string[]> = {
        git: [
          "GIT(1)                    GitAtlas Manual                    GIT(1)",
          "NAME: git - interactive visual distributed version control",
          `SUBCOMMANDS: ${GIT_SUBCOMMANDS.join(", ")}`,
          "TIP: Try `git log --graph --oneline --all`, `git show HEAD`, `cat .git/HEAD`.",
        ],
        nano: [
          "NANO(1)                   GitAtlas Manual                   NANO(1)",
          "NAME: nano - inline terminal text editor for the virtual workspace",
          "USAGE: nano <filename>   (Ctrl+S to save, Ctrl+X or Esc to exit)",
        ],
        matrix: [
          "MATRIX(6)                 GitAtlas Manual                 MATRIX(6)",
          "NAME: matrix - enter the Matrix digital rain inside the terminal",
          "KEYS: Press q, Esc, or Ctrl+C to return to zsh.",
        ],
      };
      const entry = topic ? docs[topic] : undefined;
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: (
          entry ?? [
            `Manual for '${topic ?? "gitatlas"}':`,
            locale === "zh"
              ? "输入 `help` 查看所有 Git、Shell 文件操作与趣味彩蛋命令。"
              : "Type `help` to see all Git, Unix shell, and playful terminal commands.",
          ]
        ).map((text, i) => ({ kind: i === 0 ? "warning" : "git", text })),
        gitMutation: false,
      };
    }

    case "whoami":
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [{ kind: "git", text: shell.env.USER ?? "git-explorer" }],
        gitMutation: false,
      };

    case "hostname":
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [{ kind: "git", text: "gitatlas-workbench.local" }],
        gitMutation: false,
      };

    case "uname": {
      const all = Boolean(parsed.flags["-a"]);
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "git",
            text: all
              ? "Linux gitatlas-workbench 6.6.0-gitatlas #1 SMP arm64 GNU/Linux"
              : "Linux",
          },
        ],
        gitMutation: false,
      };
    }

    case "date": {
      const now = new Date();
      const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const months = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
      const pad2 = (n: number) => String(n).padStart(2, "0");
      const posixDate = `${days[now.getDay()]} ${months[now.getMonth()]} ${String(now.getDate()).padStart(2, " ")} ${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())} CST ${now.getFullYear()}`;
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [{ kind: "git", text: posixDate }],
        gitMutation: false,
      };
    }

    case "uptime": {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const secs = Math.max(
        1,
        Math.floor((Date.now() - shell.bootTime) / 1000),
      );
      const m = Math.floor(secs / 60);
      const upPart = m > 0 ? `${m} mins` : `${secs} secs`;
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "git",
            text: ` ${hh}:${mm}  up ${upPart}, 1 user, load averages: 0.12 0.08 0.04`,
          },
        ],
        gitMutation: false,
      };
    }

    case "cal":
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: formatCalendar(),
        gitMutation: false,
      };

    case "calc":
    case "expr": {
      const exprText = parsed.args.join(" ");
      const val = safeEvalMath(exprText);
      if (val === null) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text: `${prog}: invalid expression '${exprText}' (try: calc (2+3)*8)`,
            },
          ],
          gitMutation: false,
        };
      }
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [{ kind: "success", text: String(val) }],
        gitMutation: false,
      };
    }

    // 4. Playful & Interactive Terminal Toys
    case "neofetch":
    case "fastfetch":
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: formatNeofetch(world, shell, ctx),
        gitMutation: false,
      };

    case "fortune": {
      const list = locale === "zh" ? FORTUNES_ZH : FORTUNES_EN;
      const pick = list[Math.floor(Math.random() * list.length)];
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [{ kind: "warning", text: pick }],
        gitMutation: false,
      };
    }

    case "cowsay": {
      const msg =
        parsed.args.length > 0 ? parsed.args.join(" ") : (stdin ?? "");
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: formatCowsay(msg),
        gitMutation: false,
      };
    }

    case "figlet":
    case "banner": {
      const msg =
        parsed.args.length > 0 ? parsed.args.join(" ") : (stdin ?? "GITATLAS");
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: formatFiglet(msg),
        gitMutation: false,
      };
    }

    case "coffee":
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [
          { kind: "hint", text: "      ( (" },
          { kind: "hint", text: "       ) )" },
          { kind: "warning", text: "    ........" },
          { kind: "warning", text: "    |      |]" },
          { kind: "warning", text: "    \\      /" },
          { kind: "warning", text: "     `----'" },
          {
            kind: "success",
            text:
              locale === "zh"
                ? "☕ 一杯热咖啡已送达！继续攻克下一道 Git 关卡吧。"
                : "☕ Fresh coffee served! Ready for the next Git challenge.",
          },
        ],
        gitMutation: false,
      };

    case "ping": {
      const host = parsed.args[0] ?? "origin";
      const isOrigin = host === "origin" || host === "origin.git";
      if (isOrigin && !world.origin) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "error",
              text: `ping: cannot resolve ${host}: Unknown host`,
            },
            {
              kind: "note",
              text:
                locale === "zh"
                  ? "尚未建立远程仓库 origin（可先运行 `git clone`）"
                  : "Remote origin not configured yet (try `git clone` first)",
            },
          ],
          gitMutation: false,
        };
      }
      const ip = isOrigin ? "10.42.0.1" : "127.0.0.1";
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [
          { kind: "git", text: `PING ${host} (${ip}): 56 data bytes` },
          {
            kind: "git",
            text: `64 bytes from ${ip}: icmp_seq=0 ttl=64 time=0.420 ms`,
          },
          {
            kind: "git",
            text: `64 bytes from ${ip}: icmp_seq=1 ttl=64 time=0.380 ms`,
          },
          {
            kind: "git",
            text: `64 bytes from ${ip}: icmp_seq=2 ttl=64 time=0.410 ms`,
          },
          { kind: "git", text: "" },
          { kind: "git", text: `--- ${host} ping statistics ---` },
          {
            kind: "git",
            text: "3 packets transmitted, 3 packets received, 0.0% packet loss",
          },
          {
            kind: "git",
            text: "round-trip min/avg/max/stddev = 0.380/0.403/0.420/0.017 ms",
          },
        ],
        gitMutation: false,
      };
    }

    case "curl": {
      const url = parsed.args[0] ?? "https://gitatlas.dev/api/status";
      if (url.includes("wttr")) {
        return {
          ok: true,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "warning",
              text: "   \\  /    GitAtlas Desk Weather: Sunny & Warm Paper",
            },
            {
              kind: "warning",
              text: ' _ /"".-.  22°C · Wind 4 km/h · Merge Conflict Risk: 0%',
            },
            { kind: "info", text: "   \\_(   )." },
          ],
          gitMutation: false,
        };
      }
      const includeHeaders = Boolean(parsed.flags["-i"] || parsed.flags["-I"] || parsed.flags["--head"]);
      const headOnly = Boolean(parsed.flags["-I"] || parsed.flags["--head"]);
      const bodyJson = JSON.stringify(
        {
          service: "GitAtlas",
          branch:
            world.local.head.type === "branch"
              ? world.local.head.ref
              : "detached",
          commits: Object.keys(world.local.commits).length,
          status: "ready",
        },
        null,
        2,
      );
      const out: CommandOutputLine[] = [];
      if (includeHeaders) {
        out.push({ kind: "git", text: "HTTP/2 200" });
        out.push({ kind: "git", text: "content-type: application/json; charset=utf-8" });
        out.push({ kind: "git", text: `x-request-url: ${url}` });
        if (!headOnly) out.push({ kind: "git", text: "" });
      }
      if (!headOnly) {
        for (const line of bodyJson.split("\n")) {
          out.push({ kind: "git", text: line });
        }
      }
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: out,
        gitMutation: false,
      };
    }

    case "sudo": {
      const subRaw = parsed.args.join(" ").trim();
      if (!subRaw) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [{ kind: "error", text: "usage: sudo <command>" }],
          gitMutation: false,
        };
      }
      if (subRaw.toLowerCase().includes("sandwich")) {
        return {
          ok: true,
          world,
          shell,
          events: [],
          output: [
            {
              kind: "success",
              text:
                locale === "zh"
                  ? "🥪 好的，这就为你做一个三明治！（xkcd #149）"
                  : "🥪 Okay. Making you a sandwich! (xkcd #149)",
            },
          ],
          gitMutation: false,
        };
      }
      return executeSingleStage(world, shell, subRaw, stdin, ctx);
    }

    case "nano":
    case "vim":
    case "vi": {
      const target = parsed.args[0] ?? "README.md";
      const abs = normalizePath(shell.cwd, target);
      const key = pathToKey(abs);
      if (!key) {
        return {
          ok: false,
          world,
          shell,
          events: [],
          output: [
            { kind: "error", text: `${prog}: cannot edit directory '/'` },
          ],
          gitMutation: false,
        };
      }
      const isReadOnly = key.startsWith(".git");
      const existing = readFile(shell, world, abs) ?? "";
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "info",
            text:
              locale === "zh"
                ? `已打开内置编辑器: ${key}${isReadOnly ? "（只读）" : ""}（Ctrl+S 保存 · Esc/Ctrl+X 退出）`
                : `Opened inline editor: ${key}${isReadOnly ? " (read-only)" : ""} (Ctrl+S save · Esc/Ctrl+X exit)`,
          },
        ],
        gitMutation: false,
        systemAction: {
          type: "OPEN_EDITOR",
          filePath: key,
          initialContent: existing,
          readOnly: isReadOnly,
        },
      };
    }

    case "matrix":
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "success",
            text:
              locale === "zh"
                ? "进入矩阵数字雨模式（按 q / Esc / Ctrl+C 退出）…"
                : "Entering the Matrix (press q / Esc / Ctrl+C to exit)…",
          },
        ],
        gitMutation: false,
        systemAction: { type: "RUN_MATRIX" },
      };

    case "sl":
      return {
        ok: true,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "warning",
            text:
              locale === "zh"
                ? "🚂 呜呜——！你是不是把 `ls` 打成 `sl` 了？蒸汽机车呼啸而过！"
                : "🚂 Choo choo! Typo `sl` instead of `ls` — steam locomotive passing through!",
          },
        ],
        gitMutation: false,
        systemAction: { type: "RUN_SL" },
      };

    default:
      return {
        ok: false,
        world,
        shell,
        events: [],
        output: [
          {
            kind: "error",
            text: `zsh: command not found: ${prog}`,
          },
          {
            kind: "note",
            text:
              locale === "zh"
                ? "输入 `help` 查看所有 Git、Shell 工具与终端彩蛋（如 ls / tree / nano / neofetch / matrix）。"
                : "Type `help` to list Git, Unix shell, and fun terminal commands (ls, tree, nano, neofetch, matrix).",
          },
        ],
        gitMutation: false,
      };
  }
}

/**
 * Full shell execution entry point: supports history expansion (!! / !n),
 * command chaining (&& / ;), piping (|), output redirection (> / >>),
 * environment variables ($VAR), aliases, working tree Git, Unix tools, and interactive toys.
 */
export function executeShellLine(
  world: WorldState,
  shell: ShellState,
  rawInput: string,
  ctx: ShellExecutionContext,
): ShellExecutionResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: true,
      world,
      shell,
      events: [],
      output: [],
      gitMutationCount: 0,
      executedGitSubcommands: [],
    };
  }

  const bang = expandHistoryBang(trimmed, ctx.commandHistory);
  if (bang.error) {
    const nextShell = cloneShellState(shell);
    nextShell.lastExitCode = 1;
    return {
      ok: false,
      world,
      shell: nextShell,
      events: [],
      output: [{ kind: "error", text: bang.error }],
      gitMutationCount: 0,
      executedGitSubcommands: [],
    };
  }

  const segments = splitChainedCommands(bang.expanded);
  let curWorld = world;
  let curShell = cloneShellState(shell);
  const allEvents: AnimationEvent[] = [];
  const allOutput: CommandOutputLine[] = [];
  let gitMutationCount = 0;
  const executedGitSubcommands: string[] = [];
  let lastOk = true;
  let systemAction: SystemAction | undefined;
  let interactiveRebase: InteractiveRebaseRequest | undefined;

  for (const seg of segments) {
    if (seg.op === "&&" && !lastOk) break;

    const stages = splitPipeline(seg.raw);
    let stdin: string | null = null;
    let stageOutput: CommandOutputLine[] = [];

    for (let sIdx = 0; sIdx < stages.length; sIdx++) {
      const { command, redirect } = extractRedirection(stages[sIdx]);
      const res = executeSingleStage(curWorld, curShell, command, stdin, ctx);

      curWorld = res.world;
      curShell = res.shell;
      lastOk = res.ok;
      curShell.lastExitCode = res.ok ? 0 : 1;

      if (res.events.length > 0) allEvents.push(...res.events);
      if (res.gitMutation) gitMutationCount += 1;
      if (res.executedGitSubcmd)
        executedGitSubcommands.push(res.executedGitSubcmd);
      if (res.systemAction) systemAction = res.systemAction;
      if (res.interactiveRebase) interactiveRebase = res.interactiveRebase;

      const stdoutLines = res.output.filter((l) => l.kind !== "note");
      if (redirect && res.ok) {
        const abs = normalizePath(curShell.cwd, redirect.target);
        const key = pathToKey(abs);
        if (!key || key.startsWith(".git")) {
          stageOutput = [
            {
              kind: "error",
              text: `zsh: permission denied: ${redirect.target}`,
            },
          ];
          lastOk = false;
          curShell.lastExitCode = 1;
          break;
        }
        const textBody = stdoutLines.map((l) => l.text).join("\n");
        ensureParentDirs(curShell, key);
        if (
          redirect.mode === "append" &&
          key in curShell.files &&
          curShell.files[key].length > 0
        ) {
          curShell.files[key] = `${curShell.files[key]}\n${textBody}`;
        } else {
          curShell.files[key] = textBody;
        }
        stageOutput = [];
        stdin = "";
      } else {
        stageOutput = res.output;
        stdin = stdoutLines.map((l) => l.text).join("\n");
      }

      if (!res.ok) break;
    }

    allOutput.push(...stageOutput);
    if (interactiveRebase) break;
  }

  return {
    ok: lastOk,
    world: curWorld,
    shell: curShell,
    events: allEvents,
    output: allOutput,
    gitMutationCount,
    executedGitSubcommands,
    systemAction,
    interactiveRebase,
  };
}
