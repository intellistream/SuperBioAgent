import {
  ArrowRight,
  Boxes,
  ChartSpline,
  CirclePlay,
  FolderOpen,
  Keyboard,
  MessagesSquare,
  Orbit,
  TimerReset,
  Network,
} from 'lucide-react'
import { Row } from '../../shared/ui/Rows'
import { Heading } from '../../shared/ui/elements'
import { modifier, useApp } from '../../app/state'

const sections = [
  {
    icon: FolderOpen,
    title: '打开或更换模型',
    text: '进入任意分析工具，点击「打开文件」或将 .sba-model.json 拖到模型卡片。也可以从模型库选择兼容文件。序列表征默认使用 RNA-FM。模型库可以登记本机权重，仅记录文件位置和大小。',
  },
  {
    icon: ChartSpline,
    title: '运行与导出',
    text: '确认输入和参数后点击「开始分析」。流程图会标明当前环节。完成后可保存完整记录 JSON 或结果数据 CSV。JSON 包含任务输入，请谨慎分享。',
  },
  {
    icon: Orbit,
    title: '查看三维结构',
    text: '在蛋白质折叠中选择参考结构。完成后拖动旋转、滚轮缩放，或使用方向键调整视角。可在带状、骨架和球体之间切换。',
  },
  {
    icon: TimerReset,
    title: '后台任务与重试',
    text: '最多同时运行两个任务。可在「任务记录」查看、筛选、取消或重试。关闭程序会中断未完成的任务，重新打开后可手动重试。',
  },
  {
    icon: MessagesSquare,
    title: '配置 AI 助手',
    text:
      '在「偏好设置 → AI 服务」填写兼容 Chat Completions 的服务地址、模型名称和密钥。按 ' +
      modifier +
      ' + J 打开右侧对话。只发送你主动提交的对话内容，分析数据不会自动附加。',
  },
  {
    icon: Network,
    title: '读懂并发回放',
    text: '性能对比中的 R 表示请求，C 表示底层调用。可按终态查看完成顺序，观察共享调用中部分请求取消后其他请求的状态。',
  },
  {
    icon: Boxes,
    title: '模型目录与能力审计',
    text: '模型库区分本地文件与历史目录。历史目录含 68 个模型条目、157 项任务登记。另有 19 个代表模型的 74 项能力审计。审计结果仅覆盖相应版本及用例。',
  },
]
export function Guide() {
  const { go } = useApp()
  const openExample = (model: 'RNA-FM' | 'ScientistTextEncoder') =>
    go({ page: 'task', kind: 'embedding', model })
  return (
    <div className="narrow">
      <Heading title="使用指南" />
      <div className="surface preferences guide">
        <Row
          icon={CirclePlay}
          title="开始使用"
          body="打开内置示例，保留默认参数，点击「开始分析」。完成后，将鼠标移到向量热图上查看数值。你可以随时从「任务记录」重新打开结果。"
        >
          <div className="guide-actions">
            <button className="btn primary" onClick={() => openExample('RNA-FM')}>
              打开 RNA 示例
              <ArrowRight size={15} />
            </button>
            <button className="btn" onClick={() => openExample('ScientistTextEncoder')}>
              打开文本示例
            </button>
          </div>
        </Row>
        {sections.map((s) => (
          <Row key={s.title} icon={s.icon} title={s.title} body={s.text}>
            {null}
          </Row>
        ))}
      </div>
      <div className="surface preferences shortcuts">
        <h3>
          <Keyboard size={19} />
          键盘快捷键
        </h3>
        {[
          ['切换全屏', 'F11'],
          ['全局搜索', modifier + ' K'],
          ['开始分析', modifier + ' Enter'],
          ['切换 AI 助手', modifier + ' J'],
          ['切换侧边栏', modifier + ' \\'],
          ['后退 / 前进', 'Alt ← / Alt →'],
          ['关闭弹窗', 'Esc'],
        ].map(([t, k]) => (
          <div key={t}>
            <span>{t}</span>
            <kbd>{k}</kbd>
          </div>
        ))}
      </div>
    </div>
  )
}
