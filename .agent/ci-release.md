# 桌面 CI、安装包与发布

## 判断当前运行会做什么

| 入口 | 实际行为 |
| --- | --- |
| [普通 CI](../.github/workflows/ci.yml) | 分支推送运行 Windows 检查、官网测试和桌面测试。PR、推送至 `main` 和手动运行还会构建 macOS arm64 DMG 并测试其中的应用，不上传安装包 |
| 在 `main` 手动运行 [桌面发布工作流](../.github/workflows/release.yml) | 打包演练，安装并测试成品，上传 `windows-x64` 和 `macos-arm64` 工件 |
| 对版本标签运行桌面发布工作流 | Windows 和 macOS 安装包均通过校验后可创建正式 Release，并等待对应的 Pages 运行结束 |

## Windows 测试排障

- 首次启动偶发解压失败、`ffmpeg.dll` 被占用或窗口无法启动时，检查工作流是否先执行 `pnpm exec install-electron`。两个 [Playwright 进程](../playwright.config.ts)同时首次启动可能争用同一个解压目录。用空白安装环境复核，已有缓存可能掩盖问题。
- 发布工作流调用 CI 并开启 `package_desktop`，两个平台在同一次运行中并行打包、验收并上传各自的工件。Windows [安装测试](../scripts/test-installer.ps1)设置 `SBA_TEST_EXE` 并测试安装后的程序。此脚本只在 GitHub 托管的 Windows 运行器上执行安装与卸载。普通开发测试应让该变量保持未设置。

## macOS 打包

- [CI](../.github/workflows/ci.yml) 和发布演练共用 Apple Silicon 构建步骤。electron-builder 在 PR 中默认跳过签名。仅在只读的打包步骤启用 `CSC_FOR_PULL_REQUEST`，使用[打包配置](../electron-builder.yml)中的 `identity: '-'` 临时签名。不要向 PR 传递签名凭据或改用 `pull_request_target`。
- `pnpm dist:mac` 构建磁盘映像。[安装测试](../scripts/test-mac.sh)从映像复制应用，校验架构、版本与签名，再运行桌面测试。运行器长时间排队时先查看 Actions 的容量提示。

## 发布检查

- 用 `node scripts/release.mjs check` 核对当前版本和[使用指南](../docs/SuperBioAgent-Quickstart.zh-CN.md)。用 `pnpm exec vitest run tests/unit/release.spec.mjs tests/unit/site-release.spec.mjs` 检查版本递增、附件清单和官网取数。这些命令不会创建标签。
- [准备脚本](../scripts/release.mjs)生成的 `release-notes.md` 供 GitHub 创建说明使用。公开附件只有安装包、指南、示例描述文件和 `SHA256SUMS.txt`。GitHub 根据上一正式标签生成变更说明，没有合入的 PR 时可能只有版本对比链接。
- 区分桌面发布和后续网站同步。若发布任务中途报错，先查看 [Releases](https://github.com/intellistream/SuperBioAgent/releases) 是否已创建，以及附件回下载校验是否通过。只有网站失败时，按[官网说明](website.md)核对对应的 Pages 运行，单独重试网站。
