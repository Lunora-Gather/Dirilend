<div align="center">
  <a href="https://lunora-gather.github.io/Dirilend/"><img src="public/apple-touch-icon.png" width="72" alt="DIRILEND"></a>
  <h1>DIRILEND · 借向而行</h1>
  <p><strong>把「向右」借出去，你还能怎么往右走？</strong></p>
  <p><em>Lend a direction. Ride across the gap. Take it back.</em></p>
  <p>
    <a href="https://lunora-gather.github.io/Dirilend/"><strong>立即试玩 ↗</strong></a>
    &nbsp; · &nbsp; <a href="https://lunora-gather.github.io/Dirilend/demo/dirilend-demo.mp4">19 秒演示</a>
    &nbsp; · &nbsp; <a href="docs/guide.md">玩法与关卡</a>
    &nbsp; · &nbsp; <a href="docs/development.md">开发指南</a>
  </p>
  <a href="https://lunora-gather.github.io/Dirilend/"><img src="docs/start.jpg" width="100%" alt="第一关初次借力。白球与绿色出口之间隔着一道缺口，蓝色托盘停在缺口左侧。"></a>
  <p><sub>01　初次借力　 ·　 6 回合可解</sub></p>
</div>

## 四枚方向键，一条回家的路

你和棋盘上的托盘共用 **↑ → ↓ ←**。把 **→** 借给蓝色托盘，它就会每回合向右走一格。你暂时失去了向右走的能力，却可以站在它上面，搭它穿过脚下的虚空。

到岸后，记得把 **→** 收回来。只有带齐四个方向，绿色出口才会放行。

<details>
<summary><strong>第一关卡住了？展开看六步解法</strong></summary>

<br>

| 回合 | 操作 | 棋盘上发生了什么 |
| :---: | --- | --- |
| 1–2 | 向右走两格 | 白球站上蓝色托盘 |
| 3 | 选中托盘，借出 → | 托盘载着白球滑到缺口上方 |
| 4 | 等待 | 托盘继续向右，抵达对岸 |
| 5 | 收回 → | 托盘停住，你重新拥有四个方向 |
| 6 | 向右走一格 | 抵达出口 |

</details>

## 从一座断桥到五台托盘

**5 章 · 36 关**。从第一次搭乘，到让两台联动托盘同时启程，最后在一片虚空上规划多次换乘。每一关都用求解器验证过，全部按最短路线走完需要 **531 回合**。

![第 27 关五接力，三台横向托盘与两台纵向托盘分布在白球与出口之间](public/preview.jpg)

| 模式 | 目标 | 回合与重试 |
| --- | --- | --- |
| **标准** | 找到自己的路线 | 无限撤销，可提示、复盘和从中途重试 |
| **挑战** | 把路线压缩到最短解附近 | 最短解加 2 回合，最多重来 3 次，不可撤销 |
| **每日** | 在同一张地图上选择一种托盘布局 | 三档分别多给 6、4、2 回合，可重来，不可撤销 |

**每章还藏着一间秘境。** 通关整章后，点章节名旁的 ✦ 进入。门上写着 →，就得先把 → 借出去。门开了，你又该怎么往右走？解开后再试试「不等待」，看看能否靠借出和收回控制节奏。

每日题库有 **18 张地图、54 种布局**，按本地日期轮换。战役与每日挑战分别保存进度，随时可以切回来。

## 在掌心，也在键盘上

<p align="center">
  <img src="docs/linked.jpg" width="34%" alt="深色模式，第 14 关对渡。两台带链环的纵向托盘需要同时启动。">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/finale.jpg" width="34%" alt="浅色模式，第 36 关归墟。横向和纵向托盘之间隔着大片虚空。">
  <br>
  <sub>14　对渡　 ·　 深色　　　　36　归墟　 ·　 浅色</sub>
</p>

**触屏**　点按方向键移动。靠近托盘后，点控制台上的托盘按钮。借出和收回都先点一次预览，再点一次确认。标准模式下，点灯泡先看线索，再点一次预览下一步。首关会直接示范。

**键盘**　用方向键或 <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 移动，<kbd>Space</kbd> 等待。用 <kbd>Q</kbd> / <kbd>E</kbd> 选托盘，<kbd>1</kbd>–<kbd>4</kbd> 对应 ↑ → ↓ ←，<kbd>0</kbd> 收回。标准模式可用 <kbd>H</kbd> 提示、<kbd>Z</kbd> 撤销。

支持简体中文、繁體中文和 English。无需登录，进度保存在当前浏览器中。换设备或清空网站数据后，进度不会自动恢复。

## 本地运行

使用 Node.js 22.13 以上的 22.x 版本或 Node.js 24 及以上版本。

```sh
git clone https://github.com/Lunora-Gather/Dirilend.git
cd Dirilend
npm ci
npm run dev
```

[规则引擎](src/engine/engine.ts) 与 [最短路径求解器](src/engine/solver.ts) 共用同一套回合规则。React 负责呈现棋盘，Web Worker 在后台计算提示。运行 `npm run build` 即可生成静态站点。

[开发与验证](docs/development.md) · [关卡数据](src/levels/levels.json) · [发布记录](https://github.com/Lunora-Gather/Dirilend/actions/workflows/pages.yml)
