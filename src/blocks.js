// 方块定义。每种方块用 16x16 像素图绘制，支持任意整数缩放。
// 含义：isHouse=true 的方块会自动产生一位居民；hasBonus=true 提供心情加成。

import { drawPixelArt } from './ui.js'

const PAL = {
  // 通用调色板
  '.': null,
  '#': '#1c2238',
  // 草地基调
  'g': '#3aa84a',
  'G': '#2c8a3a',
  // 木质
  'w': '#a16640',
  'W': '#7a4a2a',
  // 屋顶
  'r': '#c0392b',
  'R': '#922a1f',
  'y': '#ffd54a',
  // 蓝色（水/喷泉）
  'b': '#5cb8ff',
  'B': '#2980b9',
  'l': '#e8f4ff',
  // 灰
  's': '#9aa0a6',
  'S': '#5f6470',
  // 树
  't': '#3aa84a',
  'T': '#1f6e2c',
  'u': '#7a4a2a',
  // 花
  'p': '#ff7ab6',
  'P': '#d6488f',
  'o': '#ffe16e',
  // 灯
  'k': '#2c2c2c',
  'K': '#000000'
}

// 16×16 像素图（用字符表示一个像素）
const ART = {
  HOUSE: [
    '................',
    '.......rrrr.....',
    '......rRRrr.....',
    '.....rRRrrrr....',
    '....rRRrrrrrr...',
    '...rRRrrrrrrrr..',
    '..rRRrrrrrrrrrr.',
    '.rrrrrrrrrrrrrr.',
    '.wwwwwwwwwwwwww.',
    '.wWyywWWWWWyyWw.',
    '.wWyywWWWWWyyWw.',
    '.wWWWwwwwwwWWWw.',
    '.wWWWwWWWWWWWWw.',
    '.wWWWwWWWWWWWWw.',
    '.wWWWwWWWWWWWWw.',
    '.wwwwwwwwwwwwww.'
  ],
  TREE: [
    '................',
    '.......tt.......',
    '......tttt......',
    '.....tttTtt.....',
    '....ttTttttt....',
    '...tttttTtttt...',
    '..tttTtttttTtt..',
    '..tttttTtttttt..',
    '...ttTttttttt...',
    '....tttTtttt....',
    '.....ttTttt.....',
    '......ttt.......',
    '.......uu.......',
    '.......uu.......',
    '......uuuu......',
    '.....uuuuuu.....'
  ],
  FOUNTAIN: [
    '................',
    '......l..l......',
    '....l.lbbl.l....',
    '.....lbBBbl.....',
    '...l.bBllBb.l...',
    '...lbBlllBBbl...',
    '....lbBBBBbl....',
    '..ssssssssssss..',
    '.sSSSSSSSSSSSSs.',
    '.sSbBbBbBbBbBSs.',
    '.sSBbBbBbBbBbSs.',
    '.sSSSSSSSSSSSSs.',
    '..ssssssssssss..',
    '...gggggggggg...',
    '...GGGGGGGGGG...',
    '................'
  ],
  ROAD: [
    '................',
    'ssssssssssssssss',
    'sSSSSSSSSSSSSSSs',
    'sSSSSSSSSSSSSSSs',
    'sSyyyySSSSyyyySs',
    'sSyyyySSSSyyyySs',
    'sSSSSSSSSSSSSSSs',
    'sSSSSSSSSSSSSSSs',
    'sSyyyySSSSyyyySs',
    'sSyyyySSSSyyyySs',
    'sSSSSSSSSSSSSSSs',
    'sSSSSSSSSSSSSSSs',
    'sSyyyySSSSyyyySs',
    'sSyyyySSSSyyyySs',
    'sSSSSSSSSSSSSSSs',
    'ssssssssssssssss'
  ],
  GARDEN: [
    '................',
    '...p.....o......',
    '..pPp...oOo.p...',
    '...p..p..o.pPp..',
    '......pPp...p...',
    '...o...p...o....',
    '..oOo.....oOo...',
    '...o.p.....o....',
    '....pPp..p......',
    '.....p..pPp.....',
    '..o......p...o..',
    '.oOo........oOo.',
    '..o..........o..',
    'ggggggggggggggg.',
    'GGGGGGGGGGGGGGG.',
    '................'
  ],
  LAMP: [
    '.......yy.......',
    '......yyyy......',
    '.....yoyoyy.....',
    '....yoyyyoyy....',
    '....yyyyyyyy....',
    '.....yyyyyy.....',
    '......kkkk......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '.......kk.......',
    '......KKKK......',
    '.....KKKKKK.....',
    '................'
  ]
}

// 草地底图（每个 cell 都铺一张）
const GRASS = [
  'gggggggggggggggg',
  'gGgggggggggGgggg',
  'ggggggGgggggggGg',
  'ggGgggggggggggGg',
  'gggggggGgggggggg',
  'ggggggggggggGggg',
  'GgggggggGgggggGg',
  'ggggGgggggggGggg',
  'gggggggggggggggg',
  'gGggGggggggGgggg',
  'gggggggGggggggGg',
  'ggGgggggggGggggg',
  'gggggGggggggggGg',
  'gggggggggGggggGg',
  'ggGgggggggggGggg',
  'gggggggggggggggg'
]

export const BLOCK_TYPES = {
  HOUSE:    { id: 'HOUSE',    name: '小屋',   cost: 50,  isHouse: true,  bonus: 0,    desc: '住进 1 位居民' },
  TREE:     { id: 'TREE',     name: '小树',   cost: 10,  isHouse: false, bonus: 0.05, desc: '+5% 心情加成' },
  GARDEN:   { id: 'GARDEN',   name: '花园',   cost: 30,  isHouse: false, bonus: 0.15, desc: '+15% 心情加成' },
  FOUNTAIN: { id: 'FOUNTAIN', name: '喷泉',   cost: 80,  isHouse: false, bonus: 0.30, desc: '+30% 心情加成' },
  ROAD:     { id: 'ROAD',     name: '小路',   cost: 5,   isHouse: false, bonus: 0,    desc: '装饰用，超便宜' },
  LAMP:     { id: 'LAMP',     name: '路灯',   cost: 20,  isHouse: false, bonus: 0.08, desc: '夜晚提供 +8% 心情' }
}

export function drawGrass(ctx, x, y, size) {
  drawPixelArt(ctx, GRASS, PAL, x, y, size / 16)
}

export function drawBlock(ctx, typeId, x, y, size, time = 0) {
  const art = ART[typeId]
  if (!art) return
  const scale = size / 16
  // 简单 hover 抖动：建筑物轻微上下浮动 1px
  let oy = 0
  if (typeId === 'HOUSE') oy = Math.sin(time * 1.5 + x * 0.01) * 0.6
  drawPixelArt(ctx, art, PAL, x, y + oy, scale)
}

export const BLOCK_PALETTE = PAL
