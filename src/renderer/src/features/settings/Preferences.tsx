import { Clock3, Eye, FolderClock, Palette, ToggleRight, ChevronRight } from 'lucide-react'
import { Row, Toggle } from '../../shared/ui/Rows'
import { AISettings } from './AISettings'
import { service, platformName, useApp } from '../../app/state'
import { Heading, Segments } from '../../shared/ui/elements'
import { ThemeChoice } from '../../app/Shell'
import logo from '../../assets/logo.svg'

export function Settings() {
  const { settings: s, version, failNext, confirm, go, route } = useApp()
  const persistence = () => {
    if (s.persist)
      confirm(
        '关闭本地历史记录？',
        '磁盘中的任务记录将清除，当前会话中仍可查看。若重新开启，当前记录也会再次保存在本机。',
        '关闭并清除',
        () => void service.configure({ persist: false }),
      )
    else void service.configure({ persist: true })
  }
  return (
    <div className="narrow">
      <Heading title="偏好设置">
        <Segments
          label="设置分区"
          options={['general', 'ai'] as const}
          labels={{ general: '通用', ai: 'AI 服务' }}
          value={route.page === 'settings' ? (route.section ?? 'general') : 'general'}
          onChange={(section) => go({ page: 'settings', section })}
        />
      </Heading>
      {route.page === 'settings' && route.section === 'ai' ? (
        <AISettings />
      ) : (
        <>
          <section className="surface preferences">
            <h3>
              <Palette size={19} />
              外观主题
            </h3>
            <ThemeChoice />
            <Row icon={Eye} title="减少动态效果" body="减少页面过渡动画和自动旋转。">
              <Toggle
                label="减少动态效果"
                on={s.reduceMotion}
                toggle={() => service.configure({ reduceMotion: !s.reduceMotion })}
              />
            </Row>
          </section>
          <h2 className="prefs-title">演示与数据</h2>
          <section className="surface preferences">
            <div className="settings-note">
              当前分析任务在本机模拟执行，数值及性能指标仅用于展示。折叠页读取公开参考坐标。AI
              服务独立连接你指定的接口。
            </div>
            <Row icon={Clock3} title="模拟时长" body="应用到新任务，排队时间单独计算。">
              <Segments
                label="模拟时长"
                options={['fast', 'normal', 'slow'] as const}
                labels={{ fast: '约 3 秒', normal: '约 8 秒', slow: '约 16 秒' }}
                value={s.speed}
                onChange={(speed) => service.configure({ speed })}
              />
            </Row>
            <Row icon={ToggleRight} title="模拟一次失败" body="下一项任务在运行途中停止，方便演示重试。">
              <Toggle
                label="模拟一次失败"
                on={failNext}
                toggle={() => service.simulateFailure(!failNext)}
              />
            </Row>
            <Row
              icon={FolderClock}
              title="本地历史记录"
              body="以明文保存最近 40 条任务与输入，仅使用非敏感数据。"
            >
              <Toggle label="本地历史记录" on={s.persist} toggle={persistence} />
            </Row>
          </section>
          <h2 className="prefs-title">关于</h2>
          <section className="surface preferences">
            <div className="pref-row about">
              <img alt="" src={logo} />
              <div>
                <strong>SuperBioAgent</strong>
                <p>
                  v{version} · {platformName}
                </p>
              </div>
              <button className="link" onClick={() => go({ page: 'about' })}>
                查看团队
                <ChevronRight size={15} />
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
