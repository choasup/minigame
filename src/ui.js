// 通用 UI 绘制工具

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function drawPanel(ctx, x, y, w, h, opts = {}) {
  const {
    fill = 'rgba(20, 30, 60, 0.92)',
    stroke = 'rgba(255,255,255,0.15)',
    radius = 16,
    shadow = true
  } = opts
  ctx.save()
  if (shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = 16
    ctx.shadowOffsetY = 4
  }
  ctx.fillStyle = fill
  roundRect(ctx, x, y, w, h, radius)
  ctx.fill()
  ctx.restore()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1
    roundRect(ctx, x, y, w, h, radius)
    ctx.stroke()
  }
}

export function drawButton(ctx, btn, label, opts = {}) {
  const {
    fill = '#ffd54a',
    text = '#1b2a4a',
    fontSize = 22,
    bold = true,
    radius = 14,
    disabled = false,
    icon = null
  } = opts
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 2
  ctx.fillStyle = disabled ? '#888' : fill
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, radius)
  ctx.fill()
  ctx.restore()

  ctx.fillStyle = disabled ? '#ddd' : text
  ctx.font = `${bold ? 'bold ' : ''}${fontSize}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText((icon ? icon + ' ' : '') + label, btn.x + btn.w / 2, btn.y + btn.h / 2)
}

export function drawText(ctx, text, x, y, opts = {}) {
  const {
    color = '#fff',
    size = 16,
    bold = false,
    align = 'left',
    baseline = 'top',
    shadow = false
  } = opts
  ctx.fillStyle = color
  ctx.font = `${bold ? 'bold ' : ''}${size}px sans-serif`
  ctx.textAlign = align
  ctx.textBaseline = baseline
  if (shadow) {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.4)'
    ctx.shadowBlur = 4
    ctx.shadowOffsetY = 1
  }
  ctx.fillText(text, x, y)
  if (shadow) ctx.restore()
}

// 简易像素绘制：把 8x8 / 16x16 像素图整数缩放到指定大小
// pattern: 行字符串数组，每个字符对应 palette key 或空格
export function drawPixelArt(ctx, pattern, palette, x, y, scale) {
  for (let r = 0; r < pattern.length; r++) {
    const row = pattern[r]
    for (let c = 0; c < row.length; c++) {
      const ch = row[c]
      const color = palette[ch]
      if (!color) continue
      ctx.fillStyle = color
      ctx.fillRect(x + c * scale, y + r * scale, scale, scale)
    }
  }
}
