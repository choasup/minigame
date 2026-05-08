// 在 Node 下烟囱测试不依赖 wx 的纯逻辑模块。
// 用法：node --experimental-vm-modules scripts/smoke.mjs
// 我们 stub 出 wx，再动态 import town.js / citizens.js / dialog.js。

globalThis.wx = {
  getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 667, pixelRatio: 2, screenHeight: 667, safeArea: { bottom: 667 } }),
  setStorageSync: () => {},
  getStorageSync: () => '',
  removeStorageSync: () => {},
  onTouchStart: () => {},
  onTouchMove: () => {},
  onTouchEnd: () => {},
  onHide: () => {},
  createCanvas: () => ({ width: 0, height: 0, getContext: () => ({}) })
}

const { Town } = await import('../src/town.js')
const { genCitizen, getPersonality, tickCitizen, greetCitizen, xpToNextLevel } = await import('../src/citizens.js')
const { dailyQuote, randomQuote } = await import('../src/dialog.js')
const { BLOCK_TYPES } = await import('../src/blocks.js')
const { ensureTask, bumpMetric, claimTask, pickDailyTask } = await import('../src/tasks.js')
const { spawnVisitor, isVisitorExpired, welcomeVisitor, pickNextVisitorAt } = await import('../src/visitor.js')

let pass = 0, fail = 0
function assert(cond, msg) {
  if (cond) { pass++; console.log('  ✓', msg) }
  else { fail++; console.log('  ✗', msg) }
}

console.log('--- Town ---')
const town = new Town()
town.bootstrap()
assert(town.coins === 150, 'bootstrap 给 150 金币')
assert(town.citizenList().length === 2, '出生镇有 2 位居民（村长 + 老王）')
assert(town.countHouses() === 2, '初始有 2 座房子')
assert(town.citizenList().some(c => c.name === '村长'), '有村长')
assert(town.citizenList().some(c => c.name === '老王'), '有老王邻居')

const before = town.coins
const r = town.place(0, 0, 'TREE')
assert(r.ok === true, '可以在空格放置 TREE')
assert(town.coins === before - 10, '放置 TREE 扣 10 金币')

const r2 = town.place(0, 0, 'TREE')
assert(r2.ok === false, '同一格不能再放')

const beforeHouse = town.coins
const r3 = town.place(7, 9, 'HOUSE')
assert(r3.ok === true && r3.citizen, '放置 HOUSE 自动生成居民')
assert(town.coins === beforeHouse - 50, '放置 HOUSE 扣 50 金币')
assert(town.citizenList().length === 3, '居民数变 3（村长 + 老王 + 新居民）')

const beforeRemove = town.coins
const rm = town.remove(0, 0)
assert(rm.ok, '可以拆除')
assert(town.coins === beforeRemove + 5, '拆除返还 50%（5）')

console.log('--- Earn rate ---')
const baseRate = town.earnRate()
console.log('  earnRate =', baseRate.toFixed(3))
assert(baseRate > 0, '收益率为正')

console.log('--- Citizens & dialogue ---')
const seenP = new Set()
for (let i = 0; i < 30; i++) {
  const cz = genCitizen('seed-' + i)
  assert(typeof cz.name === 'string' && cz.name.length > 0, `居民 ${i} 有名字: ${cz.name}`)
  const p = getPersonality(cz.personalityId)
  assert(p && p.name, `性格映射 ${i}: ${p.name}`)
  seenP.add(cz.personalityId)
  const q = dailyQuote(cz, 12345)
  assert(typeof q === 'string' && q.length > 0, `每日台词 ${i}: ${q}`)
}
assert(seenP.size >= 4, `相邻种子也能覆盖到至少 4 种性格（实际 ${seenP.size}）: ${[...seenP].join(',')}`)

console.log('--- Same daily quote for same day ---')
const cz = genCitizen('stable-seed')
const q1 = dailyQuote(cz, 100)
const q2 = dailyQuote(cz, 100)
const q3 = dailyQuote(cz, 101)
assert(q1 === q2, '同一天同一居民台词稳定')
assert(typeof q3 === 'string', '换天台词正常生成')

