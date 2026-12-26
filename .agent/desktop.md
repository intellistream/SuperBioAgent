# 桌面窗口与界面

## 确定改动位置

- [主窗口](../src/main/index.ts)设置尺寸、原生标题栏和 F11。[App.tsx](../src/renderer/src/app/App.tsx)维护导航栈、草稿和全局快捷键，[Shell.tsx](../src/renderer/src/app/Shell.tsx)提供侧栏与搜索。增加页面入口时核对前进、后退、搜索和选中态。
- [任务页](../src/renderer/src/features/workspace/TaskPage.tsx)随路由重新挂载。按任务种类保存编辑草稿，查看旧记录时读取该任务的请求。切换页面后回来的草稿不能改写已提交的记录。
- 先查[结果分发](../src/renderer/src/features/workspace/Display.tsx)。接触图和单细胞视图共用 [Heatmaps.tsx](../src/renderer/src/shared/charts/Heatmaps.tsx)，折叠与对接共用按需加载的 [Scene.tsx](../src/renderer/src/shared/charts/Scene.tsx)。改共享视图要验证两处。

## 容易遗漏的行为

- [主题选项](../src/renderer/src/app/library.ts)包括晴空、深空、薄荷、鸢尾和跟随系统。改[主题变量](../src/renderer/src/shared/styles/base.css)时核对原生标题栏按钮颜色、系统主题切换和减少动态效果。保持层次清晰、间距统一、动效克制。
- 在 Windows 缩放环境和 macOS 原生标题栏下检查布局。用 940 × 640 窗口打开右栏，再切回宽窗口，检查键盘焦点、滚动和主操作是否可达。
- 输入、参数、流程图和可视化应与任务对应。模型区显示所选模型名称，结果区按输出内容命名。避免“演示模型”“结果预览”、常驻的“离线演示”提示和虚假登录状态。模拟控制项集中在[偏好设置](../src/renderer/src/features/settings/Preferences.tsx)的「演示与数据」。
- 全局快捷键应避开输入法组字、长按重复、已处理事件和打开的对话框。可编辑区域内的 Option + 方向键用于移动光标或选择文本，不能触发页面导航。焦点在 AI 助手里时，Ctrl / Command + Enter 不应提交分析任务。测试 F11 用 Electron 的 `sendInputEvent`，页面键盘模拟会跳过主进程的 `before-input-event`。
- [开始使用](../src/renderer/src/features/help/Guide.tsx)提供首次操作引导和可运行示例。[关于页](../src/renderer/src/features/about/About.tsx)读取应用运行时版本。团队、导师与成员链接取自共享协议，测试通过替换 `shell.openExternal` 核对目标地址。
- 新增桌面能力时沿[共享协议](../src/shared/contracts/desktop.ts)、[预加载桥接](../src/preload/index.ts)、[主进程路由](../src/main/ipc/routes.ts)核对参数、发起窗口和主框架。开发服务器能访问的资源，还需在 [sba 协议](../src/main/app/protocol.ts)下验证文件类型和路径。

## 验证

构建后运行 `pnpm exec playwright test -g "search, all themes|keyboard submit|assistant switches|presentation key|about page|word navigation|macOS native menus"`。共享图表改动另跑 `pnpm exec playwright test -g "all nine task outputs"`。[桌面用例](../tests/desktop/application.spec.ts)为每项测试分配独立用户目录，并检查渲染进程是否发起外部请求。
