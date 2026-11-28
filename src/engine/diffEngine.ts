import type { CommandOutputLine, CommitFileChange } from './types';

export interface DiffOp {
  type: 'equal' | 'delete' | 'insert';
  line: string;
}

/**
 * Computes an exact LCS-based line-level diff between two arrays of lines.
 * Clean, deterministic, and fast for interactive workspace files.
 */
export function diffLines(oldLines: string[], newLines: string[]): DiffOp[] {
  const m = oldLines.length;
  const n = newLines.length;

  // Trim common prefix and suffix for O(1) fast path on small edits
  let prefix = 0;
  while (prefix < m && prefix < n && oldLines[prefix] === newLines[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < m - prefix &&
    suffix < n - prefix &&
    oldLines[m - 1 - suffix] === newLines[n - 1 - suffix]
  ) {
    suffix += 1;
  }

  const a = oldLines.slice(prefix, m - suffix);
  const b = newLines.slice(prefix, n - suffix);
  const ma = a.length;
  const nb = b.length;

  const ops: DiffOp[] = [];
  for (let i = 0; i < prefix; i++) {
    ops.push({ type: 'equal', line: oldLines[i] });
  }

  if (ma === 0) {
    for (const line of b) ops.push({ type: 'insert', line });
  } else if (nb === 0) {
    for (const line of a) ops.push({ type: 'delete', line });
  } else {
    // DP LCS table for the differing middle window
    const dp: number[][] = Array.from({ length: ma + 1 }, () => new Array<number>(nb + 1).fill(0));
    for (let i = ma - 1; i >= 0; i--) {
      for (let j = nb - 1; j >= 0; j--) {
        if (a[i] === b[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < ma && j < nb) {
      if (a[i] === b[j]) {
        ops.push({ type: 'equal', line: a[i] });
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: 'delete', line: a[i] });
        i += 1;
      } else {
        ops.push({ type: 'insert', line: b[j] });
        j += 1;
      }
    }
    while (i < ma) {
      ops.push({ type: 'delete', line: a[i] });
      i += 1;
    }
    while (j < nb) {
      ops.push({ type: 'insert', line: b[j] });
      j += 1;
    }
  }

  for (let i = m - suffix; i < m; i++) {
    ops.push({ type: 'equal', line: oldLines[i] });
  }

  return ops;
}

function splitContentLines(text: string): string[] {
  if (text === '') return [];
  return text.replace(/\n$/, '').split('\n');
}

function shortBlobHash(content: string | undefined): string {
  if (content === undefined) return '0000000';
  let h = 2166136261;
  for (let i = 0; i < content.length; i++) {
    h ^= content.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(7, '0').slice(0, 7);
}

/** Formats a real unified diff with context hunks (@@ -a,b +c,d @@) */
export function formatUnifiedDiff(
  filePath: string,
  oldText: string | undefined,
  newText: string | undefined,
  contextLines = 3
): CommandOutputLine[] {
  if (oldText === newText) return [];

  const oldHash = shortBlobHash(oldText);
  const newHash = shortBlobHash(newText);

  const out: CommandOutputLine[] = [
    { kind: 'info', text: `diff --git a/${filePath} b/${filePath}` },
  ];

  if (oldText === undefined) {
    const newLines = splitContentLines(newText ?? '');
    out.push({ kind: 'info', text: 'new file mode 100644' });
    out.push({ kind: 'info', text: `index 0000000..${newHash}` });
    out.push({ kind: 'info', text: '--- /dev/null' });
    out.push({ kind: 'info', text: `+++ b/${filePath}` });
    if (newLines.length > 0) {
      out.push({ kind: 'info', text: `@@ -0,0 +1,${newLines.length} @@` });
      for (const line of newLines) out.push({ kind: 'success', text: `+${line}` });
    }
    return out;
  }

  if (newText === undefined) {
    const oldLines = splitContentLines(oldText);
    out.push({ kind: 'info', text: 'deleted file mode 100644' });
    out.push({ kind: 'info', text: `index ${oldHash}..0000000` });
    out.push({ kind: 'info', text: `--- a/${filePath}` });
    out.push({ kind: 'info', text: '+++ /dev/null' });
    if (oldLines.length > 0) {
      out.push({ kind: 'info', text: `@@ -1,${oldLines.length} +0,0 @@` });
      for (const line of oldLines) out.push({ kind: 'error', text: `-${line}` });
    }
    return out;
  }

  const oldLines = splitContentLines(oldText);
  const newLines = splitContentLines(newText);
  const ops = diffLines(oldLines, newLines);

  if (!ops.some((op) => op.type !== 'equal')) return [];

  out.push({ kind: 'info', text: `index ${oldHash}..${newHash} 100644` });
  out.push({ kind: 'info', text: `--- a/${filePath}` });
  out.push({ kind: 'info', text: `+++ b/${filePath}` });

  // Group changed ops into hunks with contextLines surrounding lines
  const changedIndices: number[] = [];
  ops.forEach((op, idx) => {
    if (op.type !== 'equal') changedIndices.push(idx);
  });

  const ranges: Array<[number, number]> = [];
  for (const idx of changedIndices) {
    const start = Math.max(0, idx - contextLines);
    const end = Math.min(ops.length - 1, idx + contextLines);
    const prev = ranges[ranges.length - 1];
    if (prev && start <= prev[1] + 1) {
      prev[1] = Math.max(prev[1], end);
    } else {
      ranges.push([start, end]);
    }
  }

  for (const [start, end] of ranges) {
    let oldLineNum = 1;
    let newLineNum = 1;
    for (let k = 0; k < start; k++) {
      if (ops[k].type !== 'insert') oldLineNum += 1;
      if (ops[k].type !== 'delete') newLineNum += 1;
    }

    let oldCount = 0;
    let newCount = 0;
    const body: CommandOutputLine[] = [];
    for (let k = start; k <= end; k++) {
      const op = ops[k];
      if (op.type === 'equal') {
        oldCount += 1;
        newCount += 1;
        body.push({ kind: 'git', text: ` ${op.line}` });
      } else if (op.type === 'delete') {
        oldCount += 1;
        body.push({ kind: 'error', text: `-${op.line}` });
      } else {
        newCount += 1;
        body.push({ kind: 'success', text: `+${op.line}` });
      }
    }

    out.push({
      kind: 'info',
      text: `@@ -${oldLineNum},${oldCount} +${newLineNum},${newCount} @@`,
    });
    out.push(...body);
  }

  return out;
}

/** Summarizes file-level changes between two commit trees for the Node Inspector and git show */
export function computeTreeDiffSummary(
  parentTree: Record<string, string> | undefined,
  commitTree: Record<string, string> | undefined
): CommitFileChange[] {
  if (!commitTree) return [];
  const base = parentTree ?? {};
  const keys = Array.from(new Set([...Object.keys(base), ...Object.keys(commitTree)])).sort();
  const changes: CommitFileChange[] = [];

  for (const path of keys) {
    const a = base[path];
    const b = commitTree[path];
    if (a === b) continue;

    if (a === undefined && b !== undefined) {
      changes.push({
        path,
        status: 'added',
        additions: splitContentLines(b).length,
        deletions: 0,
      });
    } else if (a !== undefined && b === undefined) {
      changes.push({
        path,
        status: 'deleted',
        additions: 0,
        deletions: splitContentLines(a).length,
      });
    } else if (a !== undefined && b !== undefined) {
      const ops = diffLines(splitContentLines(a), splitContentLines(b));
      let additions = 0;
      let deletions = 0;
      for (const op of ops) {
        if (op.type === 'insert') additions += 1;
        if (op.type === 'delete') deletions += 1;
      }
      changes.push({ path, status: 'modified', additions, deletions });
    }
  }

  return changes;
}

export function hasConflictMarkers(content: string): boolean {
  return (
    content.includes('<<<<<<<') &&
    content.includes('=======') &&
    content.includes('>>>>>>>')
  );
}

interface ChangeChunk {
  baseStart: number;
  baseEnd: number;
  lines: string[];
}

function extractChangeChunks(baseLines: string[], targetLines: string[]): ChangeChunk[] {
  const ops = diffLines(baseLines, targetLines);
  const chunks: ChangeChunk[] = [];
  let baseIdx = 0;
  let i = 0;

  while (i < ops.length) {
    if (ops[i].type === 'equal') {
      baseIdx += 1;
      i += 1;
      continue;
    }
    const baseStart = baseIdx;
    const inserted: string[] = [];
    while (i < ops.length && ops[i].type !== 'equal') {
      if (ops[i].type === 'delete') {
        baseIdx += 1;
      } else {
        inserted.push(ops[i].line);
      }
      i += 1;
    }
    chunks.push({ baseStart, baseEnd: baseIdx, lines: inserted });
  }

  return chunks;
}

export interface TextMergeResult {
  content: string;
  hasConflict: boolean;
}

/**
 * Line-level 3-way merge.
 * Non-overlapping changes merge automatically; overlapping divergent edits emit
 * standard Git conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`).
 */
export function merge3WayText(
  base: string,
  ours: string,
  theirs: string,
  oursLabel = 'HEAD',
  theirsLabel = 'incoming'
): TextMergeResult {
  if (ours === theirs) return { content: ours, hasConflict: false };
  if (ours === base) return { content: theirs, hasConflict: false };
  if (theirs === base) return { content: ours, hasConflict: false };

  const baseLines = splitContentLines(base);
  const oursLines = splitContentLines(ours);
  const theirsLines = splitContentLines(theirs);

  const oursChunks = extractChangeChunks(baseLines, oursLines);
  const theirsChunks = extractChangeChunks(baseLines, theirsLines);

  const out: string[] = [];
  let hasConflict = false;
  let cursor = 0;
  let oi = 0;
  let ti = 0;

  while (oi < oursChunks.length || ti < theirsChunks.length) {
    const oc = oursChunks[oi];
    const tc = theirsChunks[ti];

    if (oc && (!tc || oc.baseEnd < tc.baseStart || (oc.baseEnd === tc.baseStart && oc.baseStart < tc.baseStart))) {
      for (let k = cursor; k < oc.baseStart; k++) out.push(baseLines[k]);
      out.push(...oc.lines);
      cursor = oc.baseEnd;
      oi += 1;
      continue;
    }

    if (tc && (!oc || tc.baseEnd < oc.baseStart || (tc.baseEnd === oc.baseStart && tc.baseStart < oc.baseStart))) {
      for (let k = cursor; k < tc.baseStart; k++) out.push(baseLines[k]);
      out.push(...tc.lines);
      cursor = tc.baseEnd;
      ti += 1;
      continue;
    }

    // Overlapping region — expand cluster to cover all mutually overlapping chunks
    let regionStart = Math.min(oc!.baseStart, tc!.baseStart);
    let regionEnd = Math.max(oc!.baseEnd, tc!.baseEnd);
    const oGroup: ChangeChunk[] = [];
    const tGroup: ChangeChunk[] = [];

    let grew = true;
    while (grew) {
      grew = false;
      while (oi < oursChunks.length && oursChunks[oi].baseStart <= regionEnd) {
        oGroup.push(oursChunks[oi]);
        regionStart = Math.min(regionStart, oursChunks[oi].baseStart);
        regionEnd = Math.max(regionEnd, oursChunks[oi].baseEnd);
        oi += 1;
        grew = true;
      }
      while (ti < theirsChunks.length && theirsChunks[ti].baseStart <= regionEnd) {
        tGroup.push(theirsChunks[ti]);
        regionStart = Math.min(regionStart, theirsChunks[ti].baseStart);
        regionEnd = Math.max(regionEnd, theirsChunks[ti].baseEnd);
        ti += 1;
        grew = true;
      }
    }

    for (let k = cursor; k < regionStart; k++) out.push(baseLines[k]);

    const applyGroup = (group: ChangeChunk[]): string[] => {
      const res: string[] = [];
      let pos = regionStart;
      for (const ch of group) {
        for (let k = pos; k < ch.baseStart; k++) res.push(baseLines[k]);
        res.push(...ch.lines);
        pos = ch.baseEnd;
      }
      for (let k = pos; k < regionEnd; k++) res.push(baseLines[k]);
      return res;
    };

    const oursSlice = applyGroup(oGroup);
    const theirsSlice = applyGroup(tGroup);

    if (oursSlice.join('\n') === theirsSlice.join('\n')) {
      out.push(...oursSlice);
    } else {
      hasConflict = true;
      out.push(`<<<<<<< ${oursLabel}`);
      out.push(...oursSlice);
      out.push('=======');
      out.push(...theirsSlice);
      out.push(`>>>>>>> ${theirsLabel}`);
    }

    cursor = regionEnd;
  }

  for (let k = cursor; k < baseLines.length; k++) {
    out.push(baseLines[k]);
  }

  return {
    content: out.join('\n'),
    hasConflict,
  };
}

export interface TreeMergeResult {
  tree: Record<string, string>;
  conflicts: string[];
}

/** 3-way merge across two entire file trees relative to their merge-base tree */
export function merge3WayTrees(
  baseTree: Record<string, string> | undefined,
  oursTree: Record<string, string> | undefined,
  theirsTree: Record<string, string> | undefined,
  oursLabel = 'HEAD',
  theirsLabel = 'incoming'
): TreeMergeResult {
  const base = baseTree ?? {};
  const ours = oursTree ?? {};
  const theirs = theirsTree ?? {};

  const allKeys = Array.from(
    new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)])
  ).sort();

  const merged: Record<string, string> = {};
  const conflicts: string[] = [];

  for (const key of allKeys) {
    const b = base[key];
    const o = ours[key];
    const th = theirs[key];

    if (o === th) {
      if (o !== undefined) merged[key] = o;
      continue;
    }
    if (o === b) {
      if (th !== undefined) merged[key] = th;
      continue;
    }
    if (th === b) {
      if (o !== undefined) merged[key] = o;
      continue;
    }

    // Both sides changed this path differently
    if (o !== undefined && th !== undefined) {
      const res = merge3WayText(b ?? '', o, th, oursLabel, theirsLabel);
      merged[key] = res.content;
      if (res.hasConflict) conflicts.push(key);
    } else {
      // Modify/delete conflict
      conflicts.push(key);
      merged[key] = [
        `<<<<<<< ${oursLabel}`,
        o ?? '(deleted)',
        '=======',
        th ?? '(deleted)',
        `>>>>>>> ${theirsLabel}`,
      ].join('\n');
    }
  }

  return { tree: merged, conflicts };
}
