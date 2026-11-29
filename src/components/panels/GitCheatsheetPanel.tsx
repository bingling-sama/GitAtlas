import { useMemo, useState } from 'react';
import { Search, Terminal, X } from 'lucide';
import { Button } from '@/components/ui/button';
import { AppIcon } from '@/components/ui/morph-icon';
import { Paper } from '@/components/ui/paper';
import { useI18n, type MessageKey } from '@/i18n';

export type CheatsheetCategoryId =
  | 'basics'
  | 'workspace'
  | 'rewrite'
  | 'inspect'
  | 'remote'
  | 'terminal';

interface CheatsheetEntry {
  cmd: string;
  descKey: MessageKey;
  category: CheatsheetCategoryId;
  /** Optional safe zero-arg command to execute directly via Run button */
  runCmd?: string;
  /** Extra bilingual search keywords */
  keywords?: string;
}

const CHEATSHEET_CATEGORIES: Array<{
  id: CheatsheetCategoryId;
  labelKey: MessageKey;
}> = [
  { id: 'basics', labelKey: 'cheat.catBasics' },
  { id: 'workspace', labelKey: 'cheat.catWorkspace' },
  { id: 'rewrite', labelKey: 'cheat.catRewrite' },
  { id: 'inspect', labelKey: 'cheat.catInspect' },
  { id: 'remote', labelKey: 'cheat.catRemote' },
  { id: 'terminal', labelKey: 'cheat.catTerminal' },
];

