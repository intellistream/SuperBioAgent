import { ArrowUpRight, GraduationCap, Users, Building2, CodeXml } from 'lucide-react'
import { team, mentor, participants, type GitHubPage } from '../../../../shared/contracts/desktop'
import { platformName, useApp, service } from '../../app/state'
import logo from '../../assets/logo.svg'

export function About() {
  const { version, notice } = useApp()
  function open(target: GitHubPage) {
    void service.github(target).catch(() => notice('无法打开浏览器，请检查默认浏览器设置。'))
  }
  return (
    <div className="narrow about-page">
      <section className="about-brand surface">
        <img src={logo} alt="" />
        <div>
          <h1>SuperBioAgent</h1>
          <p>生物信息学分析工作台</p>
          <span>
            v{version} · {platformName}
          </span>
        </div>
        <button
          className="btn"
          title="https://github.com/intellistream/SuperBioAgent"
          onClick={() => open('intellistream/SuperBioAgent')}
        >
          <CodeXml size={16} />
          项目仓库
          <ArrowUpRight size={14} />
        </button>
      </section>
      <div className="credits">
        <button className="surface" title={'https://github.com/' + team} onClick={() => open(team)}>
          <span className="credit-icon">
            <Building2 size={22} />
          </span>
          <span>
            <small>制作团队</small>
            <strong>IntelliStream</strong>
          </span>
          <ArrowUpRight size={18} />
        </button>
        <button className="surface" title={'https://github.com/' + mentor} onClick={() => open(mentor)}>
          <span className="credit-icon">
            <GraduationCap size={24} />
          </span>
          <span>
            <small>指导老师</small>
            <strong>张书豪</strong>
          </span>
          <ArrowUpRight size={18} />
        </button>
      </div>
      <section className="surface members">
        <h2>
          <Users size={19} />
          项目参与人员
        </h2>
        <div>
          {participants.map((user, i) => (
            <button
              key={user}
              type="button"
              onClick={() => open(user)}
              title={'https://github.com/' + user}
            >
              <span className={'monogram m' + i}>{user.slice(0, 1).toUpperCase()}</span>
              <strong>{user}</strong>
              <ArrowUpRight size={15} />
            </button>
          ))}
        </div>
      </section>
      <section className="surface credits-note">
        <h3>数据与服务</h3>
        <p>
          本版本尚未接入 Scientist-vLLM
          推理服务。分析结果由本机生成，仅供演示，不能作为科研、临床或性能评测依据。模型描述文件用于设置参数。登记权重文件不会运行模型。
        </p>
        <p>
          三维参考结构来自 RCSB PDB 的 1UBQ 与 1EMA。对接视图为虚构几何场景。AI
          助手按你的选择连接独立的模型服务。
        </p>
      </section>
    </div>
  )
}