console.log('--- Block types ---')
const ids = Object.keys(BLOCK_TYPES)
assert(ids.length === 6, '6 种方块: ' + ids.join(','))
const housing = ids.filter(i => BLOCK_TYPES[i].isHouse)
assert(housing.length === 1 && housing[0] === 'HOUSE', '只有 HOUSE 是房屋')

console.log('--- Mood / XP / Greet ---')
const moody = genCitizen('moody-1')
assert(moody.mood === 80, '初始心情 80')
assert(moody.level === 1, '初始等级 1')
const initXp = xpToNextLevel(1)
assert(initXp === 50, 'L1->2 需要 50 xp')
const r1 = tickCitizen(moody, 60)  // 60 秒 → 60 xp（普通性格）or 更多
assert(moody.xp >= 0, '应有 xp 累积或升级（实际 xp=' + moody.xp + ', lv=' + moody.level + ')')
assert(moody.level >= 2, 'Lv 应该至少升到 2')
const moodBefore = moody.mood
const g1 = greetCitizen(moody, 1000)
assert(g1.ok, '可以打招呼')
assert(moody.mood > moodBefore, '心情提升')
const g2 = greetCitizen(moody, 1500)
assert(!g2.ok, '冷却期内打招呼失败')
const g3 = greetCitizen(moody, 1000 + 31000)
assert(g3.ok, '冷却结束后可再打招呼')

console.log('--- Earn rate scales with mood/level ---')
const town2 = new Town()
town2.bootstrap()
const v0 = town2.earnRate()
const founder = town2.citizenList()[0]
founder.mood = 100; founder.level = 5
const v1 = town2.earnRate()
assert(v1 > v0, `心情/等级提升后产出更高（${v0.toFixed(2)} → ${v1.toFixed(2)}）`)

console.log('--- Tasks ---')
const holder = {}
const task = ensureTask(holder, 1)
assert(task && task.goal > 0, '生成任务: ' + task.text)
const taskAgain = ensureTask(holder, 1)
assert(taskAgain === task, '同一日返回同一任务')
const taskNextDay = ensureTask(holder, 2)
assert(taskNextDay !== task, '换日刷新任务')

const tk = pickDailyTask(42)
tk.metric = 'placeTree'; tk.goal = 2
assert(bumpMetric(tk, 'placeHouse', 1) === false, '不匹配 metric 不计数')
assert(bumpMetric(tk, 'placeTree', 1) === false, '差 1 还没完成')
const done = bumpMetric(tk, 'placeTree', 1)
assert(done === true, '达成目标返回 true')
const reward = claimTask(tk)
assert(reward > 0, '可以领取奖励 +' + reward)
assert(claimTask(tk) === 0, '不能重复领取')

console.log('--- Visitor ---')
const visitor = spawnVisitor(town, 0)
assert(visitor.visitorOrigin && visitor.name, '访客有出处和名字: ' + visitor.visitorOrigin + '/' + visitor.name)
assert(visitor.expiresAt > Date.now(), '访客有过期时间')
assert(!isVisitorExpired(visitor, Date.now()), '当下未过期')
assert(isVisitorExpired(visitor, Date.now() + 60_000), '60 秒后过期')
const wr = welcomeVisitor(visitor)
assert(wr.coins > 0, '挽留有金币奖励: ' + wr.coins)
assert(typeof wr.note === 'string' && wr.note.length > 0, '有明信片文案')
const next = pickNextVisitorAt(Date.now())
assert(next > Date.now() + 60_000 - 1, '下次访客至少在 60 秒后')

console.log('--- Serialize roundtrip ---')
const json = JSON.stringify(town.toJSON())
const t2 = Town.fromJSON(JSON.parse(json))
assert(t2.coins === town.coins, '反序列化金币一致')
assert(t2.citizenList().length === town.citizenList().length, '反序列化居民数一致')
const j2 = JSON.parse(json)
assert(!Object.values(j2.citizens).some(c => c._walk), 'toJSON 已剔除 _walk')

console.log('\n' + (fail === 0 ? '✅ 全部通过' : `❌ ${fail} 失败`) + ` (${pass}/${pass + fail})`)
process.exit(fail === 0 ? 0 : 1)
