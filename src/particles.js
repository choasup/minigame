// 极简粒子系统：在主循环里 update + draw

const ps = []

export function spawn(x, y, opts = {}) {
  const {
    count = 12,
    color = '#ffd54a',
    speed = 80,
    spread = Math.PI * 2,
    life = 0.6,
    size = 3,
    gravity = 200,
    angleBase = -Math.PI / 2,
    text = null
  } = opts
  for (let i = 0; i < count; i++) {
    const ang = angleBase + (Math.random() - 0.5) * spread
    const sp = speed * (0.6 + Math.random() * 0.8)
    ps.push({
      x, y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: life * (0.7 + Math.random() * 0.6),
      age: 0,
      color, size, gravity, text
    })
  }
}

export function spawnText(x, y, text, color = '#ffd54a') {
  ps.push({
    x, y, vx: 0, vy: -40,
    life: 1.2, age: 0,
    color, size: 16, gravity: -10, text,
    isFloater: true
  })
}

export function update(dt) {
  for (const p of ps) {
    p.age += dt
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vy += p.gravity * dt
  }
  // 反向擦除（O(n) ok）
  for (let i = ps.length - 1; i >= 0; i--) {
    if (ps[i].age >= ps[i].life) ps.splice(i, 1)
  }
}

export function draw(ctx) {
  for (const p of ps) {
    const a = 1 - p.age / p.life
    ctx.globalAlpha = Math.max(0, a)
    if (p.text) {
      ctx.fillStyle = p.color
      ctx.font = `bold ${p.size}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(p.text, p.x, p.y)
    } else {
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size * (0.7 + a * 0.4), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1
}

export function clearAll() { ps.length = 0 }
