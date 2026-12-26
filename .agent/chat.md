# AI 助手与服务配置

## 变更服务或密钥

- 禁止将 API Key 写入日志、前端状态快照、任务记录、测试夹具、导出文件或仓库。请求上下文只包含用户主动提交的对话，禁止自动附加分析输入或结果。
- [地址规范](../src/shared/contracts/chat.ts)统一处理 API 根地址和完整的 Chat Completions 地址。外部服务使用 HTTPS，本机回环地址兼容 HTTP。拒绝 URL 中的账号、密码、查询参数和片段。[请求实现](../src/main/providers/chat.ts)手动处理重定向，防止凭据被带到其他地址。
- [ChatService](../src/main/services/chat.ts)按服务标识和规范化地址核对已存密钥。地址变化后必须重新输入或明确移除密钥，测试连接也走同一检查。验证[系统加密](../src/main/storage/secrets.ts)不可用时只保存在本次会话，以及重启后无法继续使用这份临时密钥。
- 对话绑定服务标识、模型和地址。任一项变化后旧对话只供查阅。切换服务时检查输入草稿，避免把上一服务的内容发送到新服务。`contextOf` 只收集当前对话最近的完整问答和这次提问。

## 修改流式回复

- 在 `readCompletion` 测试 UTF-8 字符和换行符跨块、普通 JSON、`[DONE]` 与 `finish_reason`。缺少结束信号的截断流应报错。停止与异常要区分，重启后遗留的流式消息标为已停止。
- 检查分块回显的密钥在增量事件和最终历史中均被遮盖。保留[消息渲染器](../src/renderer/src/features/chat/Markdown.tsx)对 HTML、链接和图片的限制。代码高亮仅使用已注册语法，复制时取原文。

## 验证

运行 `pnpm exec vitest run tests/unit/chat.spec.ts`。构建后运行 `pnpm exec playwright test -g "assistant settings|assistant switches"`，通过[本地测试服务](../tests/desktop/loopback.ts)覆盖停止、重试、错误、加密重启和切换服务，不连接用户的真实账号。