const CHEATSHEET_ENTRIES: CheatsheetEntry[] = [
  // 1. Core & Branching
  {
    cmd: 'git commit [-m "msg"]',
    descKey: 'cheat.commit',
    category: 'basics',
    runCmd: 'git commit',
    keywords: 'commit save snapshot 提交',
  },
  {
    cmd: 'git commit --amend',
    descKey: 'cheat.commitAmend',
    category: 'basics',
    runCmd: 'git commit --amend',
    keywords: 'amend fixup edit 修正',
  },
  {
    cmd: 'git branch <name>',
    descKey: 'cheat.branchCreate',
    category: 'basics',
    keywords: 'branch create 分支',
  },
  {
    cmd: 'git branch -f <name> <ref>',
    descKey: 'cheat.branchForce',
    category: 'basics',
    keywords: 'branch force move 强制移动',
  },
  {
    cmd: 'git branch -d <name>',
    descKey: 'cheat.branchDelete',
    category: 'basics',
    keywords: 'branch delete remove 删除分支',
  },
  {
    cmd: 'git switch [-c] <name>',
    descKey: 'cheat.switchC',
    category: 'basics',
    keywords: 'switch branch create 切换分支',
  },
  {
    cmd: 'git checkout [-b] <ref>',
    descKey: 'cheat.checkoutB',
    category: 'basics',
    keywords: 'checkout detach head 检出 分离头指针',
  },
  {
    cmd: 'git tag <name> [ref]',
    descKey: 'cheat.tag',
    category: 'basics',
    keywords: 'tag release version 标签',
  },
  {
    cmd: 'git describe [ref]',
    descKey: 'cheat.describe',
    category: 'basics',
    runCmd: 'git describe',
    keywords: 'describe tag distance 描述',
  },

  // 2. Working Tree & Staging
  {
    cmd: 'git status',
    descKey: 'cheat.status',
    category: 'workspace',
    runCmd: 'git status',
    keywords: 'status dirty untracked 状态 工作区',
  },
  {
    cmd: 'git add <file | .>',
    descKey: 'cheat.add',
    category: 'workspace',
    runCmd: 'git add .',
    keywords: 'add stage index 暂存',
  },
  {
    cmd: 'git restore <file>',
    descKey: 'cheat.restore',
    category: 'workspace',
    keywords: 'restore discard revert working tree 丢弃 还原',
  },
  {
    cmd: 'git restore --staged <file>',
    descKey: 'cheat.restoreStaged',
    category: 'workspace',
    keywords: 'restore staged unstage 取消暂存 撤出',
  },
  {
    cmd: 'git rm <file>',
    descKey: 'cheat.rm',
    category: 'workspace',
    keywords: 'rm remove delete file 删除文件',
  },
  {
    cmd: 'git diff',
    descKey: 'cheat.diff',
    category: 'workspace',
    runCmd: 'git diff',
    keywords: 'diff patch changes 差异 对比',
  },
  {
    cmd: 'git diff --staged',
    descKey: 'cheat.diffStaged',
    category: 'workspace',
    runCmd: 'git diff --staged',
    keywords: 'diff staged cached 暂存区差异',
  },
  {
    cmd: 'git stash',
    descKey: 'cheat.stash',
    category: 'workspace',
    runCmd: 'git stash',
    keywords: 'stash save shelve 贮藏 暂存现场',
  },
  {
    cmd: 'git stash list',
    descKey: 'cheat.stashList',
    category: 'workspace',
    runCmd: 'git stash list',
    keywords: 'stash list 贮藏列表',
  },
  {
    cmd: 'git stash pop',
    descKey: 'cheat.stashPop',
    category: 'workspace',
    runCmd: 'git stash pop',
    keywords: 'stash pop restore 恢复现场',
  },
  {
    cmd: 'git stash apply | drop',
    descKey: 'cheat.stashApplyDrop',
    category: 'workspace',
    keywords: 'stash apply drop 保留 丢弃',
  },

  // 3. Merge, Rebase & Rescue
  {
    cmd: 'git merge [--no-ff] <ref>',
    descKey: 'cheat.merge',
    category: 'rewrite',
    keywords: 'merge conflict no-ff 合并 冲突',
  },
  {
    cmd: 'git merge --abort',
    descKey: 'cheat.mergeAbort',
    category: 'rewrite',
    runCmd: 'git merge --abort',
    keywords: 'merge abort cancel conflict 中止合并 撤退 冲突',
  },
  {
    cmd: 'git rebase <onto>',
    descKey: 'cheat.rebase',
    category: 'rewrite',
    keywords: 'rebase linear replay 变基',
  },
  {
    cmd: 'git rebase -i <onto>',
    descKey: 'cheat.rebaseI',
    category: 'rewrite',
    keywords: 'rebase interactive squash fixup drop reword 交互式变基 压合',
  },
  {
    cmd: 'git cherry-pick <C2> ...',
    descKey: 'cheat.cherryPick',
    category: 'rewrite',
    keywords: 'cherry-pick pick hotfix 摘取 热修',
  },
  {
    cmd: 'git reset --soft|--mixed|--hard <ref>',
    descKey: 'cheat.reset',
    category: 'rewrite',
    keywords: 'reset soft mixed hard rollback 回退 重置',
  },
  {
    cmd: 'git revert <ref>',
    descKey: 'cheat.revert',
    category: 'rewrite',
    keywords: 'revert undo safe public 反向撤销 回滚',
  },
  {
    cmd: 'git reflog',
    descKey: 'cheat.reflog',
    category: 'rewrite',
    runCmd: 'git reflog',
    keywords: 'reflog recover rescue lost 救援 找回误删',
  },

  // 4. History & Forensics
  {
    cmd: 'git log --graph --oneline --all',
    descKey: 'cheat.log',
    category: 'inspect',
    runCmd: 'git log --graph --oneline --all',
    keywords: 'log graph history oneline 日志 历史 图谱',
  },
  {
    cmd: 'git show [ref]',
    descKey: 'cheat.show',
    category: 'inspect',
    runCmd: 'git show',
    keywords: 'show commit diff patch 查看提交',
  },
  {
    cmd: 'git blame <file>',
    descKey: 'cheat.blame',
    category: 'inspect',
    keywords: 'blame annotate author line 追溯 甩锅',
  },
  {
    cmd: 'git bisect start|bad|good|reset',
    descKey: 'cheat.bisect',
    category: 'inspect',
    keywords: 'bisect binary search bug debug 二分查找 排错',
  },
  {
    cmd: 'git shortlog',
    descKey: 'cheat.shortlog',
    category: 'inspect',
    runCmd: 'git shortlog',
    keywords: 'shortlog author summary 统计 贡献者',
  },
  {
    cmd: 'git rev-parse <ref>',
    descKey: 'cheat.revParse',
    category: 'inspect',
    keywords: 'rev-parse hash sha ref 解析引用',
  },
  {
    cmd: 'git config --list',
    descKey: 'cheat.config',
    category: 'inspect',
    runCmd: 'git config --list',
    keywords: 'config user name email 配置',
  },

  // 5. Remote Collaboration
  {
    cmd: 'git clone',
    descKey: 'cheat.clone',
    category: 'remote',
    runCmd: 'git clone',
    keywords: 'clone origin remote 克隆 远程',
  },
  {
    cmd: 'git remote -v',
    descKey: 'cheat.remote',
    category: 'remote',
    runCmd: 'git remote -v',
    keywords: 'remote origin url 远程仓库',
  },
  {
    cmd: 'git branch -u o/main [branch]',
    descKey: 'cheat.branchUpstream',
    category: 'remote',
    keywords: 'branch upstream track set-upstream 上游 追踪',
  },
  {
    cmd: 'git fetch [origin] [refspec]',
    descKey: 'cheat.fetch',
    category: 'remote',
    runCmd: 'git fetch',
    keywords: 'fetch download origin 拉取 同步',
  },
  {
    cmd: 'git pull [--rebase]',
    descKey: 'cheat.pull',
    category: 'remote',
    runCmd: 'git pull',
    keywords: 'pull fetch merge rebase 拉取合并',
  },
  {
    cmd: 'git push [-f] [origin] [src:dst]',
    descKey: 'cheat.push',
    category: 'remote',
    runCmd: 'git push',
    keywords: 'push force delete refspec 推送 强推',
  },
  {
    cmd: 'git fakeTeamwork [branch] [n]',
    descKey: 'cheat.fakeTeamwork',
    category: 'remote',
    runCmd: 'git fakeTeamwork',
    keywords: 'fakeTeamwork simulate teammate 模拟队友',
  },

  // 6. Shell & Workbench Controls
  {
    cmd: 'nano <file>',
    descKey: 'cheat.nano',
    category: 'terminal',
    keywords: 'nano vim edit editor conflict 编辑 文件 冲突',
  },
  {
    cmd: 'ls -la',
    descKey: 'cheat.ls',
    category: 'terminal',
    runCmd: 'ls -la',
    keywords: 'ls ll dir files 列表 目录',
  },
  {
    cmd: 'cat <file>',
    descKey: 'cheat.cat',
    category: 'terminal',
    keywords: 'cat view read file 查看文件',
  },
  {
    cmd: 'echo "text" > <file>',
    descKey: 'cheat.echoRedirect',
    category: 'terminal',
    keywords: 'echo write append redirect 写入 追加',
  },
  {
    cmd: 'undo',
    descKey: 'cheat.undo',
    category: 'terminal',
    runCmd: 'undo',
    keywords: 'undo back revert 撤销 后悔药',
  },
  {
    cmd: 'reset',
    descKey: 'cheat.resetLevel',
    category: 'terminal',
    runCmd: 'reset',
    keywords: 'reset level restart 重置关卡',
  },
  {
    cmd: 'goal',
    descKey: 'cheat.goal',
    category: 'terminal',
    runCmd: 'goal',
    keywords: 'goal target preview 目标树',
  },
  {
    cmd: 'next / prev',
    descKey: 'cheat.levelNav',
    category: 'terminal',
    keywords: 'next prev level switch 下一关 上一关',
  },
  {
    cmd: 'clear',
    descKey: 'cheat.clear',
    category: 'terminal',
    runCmd: 'clear',
    keywords: 'clear screen 清屏',
  },
];

