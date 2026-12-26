import type { TaskService } from './tasks'
import type { ChatAPI } from './chat'
import type { ModelAPI } from '../models/manifest'
export const team = 'intellistream'
export const mentor = 'ShuhaoZhangTony'
export const participants = [
  'Remygred',
  'Justin-75',
  'Zixuan-0769',
  'XinYanLi-0725',
  'healer-positive',
  'KimmoZAG',
] as const
export const githubPages = [team, mentor, ...participants, 'intellistream/SuperBioAgent'] as const
export type GitHubPage = (typeof githubPages)[number]
export interface DesktopAPI extends TaskService {
  readonly isMac: boolean
  copyText(text: string): Promise<void>
  models: ModelAPI
  chat: ChatAPI
  github: (page: GitHubPage) => Promise<void>
}
