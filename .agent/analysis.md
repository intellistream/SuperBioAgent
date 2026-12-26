# 分析任务与执行服务

## 任务从哪里进入

[任务协议](../src/shared/contracts/tasks.ts)定义请求和结果。页面通过 `TaskService` 提交，[主进程路由](../src/main/ipc/routes.ts)先调用 `ModelStore.prepare`，再交给[队列](../src/main/services/queue.ts)。切换执行方式的入口是 [Provider](../src/main/providers/analysis.ts)。修改数据结构时一并核对[显示](../src/renderer/src/features/workspace/Display.tsx)和[导出](../src/main/services/export.ts)。

- 记录按新到旧展示，排队按先到先执行。当前最多同时执行 2 项，运行与等待合计最多 12 项。取消后要释放位置，忽略迟到的进度和结果。清空记录时保留活动任务。
- [流程定义](../src/shared/tasks/flows.ts)包含四个步骤。队列在切换步骤时保存快照，步骤内单独推送进度，成功后才到 100%。调整步骤数量时同时核对协议、队列边界和[流程图](../src/renderer/src/features/workspace/Flow.tsx)。
- 后端接入前，`offlineProvider` 按用户设置的时长推进步骤，响应取消和模拟失败。界面标明结果来源，JSON 和 CSV 保留 `offline-simulation`。性能对比还包含 `trace` 回放分支。
- `workspace-v1.json` 保存任务和设置。重启后活动任务标为已中断。只有已完成的本机模拟结果可由 `offlineProvider.restore` 按原请求重建。

## 后端重构后的接入顺序

1. 以服务实际公开的模型名和能力为准。先用普通文本在测试服务核对鉴权、输入顺序、返回维度和取消语义，再启用对应入口。不要将历史模型目录当成服务发现接口。
2. 让 React 页面的分析请求继续通过 TaskService 提交，对话与模型文件走各自的独立接口。把真实请求的连接、错误转换、取消和超时放在主进程适配器内。区分本地任务 ID、服务返回的请求 ID 和共享调用 ID。
3. 给真实结果单独建立带来源和版本的存储，禁止用演示函数补出丢失的真实结果。关闭模拟失败和定时进度，使用服务端状态或不确定进度提示。
4. 按任务对齐单位、批量索引、部分响应、失败和导出格式。结构文件、单细胞矩阵及大规模张量的传输契约需要由后端明确后再实现。

## 验证

运行 `pnpm exec vitest run tests/unit/queue.spec.ts tests/unit/simulator.spec.ts`。构建后用 `pnpm exec playwright test -g "background work|interrupted task|real JSON and CSV|all nine task outputs"` 覆盖取消补位、失败重试、重启、导出和各类结果。对照[上游资料](../docs/UPSTREAM.zh-CN.md)时留意证据对应的版本。
