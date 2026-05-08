// 串门事件：模拟"好友的居民"随机降临到自家镇子，
// 玩家可以点击"挽留"获得金币 + 心情加成；不挽留就走了。
// v0.3 仅本地模拟（v1.0 接入云开发后可换成真好友）。

import { genCitizen } from './citizens.js'

const FAKE_FRIEND_NAMES = ['朋友A', '朋友B', '邻居小王', '远方表哥', '神秘客', 'Coco', 'Tina', '阿坚']

// 创建一个"访客居民"。和普通居民一样的形象，但带 visitorOrigin 字段
export function spawnVisitor(town, time) {
  const id = `visitor-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
  const cz = genCitizen(id)
  cz.visitorOrigin = FAKE_FRIEND_NAMES[Math.floor(Math.random() * FAKE_FRIEND_NAMES.length)]
  cz.expiresAt = Date.now() + 25_000   // 25 秒内不挽留就走
  cz.col = Math.floor(Math.random() * town.cols)
  cz.row = Math.floor(Math.random() * town.rows)
  return cz
}

// 计算下一个串门事件何时触发（从 lastVisitorAt 开始）
export function pickNextVisitorAt(lastVisitorAt = Date.now()) {
  // 60~150 秒之间
  return lastVisitorAt + (60 + Math.random() * 90) * 1000
}

export function isVisitorExpired(visitor, nowMs) {
  return visitor.expiresAt && nowMs > visitor.expiresAt
}

// 挽留：返回金币奖励 + 心情值 + "明信片消息"
export function welcomeVisitor(visitor) {
  const baseReward = 30 + Math.floor(Math.random() * 50)
  const levelBonus = (visitor.level || 1) * 5
  return {
    coins: baseReward + levelBonus,
    note: `${visitor.visitorOrigin} 的「${visitor.name}」给你寄来了明信片！`
  }
}