interface GitCheatsheetPanelProps {
  isMobile: boolean;
  onClose: () => void;
  onRunCommand: (cmd: string) => void;
}

export function GitCheatsheetPanel({
  isMobile,
  onClose,
  onRunCommand,
}: GitCheatsheetPanelProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | CheatsheetCategoryId>('all');

  const trimmedQuery = query.trim().toLowerCase();

  const groupedEntries = useMemo(() => {
    const filtered = CHEATSHEET_ENTRIES.filter((entry) => {
      if (activeCategory !== 'all' && entry.category !== activeCategory) {
        return false;
      }
      if (!trimmedQuery) return true;
      const desc = t(entry.descKey).toLowerCase();
      return (
        entry.cmd.toLowerCase().includes(trimmedQuery) ||
        desc.includes(trimmedQuery) ||
        (entry.keywords?.toLowerCase().includes(trimmedQuery) ?? false)
      );
    });

    return CHEATSHEET_CATEGORIES.map((cat) => ({
      ...cat,
      items: filtered.filter((e) => e.category === cat.id),
    })).filter((group) => group.items.length > 0);
  }, [activeCategory, trimmedQuery, t]);

  const totalMatches = groupedEntries.reduce((sum, g) => sum + g.items.length, 0);

  return (
    <Paper
      as="aside"
      stock="pad"
      rules="pad"
      tape={isMobile ? false : 'top'}
      tilt={isMobile ? 0 : 0.4}
      seed="cheatsheet-pad"
      className="w-full h-full flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-pad-rule flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <AppIcon icon={Terminal} size={16} className="size-4 text-marker shrink-0" />
          <span className="font-hand text-base font-bold text-ink truncate">
            {t('app.cheatsheetTitle')}
          </span>
          <span className="font-mono-tabular text-[11px] font-semibold text-pencil-text shrink-0">
            ({totalMatches})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded hover:bg-ink/10 active:scale-90 transition-transform text-ink cursor-pointer"
          aria-label={t('app.closeCheatsheet')}
        >
          <AppIcon icon={X} size={16} className="size-4" />
        </button>
      </div>

      {/* Search + Category Filter Bar */}
      <div className="px-3 py-2 border-b border-pad-rule/80 bg-paper/55 space-y-2 shrink-0 font-sans">
        <div className="relative flex items-center">
          <AppIcon
            icon={Search}
            size={13}
            className="size-3.5 text-pencil-text absolute left-2.5 pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('cheat.searchPlaceholder')}
            className="w-full h-8 pl-8 pr-7 rounded-[3px] border border-pencil-mark/70 bg-slip text-xs text-ink placeholder:text-pencil-text focus:outline-none focus:border-ink transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t('cheat.clearSearch')}
              className="absolute right-1.5 p-1 rounded text-pencil-text hover:text-ink hover:bg-ink/10 cursor-pointer"
            >
              <AppIcon icon={X} size={12} className="size-3" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-2 py-0.5 rounded-[2px] text-[11px] font-semibold border transition-colors cursor-pointer ${
              activeCategory === 'all'
                ? 'border-ink bg-ink text-paper'
                : 'border-pencil-mark/60 bg-slip/85 text-ink hover:border-ink'
            }`}
          >
            {t('cheat.catAll')}
          </button>
          {CHEATSHEET_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2 py-0.5 rounded-[2px] text-[11px] font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'border-ink bg-ink text-paper'
                    : 'border-pencil-mark/60 bg-slip/85 text-ink hover:border-ink'
                }`}
              >
                {t(cat.labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Command Cards */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4 font-sans">
        {groupedEntries.length === 0 ? (
          <div className="py-8 text-center text-xs text-pencil-text">{t('cheat.empty')}</div>
        ) : (
          groupedEntries.map((group) => (
            <section key={group.id} className="space-y-1.5">
              <div className="flex items-center justify-between border-b border-pencil-mark/45 pb-1">
                <h3 className="font-hand text-xs font-bold uppercase tracking-wide text-marker">
                  {t(group.labelKey)}
                </h3>
                <span className="font-mono-tabular text-[10px] text-pencil-text">
                  {group.items.length}
                </span>
              </div>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.cmd}
                    className="p-2 rounded-[3px] border border-pencil-mark/50 bg-slip/92 hover:border-ink hover:-translate-y-0.5 transition-all duration-150"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <code className="font-mono-tabular text-[11.5px] font-semibold text-ink break-words leading-snug">
                        {item.cmd}
                      </code>
                      {item.runCmd && (
                        <Button
                          type="button"
                          variant="default"
                          size="xs"
                          seed={`run-${item.cmd}`}
                          onClick={() => {
                            onRunCommand(item.runCmd!);
                            if (isMobile) onClose();
                          }}
                          className="text-[11px] h-5 px-1.5 cursor-pointer shrink-0"
                        >
                          {t('app.run')}
                        </Button>
                      )}
                    </div>
                    <p className="text-[11.5px] leading-snug text-ink-soft mt-1">
                      {t(item.descKey)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </Paper>
  );
}
