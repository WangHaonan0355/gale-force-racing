# 疾风 GALE FORCE · 3D 赛车

> 浏览器里的 3D Racing：7 条赛道、7 种玩法、12 款车，完整驾驶模拟 + 生涯模式。纯前端单页游戏，打开就能玩。

**在线试玩：** <https://wanghaonan0355.github.io/gale-force-racing/web/>

![海岸赛道](shots/coast.jpg)

## 有什么

| | |
|---|---|
| 赛道 | 7 条：疾风竞技场 / 海岸环线 / 翡翠森林 / 天际都市 / 赤焰峡谷 / 极寒雪峰 / 熔岩炼狱 |
| 玩法 | 锦标赛、快速比赛、计时赛（幽灵车）、漂移赛、淘汰赛、检查点、追缉 |
| 车辆 | 12 款，9 款豪车皮肤，5 类改装 × 5 级 |
| 成长 | 车手之路 12 关、青铜 → 极速车神 7 段位、每日任务、今日对决 |

![主菜单](shots/menu.jpg)

## 驾驶手感

- 6 挡变速箱 + 转速扭矩曲线 + 换挡时间 / 顿挫 + 发动机制动 + 断油限转；自动挡 / 手动挡
- 驾驶辅助可调：转向辅助（关 / 标准 / 强）、ABS、ESP（拉手刹漂移时自动退出）
- 手柄与触屏按键均支持

## 画面

- 真实渲染素材：Poly Haven CC0 PBR 贴图、3 套 2K HDRI 天空（白天 / 黄昏 / 夜晚）、真实树木岩石模型面片、Ferrari 458 车模
- 后期：ACES 色调映射、调色、泛光、暗角、胶片颗粒、FXAA，画质四档 + 自动
- 动效：轮胎烟 / 尘土 / 水雾、胎痕、火花、氮气尾焰、速度线、镜头抖动、速度 FOV

| 城市追逐 | 雪地追缉 |
|---|---|
| ![城市追逐](shots/city_chase.jpg) | ![雪地追缉](shots/snow_pursuit.jpg) |

| 车库 | 漂移 |
|---|---|
| ![车库](shots/garage.jpg) | ![漂移](shots/drift.jpg) |

## 操作

| 按键 | 作用 |
|---|---|
| W / ↑ | 油门 |
| S / ↓ | 刹车（停稳后倒车） |
| A D / ← → | 转向 |
| 空格 | 手刹漂移 |
| Shift / N | 氮气 |
| E / Q | 手动升 / 降挡 |
| C | 切换镜头 |
| R | 回到赛道 |
| Esc / P | 暂停 |
| M | 静音 |

## 目录

```
gale-force-racing/
├── web/                 ← 可直接玩的网页版（index.html + 素材）
├── src/                   游戏源码（驾驶、AI、赛道生成、HUD、UI…）
├── vendor/                打包用的 three.js
├── tools/                 素材下载 / 打包 / 构建脚本
├── test/                  自测脚本
├── shots/                 游戏截图
└── README.md
```

## 本地运行

直接双击 `web/index.html` 即可；或者起一个静态服务器：

```bash
cd web
python -m http.server 8080
# 打开 http://localhost:8080/
```

## 重新打包

```bash
node test/build.js         # → build/game.html
python tools/package.py    # → web/ 与 android/assets/
```

## 大文件说明

- 单文件离线版 `疾风赛车.html`（149 MB）、安卓 APK（104 MB）、完整素材源（3 GB）没有放进仓库（超过 GitHub 单文件限制），用上面的脚本可本地重新生成。

## 素材与许可

代码以 MIT 许可开源，见 [LICENSE](LICENSE)。第三方素材：

- 贴图 / HDRI / 植被与岩石模型：[Poly Haven](https://polyhaven.com)（CC0）
- 引擎循环音、撞击音效、音乐：OpenGameArt（CC0）
- Ferrari 458 模型：three.js 示例素材 `examples/models/gltf/ferrari.glb`（经减面处理）
- 字体：Russo One、Barlow Condensed（SIL OFL 1.1）

---

*从驾驶物理到赛道生成、从车模减面到后处理，全部自己搭起来的一次完整游戏工程练习。*
