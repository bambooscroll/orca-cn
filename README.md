# Orca 简体中文语言包（orca-cn）

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](https://github.com/the-shop/mitnc/blob/main/LICENSE)

Orca 社区简体中文语言包。以 Orca 官方英文词条为语义基准，补全内置中文缺失的文案，并统一核心术语（智能体、工作树、仓库、标签页、插件等）。

- 插件 id：`zh-cn`（本地安装时为 `local.zh-cn`，从 Git 仓库安装时为 `<publisher>.zh-cn`）
- 语言代码：`zh`
- 设置中的显示名：**简体中文（精校版）**
- 目标上游：**Orca v1.4.321**（commit `c1a350d99a4b432f682ab13b661423512e06d585`）
- 形态：纯数据插件（manifest v2，`execution: "data"`），不运行代码，不修改 Orca 安装目录

## 功能

- 基于 v1.4.321 英文词条构建；当前 **26,244 条可翻译词条，覆盖率 100%**（受保护安全文案按 Orca 规则裁剪）
- 补齐上游内置简体中文缺失的最新词条（Mistral Vibe、头像生成、群聊、沙箱提示等）
- 统一术语与风格：
  - `agent` → 智能体（`proxy`、`user agent`、`ssh-agent` 等保留“代理”）
  - `bot` → 机器人
  - `tab` → 标签页（不使用“选项卡”）
  - `repository` → 仓库（不使用“存储库”）
  - `worktree` → 工作树、`workspace` → 工作区
  - `review` → 评审（代码评审语境）、插件审核使用“审核”
  - 统一使用“你”，不使用“您”
  - 统一“登录 / 退出登录”，不使用“登入 / 登出”
  - 清理中文与拉丁字母/数字间空格、中文标点前多余空格
- 不包含受保护安全文案（Orca 始终使用内置安全提示，语言包无法替换）

## 安装

### 本地目录安装（开发验证）

```sh
orca plugin install ./orca-cn --json
```

（本机若使用独立安装的 Orca，可把 `orca` 换成 `/opt/Orca/resources/bin/orca-ide`。）

安装后重启/刷新 Orca，在 **Settings → Appearance → Language** 选择 **简体中文（精校版）**。

### 从 Git 仓库安装

```sh
orca plugin install bambooscroll/orca-cn --json
```

社区目录自动扫描公开 GitHub 仓库上的 `orca-plugin` topic（非 fork、根目录 `orca-plugin.json`、`vX.Y.Z` tag），无需提交到目录仓库。发布新版本时提升 `orca-plugin.json` 的 `version` 并推送同名 `vX.Y.Z` tag。

## 仓库结构

```text
orca-cn/
├─ orca-plugin.json                 # 语言包插件清单（manifest v2）
├─ locales/zh.json                  # 构建产物：最终语言包（勿手改）
├─ translation/
│  ├─ glossary.json                 # 术语表、禁用词、条件替换规则
│  ├─ overrides.json                # 按 key 人工校订与新增译文
│  └─ translatable-chrome.json      # Orca 允许翻译的插件面板界面路径
├─ scripts/
│  ├─ fetch-upstream.mjs            # 按 upstream.json 下载固定 commit 并校验 SHA-256
│  ├─ build-pack.mjs                # 合并上游中文 + overrides + 术语规则 → locales/zh.json
│  ├─ audit.mjs                     # 占位符、标签、长度、禁用词、排版自检
│  ├─ coverage.mjs                  # 计算可翻译词条覆盖率
│  └─ lib/                          # 共享模块
├─ tests/                           # 节点原生测试
└─ upstream.json                    # 固定的 Orca tag / commit / 文件 SHA-256
```

## 构建与校验

需要 Node.js 18+。

```sh
npm run fetch       # 下载固定版本英文/中文/受保护词条到 ~/.cache/orca-cn/（校验 sha256）
npm run build       # 生成 locales/zh.json
npm run check       # 检查 locales/zh.json 是否为最新构建结果
npm run audit       # 全部翻译自检
npm run coverage    # 可翻译词条覆盖率（默认门槛 99%）
npm run verify      # check + audit + coverage
npm test            # 共享模块测试
```

也可以直接运行：

```sh
node scripts/fetch-upstream.mjs
node scripts/build-pack.mjs
node scripts/audit.mjs
node scripts/coverage.mjs --min 99
```

Orca 官方校验（本机安装版验证）：

```sh
/opt/Orca/resources/bin/orca-ide plugin validate . --json
```

## 修改翻译

1. 新译文优先加到 `translation/overrides.json`（精确 key，最高优先级）；
2. 通用的术语/禁用词变更改 `translation/glossary.json`，条件替换必须写 `englishInclude` / `englishExclude`，避免误改多义词；
3. 不要在 `locales/zh.json` 上手改，所有修改都应通过 `npm run build` 生成；
4. 提交前运行 `npm run verify`。

## 上游更新流程

1. 修改 `upstream.json` 为新的 Orca tag/commit 与文件 SHA-256；
2. 运行 `node scripts/fetch-upstream.mjs`；
3. 运行 `node scripts/build-pack.mjs` 查看 missing / extra / protected 变化；
4. 对新增 key 补 `translation/overrides.json`，对新增的禁用词/术语规则扩展 `glossary.json`；
5. `npm run verify && orca plugin validate .` 通过后提升 `orca-plugin.json` 的 `version` 并打 `vX.Y.Z` tag。

## 协议

本项目代码与翻译以 **MIT + NO CLAUDE License (MITNC-1.0)** 发布，详见 [LICENSE](LICENSE)。
Orca 上游词条来源与版权说明见 [NOTICE.md](NOTICE.md)。
