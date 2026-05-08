// 居民台词池。按性格分类，配合每日轮播。

import { hashSeed, seededRandom, pickFrom } from './utils.js'

const QUOTES = {
  COMMON: [
    '今天的太阳真好~',
    '镇长，要不要一起喝杯茶？',
    '我又长高了 0.1 厘米！',
    '隔壁的小伙伴说要邀请我去玩呢。',
    '听说花园里的花会唱歌？',
    '我做了一个奇怪的梦……',
    '今天想吃糖葫芦。',
    '镇上越来越漂亮啦。',
    '路灯下的影子总是很长。',
    '风吹过的时候，时间就慢下来了。'
  ],
  CHILL: [
    '一切都会好起来的。',
    '今天也是慢慢生活的一天。',
    '不慌，慢慢来。',
    '再睡 5 分钟……'
  ],
  HAPPY: [
    '今天也要 100 分加油！',
    '哇——好想出门玩！',
    '我帮你认识了 3 个新朋友！',
    '快和我一起跳起来！'
  ],
  GRUMPY: [
    '哼，我才没有想你。',
    '才、才不是为了镇长才工作呢！',
    '今天不太想说话。',
    '不要笑我！'
  ],
  GENIUS: [
    '我又解决了一道难题。',
    '镇长，你的经济模型还可以更优化。',
    '我刚发明了新一代水车。',
    '宇宙的尽头是…镇子。'
  ],
  LAZY: [
    '能躺着就别坐着。',
    '今天就先这样吧……',
    '我已经达到工作极限了（瘫）。',
    '别叫醒我。'
  ]
}

// 给定居民 + 当天的"日期种子"，返回一句台词（同一天稳定）
export function dailyQuote(citizen, daySeed) {
  const rng = seededRandom(hashSeed(citizen.id + ':' + daySeed))
  const pool = []
  pool.push(...QUOTES.COMMON)
  if (QUOTES[citizen.personalityId]) pool.push(...QUOTES[citizen.personalityId])
  return pickFrom(pool, rng)
}

// 短气泡台词（点居民时随机一句，不稳定）
export function randomQuote(citizen) {
  const pool = QUOTES.COMMON.concat(QUOTES[citizen.personalityId] || [])
  return pickFrom(pool)
}
