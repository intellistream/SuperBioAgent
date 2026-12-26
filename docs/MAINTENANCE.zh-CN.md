# SuperBioAgent 维护手册

[用户指南](SuperBioAgent-Quickstart.zh-CN.md) · [上游项目与任务范围](UPSTREAM.zh-CN.md) · [素材与数据来源](ASSETS.zh-CN.md) · [第三方许可](THIRD-PARTY-NOTICES.txt)

## 从源码运行

在 Windows x64 或 macOS arm64 上准备 Node.js 24 和 [package.json](../package.json) 指定的 pnpm。运行当前桌面端无需 Python、GPU 或上游仓库。

```sh
git clone https://github.com/intellistream/SuperBioAgent.git
cd SuperBioAgent
pnpm install --frozen-lockfile
pnpm dev
```

| 命令 | 用途 |
| --- | --- |
| `pnpm check` | 检查目录、类型、单元测试和格式 |
| `pnpm build`、`pnpm start` | 先构建，再预览桌面程序 |
| `pnpm exec install-electron`、`pnpm test:e2e` | 构建后先准备 Electron，再运行桌面测试。测试已安装的程序时可将 `SBA_TEST_EXE` 设为其可执行文件路径 |
| `pnpm dist:win` | 在 `release/` 生成 Windows x64 安装包，不会发布到远程 |
| `pnpm dist:mac` | 在 Apple Silicon Mac 上生成 `release/SuperBioAgent-mac-arm64.dmg`，沿用项目原图标，临时签名，未经 Apple 公证 |
| `bash scripts/test-mac.sh` | 校验并挂载 DMG，复制应用后推出映像，检查架构、版本和签名，运行桌面回归并输出 macOS 发布附件 |
| `pnpm assets` | 重新生成图标和第三方许可文件 |

当前分析在本机模拟运行，导出文件带有 `offline-simulation` 标记。可用[示例描述文件](../tests/fixtures/rna-lab.sba-model.json)试用模型导入。右侧 AI 助手独立连接用户指定的服务，自动化测试使用本地测试服务。

## 本地数据

Windows 用户数据位于 `%APPDATA%\SuperBioAgent`，macOS 位于 `~/Library/Application Support/SuperBioAgent`。除受保护的密钥外，以下记录均为明文。回归测试使用独立目录。卸载时保留用户数据，导出的 JSON 包含分析输入。

| 文件 | 内容与保留方式 |
| --- | --- |
| `workspace-v1.json` | 偏好与最近 40 条任务，兼容 v0.1.0。退出时未完成的任务标为已中断 |
| `models-v1.json` | 文件路径、配置、文件标识和各工具的选择。移除登记保留源文件 |
| `ai-services-v1.json` | 服务地址和参数。密钥通过 Electron safeStorage 交给操作系统保护，系统保护不可用时仅在当前会话有效 |
| `conversations-v1.json` | 最近 30 个会话，每个最多 60 轮。关闭保存时清除对应的磁盘记录 |

## 官网预览

官网按平台展示安装包大小、校验值和安装步骤，正式构建只读取同一正式版本的附件。仅 v0.1.0 和 v0.1.1 可省略 macOS 安装包。从 v0.1.2 起，缺少任一平台的安装包或对应校验值时停止部署，保留已上线的官网。

在本地打开 [index.html](index.html) 可以查看离线页面。以下命令在仓库根目录运行，只生成或检查本地文件。

| 目的 | 操作 |
| --- | --- |
| 使用示例数据预览 | `pnpm build:site` 生成 `dist/site/`，`pnpm test:site` 重新生成预览并测试 |
| 使用正式发布数据验收 | 先运行 `node scripts/build-site.mjs --release`，再运行 `node tests/desktop/website.mjs` 检查同一份文件 |

两种方式共用输出目录。正式版验收期间请勿重新生成预览。可用 `SITE_BROWSER` 选择 `chrome`、`msedge`、`firefox` 或 `webkit`，用 `EXPECTED_TAG` 核对预期正式版本。遇到 GitHub API 匿名请求限流时可通过环境变量 `GH_TOKEN` 提供凭据。

## 发布与重试

1. **核对版本**　更新 `package.json` 和[使用指南](SuperBioAgent-Quickstart.zh-CN.md)，核对应用「关于」页的版本号和安装包文件名。README 统一链接到官网，官网按正式版的可用附件显示下载入口。PR、推送至 `main` 和手动运行 [CI](https://github.com/intellistream/SuperBioAgent/actions/workflows/ci.yml) 时，检查 Windows 测试和 macOS 安装包测试的结果。其他分支推送只运行 Windows 检查。
2. **演练打包**　在 [桌面发布工作流](https://github.com/intellistream/SuperBioAgent/actions/workflows/release.yml)选择 `main` 手动运行。下载 `windows-x64` 和 `macos-arm64` 工件验证安装和升级。此操作不会创建标签或发布正式版。
3. **正式发布**　获准后，从已验证的主线提交创建并单独推送下一修订版标签。工作流在 [Releases](https://github.com/intellistream/SuperBioAgent/releases) 发布附件，回下载校验通过后自动启动官网部署。
4. **验收官网**　分别查看 Windows、macOS 和 [Pages](https://github.com/intellistream/SuperBioAgent/actions/workflows/pages.yml) 的运行摘要。核对[线上页面](https://lab.sage.org.ai/SuperBioAgent/)与正式版的版本号、下载地址、安装包大小和 SHA-256 是否一致。

若附件已发布且回下载校验通过，只有官网同步失败，修复原因后在 Pages 选择 `main`，点击 **Run workflow**。`expected_tag` 可填写预期版本，留空则校验最新正式版。保留已有标签和安装包。
