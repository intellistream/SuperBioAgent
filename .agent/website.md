# 官网与 Pages

## 正式版本数据

[发布校验](../scripts/site-release.mjs)读取本仓库最新正式 GitHub Release。开发分支、改动 `package.json`、打包演练、草稿和预发布均不能切换官网版本。常规官网更新和手动重跑也须校验附件。

| 字段 | 取值与验证 |
| --- | --- |
| 版本 | 用 `tag_name` 核对预期标签及 Windows 文件名中的版本。精确匹配唯一的 `SuperBioAgent-{版本号}-win-x64-setup.exe` 和 `SuperBioAgent-mac-arm64.dmg`。仅 v0.1.0 和 v0.1.1 可省略 DMG。 |
| 下载链接 | 使用同一版本各附件的 `browser_download_url`，核对仓库、标签和完整文件名。README 链接到官网，页面使用固定版本的下载地址。 |
| 大小 | 将每个附件的 `size` 与实际下载字节数核对。清单保留精确字节数，页面除以 1,048,576 后用一位小数显示 MiB。 |
| SHA-256 | 回下载每个文件计算摘要，核对同一 Release 的 `SHA256SUMS.txt` 中唯一同名记录及 GitHub 提供的摘要（如有）。展示和复制均使用完整的 64 位小写十六进制值。 |

中英文页面的版本、按钮、弹窗和复制操作共用一份构建清单。发布说明、快速入门、示例等当前版本链接一起更新，禁止手填或全局替换版本号。访问已部署页面时无需调用 GitHub API。

## 调整页面与资源

- 中英文页面和下载弹窗共用[模板](../docs/index.html)、[样式](../docs/site.css)和[交互脚本](../docs/site.js)。当前版本字段由 [fields](../docs/site-preview.js) 和 [renderRelease](../scripts/site-release.mjs) 填入。把 `data-release-text` 放在开始标签的属性末尾，在 `data-release-link` 后紧接 `href`。渲染器依赖这个顺序。
- 增删下载入口时核对[浏览器测试](../tests/desktop/website.mjs)中同一字段的数量、链接、语言切换和复制结果。历史版本说明和截图按实际来源保留。
- 用双平台测试数据同时移除 DMG 和校验清单中的对应条目，确认发布校验与页面渲染都会失败。用历史版本测试数据确认不会出现无效的 macOS 下载入口。
- [导出清单](../scripts/build-site.mjs)只复制列出的文件和截图。新增资源时同步核对[素材说明](../docs/ASSETS.zh-CN.md)和 [Pages 触发路径](../.github/workflows/pages.yml)。检查直接打开本地 HTML 和挂载在 `/SuperBioAgent/` 下的相对路径。

## 选择验证方式

| 目的 | 命令 | 结果 |
| --- | --- | --- |
| 日常页面回归 | `pnpm test:site` | 使用本地样例重新构建并测试 |
| 核对正式数据 | `node scripts/build-site.mjs --release`，再运行 `node tests/desktop/website.mjs` | 从正式 Release 校验附件，直接测试待上传的文件 |
| 修改字段映射或校验逻辑 | `pnpm exec vitest run tests/unit/site-release.spec.mjs` | 覆盖错误附件、过时版本、字段替换和摘要不符 |

两种构建共用 `dist/site/`。在正式构建与验收之间运行 `pnpm test:site` 会把待验收文件覆盖为预览版。只有 `dist/site/` 上传到 Pages，校验清单 `dist/site-release.json` 留在目录外。确认产物不含 `site-preview.js`、维护文档或安装包。

## 定位同步失败

按 [Pages 日志](https://github.com/intellistream/SuperBioAgent/actions/workflows/pages.yml)定位阶段。

1. 取数失败、附件缺失或重复、标签不符、大小或摘要不一致时停止部署，保留现有官网并在 Actions 标明原因。
2. 测试与部署使用同一份构建产物。上线前重新核对最新正式版本和附件身份，阻止附件被替换或旧任务覆盖新版本。
3. 上线后复查四项信息并匿名回下载安装包。验收失败时单独报告官网同步失败，按[维护手册](../docs/MAINTENANCE.zh-CN.md#发布与重试)重试 Pages，必要时恢复上一份已验证的网站产物。
