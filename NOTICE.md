# 来源与许可说明

- 本项目的翻译文件与构建脚本以 **MIT + NO CLAUDE License (MITNC-1.0)** 发布，全文见 [LICENSE](LICENSE)。
- 词条来源为 Orca 上游的界面文案，Orca 本身以 MIT License 发布，版权归 Lovecast Inc. 所有：
  - 上游项目：<https://github.com/stablyai/orca>
  - 上游许可：<https://github.com/stablyai/orca/blob/main/LICENSE>
- 本仓库不包含 Orca 源代码；`locales/zh.json` 是基于上游英文与中文词条整理、校订后的语言包。
- 构建脚本会按 `upstream.json` 固定的 Orca tag 与 commit 下载上游词条并校验 SHA-256；上游文件不提交进本仓库。
