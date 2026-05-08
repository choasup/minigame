// 小镇状态：网格 / 居民 / 经济
// 序列化结构：
// {
//   version, coins, day, lastSeenAt, cols, rows,
//   cells: [[{type, citizenId} | null]],
//   citizens: { id: Citizen },
//   inventory: { HOUSE: n, TREE: n, ... }   // 已购买未放置的方块
// }

import { BLOCK_TYPES } from './blocks.js'
import { genCitizen, getPersonality, tickCitizen } from './citizens.js'

const VERSION = 1
const DEFAULT_COLS = 8
const DEFAULT_ROWS = 10

// 离线收益封顶（秒）
const OFFLINE_CAP = 8 * 3600

export class Town {
  constructor() {
    this.version = VERSION
    this.cols = DEFAULT_COLS
    this.rows = DEFAULT_ROWS
    this.coins = 100
    this.day = 1
    this.lastSeenAt = Date.now()
    this.cells = []
    this.citizens = {}
    this.inventory = {}
    this._initEmpty()
  }

  _initEmpty() {
    this.cells = Array.from({ length: this.rows }, () =>
      Array.from({ length: this.cols }, () => null)
    )
  }

  // === 序列化 ===
  toJSON() {
    // 去掉运行时字段（_walk 等）
    const slim = {}
    for (const [id, cz] of Object.entries(this.citizens)) {
      const { _walk, ...rest } = cz
      slim[id] = rest
    }
    return {
      version: this.version,
      cols: this.cols,
      rows: this.rows,
      coins: this.coins,
      day: this.day,
      lastSeenAt: this.lastSeenAt,
      cells: this.cells,
      citizens: slim,
      inventory: this.inventory
    }
  }

  static fromJSON(data) {
    const t = new Town()
    if (!data || data.version !== VERSION) return t
    t.cols = data.cols || DEFAULT_COLS
    t.rows = data.rows || DEFAULT_ROWS
    t.coins = data.coins || 0
    t.day = data.day || 1
    t.lastSeenAt = data.lastSeenAt || Date.now()
    t.cells = data.cells || []
    t.citizens = data.citizens || {}
    t.inventory = data.inventory || {}
    // 兜底：补全网格
    if (t.cells.length !== t.rows) t._initEmpty()
    return t
  }

  // === 出生镇（首次启动） ===
  bootstrap() {
    this.coins = 150

    // 1) 中心：村长的小屋
    const cx = Math.floor(this.cols / 2) - 1
    const cy = Math.floor(this.rows / 2)
    this._placeHouseWithCitizen(cx, cy, '村长', 'CHILL', 'founder-' + Date.now())

    // 2) 旁边再放一个邻居（不同性格，让玩家立刻看到差异）
    if (cx + 2 < this.cols) {
      this._placeHouseWithCitizen(cx + 2, cy, '老王', 'HAPPY', 'neighbor-' + Date.now())
    }

    // 3) 撒一些装饰让首屏不空旷
    const decorations = [
      { c: cx - 1, r: cy - 1, type: 'TREE' },
      { c: cx + 1, r: cy + 1, type: 'GARDEN' },
      { c: cx + 1, r: cy - 1, type: 'LAMP' },
      { c: cx - 1, r: cy + 1, type: 'TREE' },
      { c: cx, r: cy + 1, type: 'ROAD' },
      { c: cx + 1, r: cy, type: 'ROAD' }
    ]
    for (const d of decorations) {
      if (this.inBounds(d.c, d.r) && !this.cell(d.c, d.r)) {
        this._placeRaw(d.c, d.r, d.type)
      }
    }
  }

  _placeHouseWithCitizen(c, r, name, personalityId, seedKey) {
    if (!this.inBounds(c, r) || this.cell(c, r)) return
    this._placeRaw(c, r, 'HOUSE')
    const cell = this.cells[r][c]
    const cz = genCitizen(seedKey)
    if (name) cz.name = name
    if (personalityId) cz.personalityId = personalityId
    cz.col = c; cz.row = r
    this.citizens[cz.id] = cz
    cell.citizenId = cz.id
    return cz
  }

  // === 操作 ===
  inBounds(c, r) {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows
  }

  cell(c, r) {
    if (!this.inBounds(c, r)) return null
    return this.cells[r][c]
  }

  _placeRaw(c, r, typeId) {
    this.cells[r][c] = { type: typeId }
    return this.cells[r][c]
  }

