# 模型描述与本地文件

## 默认选择

[模型规范](../src/shared/models/manifest.ts)负责类型、兼容性与参数。内置文件位于 [resources/models](../resources/models)，文件名用连字符替换配置名中的空格。[ModelStore](../src/main/services/models.ts)会校验名称、配置标识和支持的任务。调整内置配置时核对[打包清单](../electron-builder.yml)及[各工具的默认选择](../tests/unit/models.spec.ts)。

[任务页](../src/renderer/src/features/workspace/TaskPage.tsx)优先恢复记录、编辑来源或指定模型，再考虑已有草稿。`selectedModel` 按工具查找用户上次的选择，未选过时才取内置预设。用空白用户目录验证序列表征默认选中随安装包提供的 RNA-FM 描述文件，再用已保存选择的目录验证恢复行为。

## 导入与替换

- 文件选择器和拖放最终调用同一套 `importFile` 校验。导入只读取数据，禁止执行文件内容。拖放路径由[预加载脚本](../src/preload/index.ts)取得。本地路径保存在主进程的 `models-v1.json` 中，对页面只公开文件名、标识和必要的状态。
- 描述文件使用 UTF-8，最大 64 KiB，通过模式校验后按内容计算 SHA-256。权重文件只读取大小和修改时间，用于检测变更。确认登记时复查文件和适用工具，一次性凭据有效期为 5 分钟。
- 不兼容的导入要保留原选择。同一路径替换文件后重新登记时核对文件标识，防止历史任务悄悄换用新文件。移除登记只清理索引和相关选择，保留用户源文件。
- 提交任务前由 `prepare` 重新检查状态与兼容性。性能对比的并发回放使用 `scenario`，无需本地模型文件。

## 验证

使用[示例描述文件](../tests/fixtures/rna-lab.sba-model.json)和临时文件。运行 `pnpm exec vitest run tests/unit/models.spec.ts`，构建后运行 `pnpm exec playwright test -g "model file chooser|opaque weight"`。核对文件丢失、替换、不兼容、重启恢复选择和移除后的源文件。
