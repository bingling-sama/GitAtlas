# GitAtlas 终端命令与快捷键参考手册

GitAtlas 左侧终端支持完整的 **Git 命令集**、**Unix 虚拟文件系统命令**、**Shell 组合语法**、**内置 `nano` 编辑器**以及**趣味彩蛋**。

---

## 1. Git 命令参考

### 1.1 基础提交与分支
| 命令 | 说明 |
| :--- | :--- |
| `git commit [-m "msg"] [-a\|-am "msg"] [--amend]` | 创建新提交（保存当前文件树快照），或修正最近一次提交 |
| `git branch [-f <name> <ref>] [-d\|-D <name>] [-u <upstream>] [-a\|-r]` | 列出、强制移动、删除分支或设置上游追踪分支 |
| `git checkout [-b <new>] <ref>` | 切换分支或分离 `HEAD`（同步切换工作区文件） |
| `git switch [-c <new>] [-d\|--detach] <ref>` | 现代分支切换命令（支持保护未提交改动） |
| `git tag [-d] <name> [ref]` | 创建或删除标签 |
| `git describe [ref]` | 查找距离指定提交最近的标签描述 |

### 1.2 合并、变基与历史改写
| 命令 | 说明 |
| :--- | :--- |
| `git merge [--no-ff] [--abort] <branch>` | 真实三路合并；遇同文件同行冲突时生成冲突标记并进入 `MERGING` 状态 |
| `git rebase [-i] <target> [branch]` | 变基重写历史；`-i` 打开可视化交互式 Rebase 弹窗（支持 pick / reword / squash / fixup / drop 与重排） |
| `git cherry-pick <ref...>` | 摘取一个或多个指定提交应用到当前 `HEAD` |
| `git reset [--soft\|--mixed\|--hard] <ref>` | 按真实三区语义回退 `HEAD`、暂存区与工作区 |
| `git revert <ref>` | 生成反向提交安全撤销公共历史 |

### 1.3 工作区、暂存区与诊断工具
| 命令 | 说明 |
| :--- | :--- |
| `git status` | 查看当前分支、冲突状态、已暂存/未暂存/未追踪文件 |
| `git add <file... \| . \| -A>` | 将文件加入暂存区（冲突标记未清理前会拦截提示） |
| `git restore [--staged] <file...>` | 撤销工作区修改或取消暂存 |
| `git rm <file>` | 删除工作区文件并暂存删除操作 |
| `git diff [--staged\|--cached] [file]` | 查看工作区或暂存区的真实行级 Unified Diff |
| `git show [ref]` | 查看指定提交元信息、改动文件列表与彩色补丁 Diff |
| `git log [--oneline] [--graph] [--all] [-p] [-n <N>]` | 查看提交历史、ASCII 分支图谱或逐提交补丁 |
| `git stash [push\|list\|pop\|apply\|drop]` | 暂存与恢复未提交的工作现场 |
| `git reflog` | 查看 `HEAD` 移动记录，找回误删或 reset 丢失的提交 |
| `git blame <file>` | 逐行追溯文件每一行最后一次修改的提交与作者 |
| `git shortlog` | 按提交者汇总提交数与提交标题 |
| `git bisect start\|bad\|good\|reset` | 交互式二分查找引入问题的提交 |
| `git rev-parse <ref>` | 解析引用对应的 Commit ID |
| `git config [--list] [key] [value]` | 查看或修改虚拟仓库配置（如 `user.name`） |

### 1.4 远程协作命令
| 命令 | 说明 |
| :--- | :--- |
| `git clone` | 初始化远程 `origin` 仓库镜像 |
| `git fetch [origin] [refspec]` | 拉取远程新提交并更新远程追踪分支（如 `o/main`） |
| `git pull [--rebase] [origin] [refspec]` | 拉取远程提交并合并或变基 |
| `git push [-f\|--force] [origin] [refspec]` | 推送本地分支或引用到 `origin` |
| `git remote [-v]` | 查看远程仓库信息 |
| `git fakeTeamwork [branch] [count]` | 模拟团队成员在 `origin` 上产生新提交 |

---

## 2. Unix 文件系统与常用工具

| 类别 | 支持命令 |
| :--- | :--- |
| **目录与浏览** | `pwd`、`ls`（支持 `-l` / `-a` / `-la`）、`ll`、`cd`、`tree`、`find` |
| **文件读写** | `cat`、`head`、`tail`、`touch`、`mkdir`、`cp`、`mv`、`rm`、`nano` / `vim` |
| **文本处理** | `echo`、`grep`、`wc`、`sort`、`uniq`、`rev` |
| **Shell 环境** | `env`、`export KEY=VAL`、`alias name='cmd'`、`unalias`、`history`、`which`、`man` |
| **系统信息与工具** | `whoami`、`hostname`、`uname`、`date`、`uptime`、`cal`、`calc`、`ping`、`curl`、`sudo` |
| **工作台系统命令** | `help`、`clear`、`undo`、`reset`（重置当前关卡）、`goal`（切换目标预览）、`levels`（关卡地图）、`next`（下一关）、`prev`（上一关）、`sandbox`（自由沙盒） |
| **终端彩蛋** | `neofetch` / `fastfetch`、`fortune`、`cowsay <text>`、`figlet <text>` / `banner`、`sl`、`matrix`、`coffee` |

---

## 3. Shell 组合语法

- **命令链**：`cmd1 && cmd2`（前一条成功才执行后一条）、`cmd1 ; cmd2`（顺序执行）
- **管道**：`git log --oneline | grep feat`、`cat src/app.ts | wc -l`
- **重定向**：`echo "content" > file.ts`（覆写）、`echo "line" >> file.ts`（追加），支持双引号内 `\"` 与 `\\` 转义
- **动态环境变量**：`$PWD`、`$BRANCH`、`$HEAD`、`$LEVEL`、`$STEPS`、`$?` 以及自定义 `export` 变量
- **历史展开**：`!!` 重新执行上一条命令

---

## 4. 快捷键一览

### 终端快捷键
| 快捷键 | 功能 |
| :--- | :--- |
| `Tab` | 智能补全子命令、分支名、Tag、文件路径与参数 |
| `→`（行尾） | 采纳灰色幽灵补全建议 |
| `↑` / `↓` | 浏览命令历史 |
| `Ctrl + R` | 反向增量搜索命令历史（支持点击顶栏 `^R` 按钮触发） |
| `Ctrl + L` | 清空终端屏幕（支持点击顶栏 `^L` 按钮触发） |
| `Ctrl + C` | 中断当前输入行 |
| `Ctrl + A` / `Ctrl + E` | 光标跳至行首 / 行尾 |
| `Ctrl + U` / `Ctrl + K` / `Ctrl + W` | 删除光标前内容 / 删除光标后内容 / 删除前一个词 |

### 内置 `nano` 编辑器快捷键
| 快捷键 | 功能 |
| :--- | :--- |
| `Ctrl + S` / `Cmd + S` | 保存当前内容到虚拟工作区 |
| `Ctrl + X` / `Esc` | 退出编辑器并返回终端 |
| `Tab` | 插入两个空格缩进 |
