import type { ReactNode } from 'react';
import type { CommandOutputLine } from '@/engine/types';

export interface TerminalOutputBlockProps {
  lines: CommandOutputLine[];
  commits: Record<string, unknown>;
  onSelectCommit: (id: string) => void;
  onFillCommand?: (cmd: string) => void;
}

export function getOutputColor(kind: CommandOutputLine['kind']): string {
  switch (kind) {
    case 'success':
      return '#86c993';
    case 'error':
      return '#f28b82';
    case 'warning':
      return '#f8dc4c';
    case 'hint':
      return '#a89f92';
    case 'note':
      return '#b8aa96';
    case 'info':
      return '#a9c7ea';
    case 'git':
    default:
      return '#e6dfd3';
  }
}

const BOX_OR_ART_RE = /[┌┐└┘├┤│─╭╮╯╰█▓▒░╔╗╚╝═║┬┴┼]/;
const GRAPH_LINE_RE = /^([*|/\\ ]+[*|/\\])(?:\s+(C\d+'*)(.*))?$/;
const COMMIT_HEADER_RE = /^(commit\s+)(C\d+'*)(.*)$/;
const DIFF_HEADER_RE = /^(diff --git |index [0-9a-f]|new file mode |deleted file mode |--- |\+\+\+ )/;
const DIFF_HUNK_RE = /^@@\s+-\d+(?:,\d+)?\s+\+\d+(?:,\d+)?\s+@@/;
const STATUS_FILE_RE =
  /^(\s+)(both modified|modified|new file|deleted|renamed|双方修改|修改|新文件|删除|重命名)([:：]\s+)(.+)$/;

function isPreformattedLine(line: CommandOutputLine, inDiffBlock: boolean): boolean {
  if (line.kind === 'note') return false;
  const t = line.text;
  if (BOX_OR_ART_RE.test(t)) return true;
  if (GRAPH_LINE_RE.test(t)) return true;
  if (DIFF_HEADER_RE.test(t) || DIFF_HUNK_RE.test(t)) return true;
  if (inDiffBlock && (t.startsWith('+') || t.startsWith('-') || t.startsWith(' '))) return true;
  // Wide aligned ASCII art (cowsay / banner / neofetch / calendar) — require >=2 art chars so parenthetical hints like "  (use git add...)" wrap normally
  if (/^\s{2,}[_\\/|<>()=^~-]{2,}/.test(t)) return true;
  return false;
}

/** Splits plain text so valid commit IDs (C0, C2', ...) become clickable canvas links */
function renderWithCommitLinks(
  text: string,
  commits: Record<string, unknown>,
  onSelectCommit: (id: string) => void,
  keyPrefix: string
): ReactNode {
  const parts = text.split(/(\bC\d+'*)/g);
  if (parts.length <= 1) return text;
  return parts.map((part, i) => {
    if (/^C\d+'*$/.test(part) && part in commits) {
      return (
        <button
          key={`${keyPrefix}-c-${i}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectCommit(part);
          }}
          className="inline text-[#f8dc4c] underline decoration-dotted decoration-[#f8dc4c]/70 underline-offset-2 hover:text-[#fff3a1] hover:decoration-solid cursor-pointer font-medium"
          title={`Inspect ${part} on canvas`}
        >
          {part}
        </button>
      );
    }
    return <span key={`${keyPrefix}-t-${i}`}>{part}</span>;
  });
}

/** Renders inline `code` spans as subtle tactile code pills (clickable to fill command if shell-like) */
function renderRichText(
  text: string,
  commits: Record<string, unknown>,
  onSelectCommit: (id: string) => void,
  onFillCommand?: (cmd: string) => void
): ReactNode {
  // Don't parse backticks on diff/code lines where backticks may be JS template literals
  if (!text.includes('`')) {
    return renderWithCommitLinks(text, commits, onSelectCommit, 'plain');
  }

  const segments = text.split(/(`[^`\n]+`)/g);
  if (segments.length <= 1) {
    return renderWithCommitLinks(text, commits, onSelectCommit, 'plain');
  }

  return segments.map((seg, i) => {
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
      const inner = seg.slice(1, -1);
      const looksLikeCmd =
        Boolean(onFillCommand) &&
        /^(git |nano |vim |ls|cd |cat |echo |grep |find |tree|pwd|help|undo|reset|goal|levels|neofetch)/.test(
          inner.trim()
        );
      if (looksLikeCmd && onFillCommand) {
        return (
          <button
            key={`code-${i}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFillCommand(inner.trim());
            }}
            className="inline-block mx-0.5 px-1.5 py-0 rounded-[3px] bg-[#2c251f] border border-[#473d34] text-[#f8dc4c] hover:border-[#df6b3c] hover:text-[#fff4b3] transition-colors cursor-pointer align-baseline text-[12px] leading-[1.45]"
            title={`Click to fill: ${inner.trim()}`}
          >
            {inner}
          </button>
        );
      }
      return (
        <code
          key={`code-${i}`}
          className="inline-block mx-0.5 px-1.5 py-0 rounded-[3px] bg-[#2a231e] border border-[#3f362e] text-[#e9dfd0] align-baseline text-[12px] leading-[1.45]"
        >
          {inner}
        </code>
      );
    }
    return <span key={`seg-${i}`}>{renderWithCommitLinks(seg, commits, onSelectCommit, `s${i}`)}</span>;
  });
}

function renderGraphLine(
  match: RegExpExecArray,
  commits: Record<string, unknown>,
  onSelectCommit: (id: string) => void
): ReactNode {
  const [, graphPart, commitId, rest = ''] = match;
  // Pure graph connector line (e.g. "|\") without a commit ID
  if (!commitId) {
    return (
      <span>
        {graphPart.split('').map((ch, idx) => (
          <span
            key={idx}
            style={{
              color:
                ch === '*'
                  ? '#f8dc4c'
                  : ch === '/' || ch === '\\'
                    ? '#86c993'
                    : '#7b7166',
              fontWeight: ch === '*' ? 700 : 500,
            }}
          >
            {ch}
          </span>
        ))}
      </span>
    );
  }
  // Optional leading ref decoration like " (HEAD -> main, feat)"
  const refMatch = /^(\s+\()([^)]+)(\))(.*)$/.exec(rest);

  return (
    <>
      <span>
        {graphPart.split('').map((ch, idx) => (
          <span
            key={idx}
            style={{
              color:
                ch === '*'
                  ? '#f8dc4c'
                  : ch === '/' || ch === '\\'
                    ? '#86c993'
                    : '#7b7166',
              fontWeight: ch === '*' ? 700 : 500,
            }}
          >
            {ch}
          </span>
        ))}
      </span>{' '}
      {renderWithCommitLinks(commitId, commits, onSelectCommit, 'graph-id')}
      {refMatch ? (
        <>
          <span className="text-[#8e8478]">{refMatch[1]}</span>
          <span className="text-[#f2885c] font-semibold">{refMatch[2]}</span>
          <span className="text-[#8e8478]">{refMatch[3]}</span>
          <span className="text-[#e6dfd3]">{refMatch[4]}</span>
        </>
      ) : (
        <span className="text-[#e6dfd3]">{rest}</span>
      )}
    </>
  );
}

interface LineRenderResult {
  className: string;
  style?: React.CSSProperties;
  content: ReactNode;
}

function renderSingleLine(
  line: CommandOutputLine,
  inDiffBlock: boolean,
  commits: Record<string, unknown>,
  onSelectCommit: (id: string) => void,
  onFillCommand?: (cmd: string) => void
): LineRenderResult {
  const text = line.text;

  // 0. GitAtlas workbench note (clearly separated from authentic CLI stdout/stderr)
  if (line.kind === 'note') {
    return {
      className:
        'mt-1 pl-2 pr-1.5 py-0.5 rounded-r-[3px] border-l-2 border-[#c6a77d]/55 bg-[#29221b]/80 text-[11.5px] leading-[1.45]',
      style: { color: '#b8aa96' },
      content: (
        <>
          <span className="inline-block mr-1.5 px-1 py-0 rounded-[2px] border border-[#4a3f34] bg-[#211b16] text-[#c9b393] text-[9.5px] font-semibold tracking-wider uppercase select-none align-baseline">
            GitAtlas
          </span>
          <span>{renderRichText(text, commits, onSelectCommit, onFillCommand)}</span>
        </>
      ),
    };
  }

  // 1. Diff file headers
  if (DIFF_HEADER_RE.test(text)) {
    const isTopDiff = text.startsWith('diff --git ');
    return {
      className: `px-2 -mx-2 rounded-[2px] font-semibold ${isTopDiff ? 'mt-1.5 pt-0.5 bg-[#2a241e] border-t border-[#423830]' : 'bg-[#25201b]'}`,
      style: { color: isTopDiff ? '#f8f5ee' : '#c9bfb2' },
      content: text,
    };
  }

  // 2. Diff hunk header @@ -a,b +c,d @@
  if (DIFF_HUNK_RE.test(text)) {
    return {
      className: 'px-2 -mx-2 my-0.5 rounded-[2px] border-l-2 border-[#7aa2d4]/70 bg-[#7aa2d4]/12',
      style: { color: '#9ec5eb' },
      content: text,
    };
  }

  // 3. Diff additions / deletions
  if (inDiffBlock && text.startsWith('+') && !text.startsWith('+++')) {
    return {
      className: 'px-2 -mx-2 border-l-2 border-[#86c993]/75 bg-[#86c993]/11',
      style: { color: '#9ee0aa' },
      content: text,
    };
  }
  if (inDiffBlock && text.startsWith('-') && !text.startsWith('---')) {
    return {
      className: 'px-2 -mx-2 border-l-2 border-[#f28b82]/75 bg-[#f28b82]/11',
      style: { color: '#f7a199' },
      content: text,
    };
  }

  // 4. git log / git show commit header ("commit C2 (HEAD -> main)")
  const commitHeaderMatch = COMMIT_HEADER_RE.exec(text);
  if (commitHeaderMatch) {
    const [, prefix, commitId, rest] = commitHeaderMatch;
    const refMatch = /^(\s+\()([^)]+)(\))(.*)$/.exec(rest);
    return {
      className: '',
      style: { color: '#f8dc4c' },
      content: (
        <>
          <span>{prefix}</span>
          {renderWithCommitLinks(commitId, commits, onSelectCommit, 'commit-hdr')}
          {refMatch ? (
            <>
              <span className="text-[#8e8478]">{refMatch[1]}</span>
              <span className="text-[#f2885c] font-semibold">{refMatch[2]}</span>
              <span className="text-[#8e8478]">{refMatch[3]}</span>
              <span>{refMatch[4]}</span>
            </>
          ) : (
            <span>{rest}</span>
          )}
        </>
      ),
    };
  }

  // 5. git log --graph lines
  const graphMatch = GRAPH_LINE_RE.exec(text);
  if (graphMatch) {
    return {
      className: '',
      style: { color: '#e6dfd3' },
      content: renderGraphLine(graphMatch, commits, onSelectCommit),
    };
  }

  // 6. git status file entries (modified: / new file: / deleted: / both modified: & zh equivalents)
  const statusMatch = STATUS_FILE_RE.exec(text);
  if (statusMatch) {
    const [, indent, badge, sep, filePath] = statusMatch;
    const isConflict = badge === 'both modified' || badge === '双方修改';
    return {
      className: '',
      style: { color: getOutputColor(line.kind) },
      content: (
        <>
          <span>{indent}</span>
          <span
            className="font-semibold"
            style={{ color: isConflict ? '#f28b82' : undefined }}
          >
            {badge}
          </span>
          <span className="opacity-70">{sep}</span>
          <span className="text-[#f4efe6]">{filePath}</span>
        </>
      ),
    };
  }

  // 7. Default rich text (commit links + inline code pills)
  return {
    className: '',
    style: { color: getOutputColor(line.kind) },
    content: renderRichText(text, commits, onSelectCommit, onFillCommand),
  };
}

export function TerminalOutputBlock({
  lines,
  commits,
  onSelectCommit,
  onFillCommand,
}: TerminalOutputBlockProps) {
  if (lines.length === 0) return null;

  // Group consecutive preformatted lines into horizontal-scroll containers so ASCII art,
  // git log --graph, and unified diffs never get mangled by narrow-pane word wrapping.
  const groups: Array<{
    preformatted: boolean;
    items: Array<{ line: CommandOutputLine; inDiff: boolean; idx: number }>;
  }> = [];

  let inDiff = false;
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (DIFF_HEADER_RE.test(line.text) || DIFF_HUNK_RE.test(line.text)) {
      inDiff = true;
    } else if (
      inDiff &&
      line.text !== '' &&
      !line.text.startsWith('+') &&
      !line.text.startsWith('-') &&
      !line.text.startsWith(' ') &&
      !line.text.startsWith('\\')
    ) {
      inDiff = false;
    }

    const pre = isPreformattedLine(line, inDiff);
    const prev = groups[groups.length - 1];
    if (prev && prev.preformatted === pre) {
      prev.items.push({ line, inDiff, idx });
    } else {
      groups.push({ preformatted: pre, items: [{ line, inDiff, idx }] });
    }
  }

  return (
    <>
      {groups.map((group, gIdx) => {
        if (group.preformatted) {
          return (
            <div
              key={`g-${gIdx}`}
              className="overflow-x-auto tty-hscroll px-2 -mx-2"
            >
              <div className="min-w-fit">
                {group.items.map(({ line, inDiff: itemInDiff, idx }) => {
                  const rendered = renderSingleLine(
                    line,
                    itemInDiff,
                    commits,
                    onSelectCommit,
                    onFillCommand
                  );
                  return (
                    <div
                      key={idx}
                      className={`whitespace-pre ${rendered.className}`}
                      style={rendered.style}
                    >
                      {rendered.content}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }

        return (
          <div key={`g-${gIdx}`}>
            {group.items.map(({ line, inDiff: itemInDiff, idx }) => {
              const rendered = renderSingleLine(
                line,
                itemInDiff,
                commits,
                onSelectCommit,
                onFillCommand
              );
              return (
                <div
                  key={idx}
                  className={`whitespace-pre-wrap break-words ${rendered.className}`}
                  style={rendered.style}
                >
                  {rendered.content}
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}
