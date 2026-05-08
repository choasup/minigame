# 接金币躲炸弹（微信小游戏）

一个用纯 Canvas 绘制、零素材依赖的微信小游戏 Demo。

## 玩法
- 手指在屏幕上滑动，控制底部的篮子左右移动。
- 接住从天而降的金币（+1）和宝石（+5）。
- 躲开炸弹，被砸到会扣 1 颗心，3 颗心耗尽则游戏结束。
- 随着时间推进，掉落速度和频率会逐渐加快。
- 历史最高分会保存到本地。

## 目录结构
```
.
├── game.js                    # 入口，引入 src/main.js
├── game.json                  # 小游戏运行配置
├── project.config.json        # 微信开发者工具项目配置
├── project.private.config.json
└── src/
    ├── main.js                # 游戏主循环 / 场景 / HUD
    ├── player.js              # 篮子（玩家）
    ├── item.js                # 金币 / 宝石 / 炸弹
    └── utils.js               # 屏幕信息、随机数、碰撞、本地存储
```

## 本地运行
1. 安装并打开「微信开发者工具」。
2. 选择「导入项目」，目录选择本仓库根目录。
3. AppID 选择「测试号」即可（`project.config.json` 中默认 `touristappid`）。
4. 项目类型选择「小游戏」。
5. 点击「编译」即可在模拟器中试玩。

## 调整与扩展
- 难度：在 `src/main.js` 中调整 `spawnInterval` 的衰减速度，或 `Item` 构造函数中的下落速度。
- 道具：在 `src/item.js` 的 `TYPES` 中加权重，或新增类型。
- 美术：当前使用 Canvas 绘制几何图形，可换成 `wx.createImage()` 加载位图素材。
