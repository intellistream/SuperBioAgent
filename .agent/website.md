# 官网与 Pages

## 调整页面与资源

- 中英文页面和下载弹窗共用[模板](../docs/index.html)、[样式](../docs/site.css)和[交互脚本](../docs/site.js)。当前版本字段由 [fields](../docs/site-preview.js) 和 [renderRelease](../scripts/site-release.mjs) 填入。把 `data-release-text` 放在开始标签的属性末尾，在 `data-release-link` 后紧接 `href`。渲染器依赖这个顺序。
- 增删下载入口时核对[浏览器测试](../tests/desktop/website.mjs)中同一字段的数量、链接、语言切换和复制结果。历史版本说明和截图按实际来源保留。
- [发布校验](../scripts/site-release.mjs)和页面渲染都只允许 v0.1.0、v0.1.1 省略 DMG。测试未来版本时同时移除 DMG 和校验清单中的对应条目，确认构建仍会失败。README 使用官网入口，避免链接到尚未发布的平台。
- [导出清单](../scripts/build-site.mjs)只复制列出的文件和截图。新增资源时同步核对[素材说明](../docs/ASSETS.zh-CN.md)和 [Pages 触发路径](../.github/workflows/pages.yml)。检查直接打开本地 HTML 和挂载在 `/SuperBioAgent/` 下的相对路径。

## 选择验证方式

| 目的 | 命令 | 结果 |
| --- | --- | --- |
| 日常页面回归 | `pnpm test:site` | 使用本地样例重新构建并测试 |
| 核对正式数据 | `node scripts/build-site.mjs --release`，再运行 `node tests/desktop/website.mjs` | 从正式 Release 校验附件，直接测试待上传的文件 |
| 修改字段映射或校验逻辑 | `pnpm exec vitest run tests/unit/site-release.spec.mjs` | 覆盖错误附件、过时版本、字段替换和摘要不符 |

两种构建共用 `dist/site/`。在正式构建与验收之间运行 `pnpm test:site` 会把待验收文件覆盖为预览版。只有 `dist/site/` 上传到 Pages，校验清单 `dist/site-release.json` 留在目录外。确认产物不含 `site-preview.js`、维护文档或安装包。

## 定位同步失败

先对照 [Pages 日志](https://github.com/intellistream/SuperBioAgent/actions/workflows/pages.yml)区分构建、上线前检查和线上验收。预检会比对附件身份并阻止降级，线上验收会复查全部绑定字段和公开下载的文件。已发布版本的重试步骤见[维护手册](../docs/MAINTENANCE.zh-CN.md#发布与重试)。
