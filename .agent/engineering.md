# 通用工程规范

## 开始与交付

- 用 `git status -sb` 核对分支和工作区，检查暂存区与未暂存的改动，区分用户已有工作。根据[全局约定](../AGENTS.md)的索引阅读相关模块，核对实现和测试，明确目标、约束及验收方式。
- 小步提交，说明变更目的。提交前检查 `git diff`、`git diff --cached`、新文件和 `git diff --cached --check`，排除凭据、临时文件和构建产物。
- 完成时说明改动、验证结果、未验证项及原因，以及兼容性和数据影响。发布验收见[构建与发布](ci-release.md)。

## 目录调整

- 根目录保留工程配置、README.md 和 AGENTS.md。[目录清单](directories.json)按仓库根目录记录每一级受版本管理的目录，使用 `/` 分隔的相对路径。构建缓存、安装产物、测试输出和本机用户数据不纳入清单。
- 依照[审批要求](../AGENTS.md#人类审批与权限)取得确认后，按获批范围同步更新清单、引用、脚本及文档，再运行 `pnpm check:structure`。
- [结构检查](../scripts/check-structure.mjs)报告清单错误、新增的非空目录和缺失的目录，见[隔离测试](../tests/unit/structure.spec.mjs)。脚本无法识别两个已批准目录之间的文件移动。用 `git diff --name-status`、`git diff --cached --name-status` 和 `git status --short` 核对移动及未跟踪文件。

## 模块边界

| 位置 | 职责 |
| --- | --- |
| [主进程](../src/main) | `app` 管理窗口和协议，`ipc` 校验来源与载荷，`services` 处理业务，`providers` 隔离本机与外部执行，`storage` 管理持久化和密钥。[外部链接](../src/main/ipc/routes.ts)仅允许经过确认的固定地址。 |
| [预加载](../src/preload) | 只向页面暴露逐项授权的 API。 |
| [渲染进程](../src/renderer/src) | `features` 按功能组织页面，`tasks` 按任务组织表单和结果。通用组件、图表、主题分别放在 `shared/ui`、`shared/charts`、`shared/styles`。禁止直接访问 Node、任意文件或网络。 |
| [共享层](../src/shared) | `contracts` 定义协议，`models` 定义模型规范，`tasks` 保存任务配置。独立于 React、Electron 和主进程，界面通过协议调用分析服务。 |

## 编码与维护

- React 组件用 PascalCase，函数和变量用 camelCase。TypeScript 使用严格模式和可辨识联合。优先使用主题变量定义颜色。
- 新增依赖前评估维护状态、体积、许可证和替代方案。用 pnpm 管理依赖和锁文件，勿手改锁文件及生成代码。随附资源或运行时依赖变更时同步核对[素材来源](../docs/ASSETS.zh-CN.md)和[第三方声明](../docs/THIRD-PARTY-NOTICES.txt)。
- 持久化格式变更要保留旧版读取能力并补迁移测试。数据文件及开发环境见[维护手册](../docs/MAINTENANCE.zh-CN.md)。
- 模块资料用相对链接指向实现与测试，避免复制全局规则、记录临时对话、凭据或本机私有信息。`docs/` 保留操作说明、来源和许可，不写入 Agent 指令、原始提示词或指向 Agent 资料的链接。

## 验证

使用 Node.js 24 和 [package.json](../package.json) 指定的 pnpm，按顺序运行以下命令。首次运行桌面测试前预装 Electron，避免并发解压。

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
pnpm exec install-electron
pnpm test:e2e
```

`pnpm check` 包含目录、类型、单元测试及格式检查。功能变更补充单元和桌面测试，使用隔离目录和测试服务，禁止使用真实用户数据或密钥。官网验证见[官网与部署](website.md)。
