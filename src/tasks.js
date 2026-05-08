// 每日任务：每个游戏日（60 秒）一个轻量目标，完成后给金币奖励
// 任务定义靠 (daySeed) 决定，刷新时玩家不会"被偷换任务"

import { hashSeed, seededRandom, pickFrom } from './utils.js'

const TEMPLATES = [
  { id: 'PLACE_TREE',   text: '种 2 棵小树',           goal: 2, reward: 30,  metric: 'placeTree' },
  { id: 'PLACE_HOUSE',  text: '盖 1 座新小屋',         goal: 1, reward: 80,  metric: 'placeHouse' },
  { id: 'GREET',        text: '和居民打招呼 3 次',     goal: 3, reward: 40,  metric: 'greet' },
  { id: 'EARN',         text: '赚到 100 金币',         goal: 100, reward: 50, metric: 'earnedCoins' },
  { id: 'PLACE_DECOR',  text: '放置 3 个装饰',         goal: 3, reward: 35,  metric: 'placeDecor' }
]

export function pickDailyTask(daySeed) {
  const rng = seededRandom(hashSeed('task:' + daySeed))
  const tpl = pickFrom(TEMPLATES, rng)
  return {
    ...tpl,
    progress: 0,
    daySeed,
    claimed: false
  }
}

export function ensureTask(state, daySeed) {
  if (!state.task || state.task.daySeed !== daySeed) {
    state.task = pickDailyTask(daySeed)
  }
  return state.task
}

export function bumpMetric(task, metric, amount = 1) {
  if (!task || task.claimed) return false
  if (task.metric !== metric) return false
  task.progress = Math.min(task.goal, task.progress + amount)
  return task.progress >= task.goal
}

export function claimTask(task) {
  if (!task || task.claimed || task.progress < task.goal) return 0
  task.claimed = true
  return task.reward
}