  /**
   * 放置方块。返回 { ok, reason, citizen? }
   * 优先使用库存（inventory），库存为 0 时尝试用金币购买。
   */
  place(c, r, typeId) {
    if (!this.inBounds(c, r)) return { ok: false, reason: '越界' }
    if (this.cells[r][c]) return { ok: false, reason: '该格子已有方块' }
    const def = BLOCK_TYPES[typeId]
    if (!def) return { ok: false, reason: '未知方块' }

    const fromInv = (this.inventory[typeId] || 0) > 0
    if (!fromInv) {
      if (this.coins < def.cost) return { ok: false, reason: '金币不足' }
      this.coins -= def.cost
    } else {
      this.inventory[typeId] -= 1
    }

    const cell = this._placeRaw(c, r, typeId)
    let citizen = null
    if (def.isHouse) {
      const seed = `cz-${Date.now()}-${c}-${r}-${Math.floor(Math.random() * 1e6)}`
      citizen = genCitizen(seed)
      citizen.col = c; citizen.row = r
      this.citizens[citizen.id] = citizen
      cell.citizenId = citizen.id
    }
    return { ok: true, citizen }
  }

  /**
   * 拆除方块。返还 50% 金币；若是房子，对应居民也会消失。
   */
  remove(c, r) {
    if (!this.inBounds(c, r)) return { ok: false }
    const cell = this.cells[r][c]
    if (!cell) return { ok: false, reason: '空格子' }
    const def = BLOCK_TYPES[cell.type]
    if (def) this.coins += Math.floor(def.cost * 0.5)
    if (cell.citizenId) delete this.citizens[cell.citizenId]
    this.cells[r][c] = null
    return { ok: true }
  }

  // === 经济 ===
  /**
   * 收益率：基础 0.5/s/居民 × 性格系数 ×（1 + 装饰加成总和），夜晚路灯额外加成
   */
  earnRate(now = Date.now()) {
    const citizens = Object.values(this.citizens)
    if (citizens.length === 0) return 0

    let bonus = 0
    let lampCount = 0
    for (const row of this.cells) {
      for (const cell of row) {
        if (!cell) continue
        const def = BLOCK_TYPES[cell.type]
        if (!def) continue
        bonus += def.bonus || 0
        if (cell.type === 'LAMP') lampCount += 1
      }
    }
    const isNight = isNightTime(now)
    if (isNight) bonus += lampCount * 0.05 // 夜晚路灯额外 +5%

    let rate = 0
    for (const cz of citizens) {
      const p = getPersonality(cz.personalityId)
      // 等级加成：每级 +5%；心情加成：mood/100 系数 [0.5, 1.5]
      const lvlBoost = 1 + (cz.level - 1) * 0.05
      const moodBoost = 0.5 + (cz.mood / 100)        // mood=100 → 1.5x；mood=0 → 0.5x
      rate += 0.5 * p.bonus * lvlBoost * moodBoost * (1 + bonus)
    }
    return rate
  }

  /**
   * 应用从 lastSeenAt 到 now 的离线/在线收益（封顶 8h）
   */
  tick(now = Date.now()) {
    const dtSec = Math.max(0, (now - this.lastSeenAt) / 1000)
    const capped = Math.min(dtSec, OFFLINE_CAP)
    const earned = capped * this.earnRate(now)
    this.coins += earned

    // 每位居民：经验 + 心情自然回落
    let totalLevelUps = 0
    for (const cz of this.citizenList()) {
      const r = tickCitizen(cz, capped)
      totalLevelUps += r.leveledUp
    }

    this.lastSeenAt = now
    this.day = Math.max(1, Math.floor((now - this._epoch()) / 60000) + 1)
    return { earned, levelUps: totalLevelUps }
  }

  _epoch() {
    // 用 lastSeenAt 倒推一个稳定的"游戏元年"，避免 day 跳变
    if (!this._cachedEpoch) this._cachedEpoch = this.lastSeenAt - (this.day - 1) * 60000
    return this._cachedEpoch
  }

  citizenList() {
    return Object.values(this.citizens)
  }

  countHouses() {
    let n = 0
    for (const row of this.cells) for (const c of row) if (c && BLOCK_TYPES[c.type] && BLOCK_TYPES[c.type].isHouse) n++
    return n
  }
}

// 一天分昼夜各 30 秒（游戏内时间），用于驱动昼夜
export function isNightTime(now = Date.now()) {
  const t = (now / 1000) % 60
  return t >= 30
}

export function dayPhase(now = Date.now()) {
  // 0 ~ 1 在一天内的位置；0=黎明，0.25=正午，0.5=黄昏，0.75=深夜
  return ((now / 1000) % 60) / 60
}
