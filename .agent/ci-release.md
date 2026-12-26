# 桌面 CI、安装包与发布

## 判断当前运行会做什么

| 入口 | 实际行为 |
| --- | --- |
| [普通 CI](../.github/workflows/ci.yml) | 分支推送运行 Windows 检查、官网测试和桌面测试。PR、推送至 `main` 和手动运行还会构建 macOS arm64 DMG 并测试其中的应用，不上传安装包 |
| 在 `main` 手动运行 [桌面发布工作流](../.github/workflows/release.yml) | 打包演练，安装并测试成品，上传 `windows-x64` 和 `macos-arm64` 工件 |
| 对版本标签运行桌面发布工作流 | Windows 和 macOS 安装包均通过校验后可创建正式 Release，并等待对应的 Pages 运行结束 |

发布工作流开启 `package_desktop`，复用普通 CI 的两个平台任务。演练工件只供验收。正式发布要求标签指向主线已有提交，版本与 `package.json` 一致，且恰好是上一正式版的下一个修订号。

## Windows 打包与测试

- 首次启动偶发解压失败、`ffmpeg.dll` 被占用或窗口无法启动时，检查工作流是否先执行 `pnpm exec install-electron`。两个 [Playwright 进程](../playwright.config.ts)同时首次启动可能争用同一个解压目录。用空白安装环境复核，已有缓存可能掩盖问题。
- `pnpm dist:win` 构建 Windows x64 安装包。[安装测试](../scripts/test-installer.ps1)设置 `SBA_TEST_EXE` 并测试安装后的程序。此脚本只在 GitHub 托管的 Windows 运行器上执行安装与卸载。普通开发测试应让该变量保持未设置。

## macOS 打包

- [CI](../.github/workflows/ci.yml) 和发布演练共用 Apple Silicon 构建步骤。electron-builder 在 PR 中默认跳过签名。仅在只读的打包步骤启用 `CSC_FOR_PULL_REQUEST`，使用[打包配置](../electron-builder.yml)中的 `identity: '-'` 临时签名。不要向 PR 传递签名凭据或改用 `pull_request_target`。
- `pnpm dist:mac` 构建磁盘映像。[安装测试](../scripts/test-mac.sh)从映像复制应用，校验架构、版本与签名，再运行桌面测试。运行器长时间排队时先查看 Actions 的容量提示。

## 发布前后核对

1. 用 `node scripts/release.mjs check` 核对当前版本和[使用指南](../docs/SuperBioAgent-Quickstart.zh-CN.md)。用 `pnpm exec vitest run tests/unit/release.spec.mjs tests/unit/site-release.spec.mjs` 检查版本递增、附件清单和官网取数。这些命令不会创建标签。
2. 核对两个平台的应用「关于」页、安装包版本和计划发布的标签。用隔离数据验收全新安装、旧版升级与历史记录、离线分析、可选 AI 服务和卸载，逐项说明未验证的场景。
3. [准备脚本](../scripts/release.mjs)生成的 `release-notes.md` 用于创建发布说明。工作流合并两端的校验清单，核对文件名及 SHA-256。公开附件包括两个安装包、指南、示例描述文件和 `SHA256SUMS.txt`。GitHub 从上一正式标签生成变更说明。
4. 核对远端提交、标签和 [Release](https://github.com/intellistream/SuperBioAgent/releases)，逐字节比对回下载附件。确认通过后工作流才触发 [Pages](website.md) 并等待该次运行完成。中途报错先检查哪些步骤已完成。
5. 分别报告 Windows、macOS 和官网的验收结果，给出提交、版本、各安装包的下载地址、精确字节数、完整 SHA-256、官网地址及对应的 Actions 运行链接。仅触发部署不能算上线成功。
