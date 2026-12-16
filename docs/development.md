# 开发与验证

[返回首页](../README.md) · [关卡与规则](guide.md)

## 运行

```sh
npm ci          # 安装依赖（Node ^22.13.0 || >=24）
npm run dev     # 本地开发预览（Vite，loopback）
npm test        # 规则引擎与策略验收测试（vitest）
npm run audit   # 关卡策略审计：BFS 最短解 + 机制消融（限制为单键或双键、禁止同回合多托盘移动、逐个移除托盘）
npm run build   # 类型检查 + 静态产物 dist/
npm run preview # 预览生产产物
npx playwright-core install webkit  # 首次验收或 Playwright 升级后安装匹配的 WebKit
npm run qa      # 在已有 dist/ 上启动临时本地预览，用后台 WebKit 验收，结束后自动关闭
npm run verify  # 依次运行测试、关卡审计、类型检查、生产构建和 WebKit 验收
```

可用 `npm run qa -- --game-only` 单独检查战役、秘境的两种玩法、触摸、提示、复盘、每日与多标签页流程，另含末关英文界面的七组尺寸回归。
`npm run qa -- --layout-only` 单独检查布局、章节跳转、规则图文对齐、键盘可达性、模式切换与减少动效。传入 URL 可检查已有服务，
例如 `npm run qa -- http://127.0.0.1:5173/`。后台 WebKit 验收不覆盖原生 Safari 和真机触控。

## 架构

```
src/
  engine/        确定性规则引擎（纯函数，不依赖 React/DOM/时间/随机数）
    types.ts     规则数据类型
    engine.ts    applyAction / legalActions / 状态派生
    solver.ts    按层 BFS，共用最短路径、等长解计数和机制限制
  game/
    session.ts   纯函数管理回合、战役、秘境与每日局面、重来配额、通关记录
    sync.ts      多标签页的记录合并与局面保留策略
    clues.ts     首次提示的开局线索与局中策略
    advice.ts    计算下一步和可恢复的回合，advice.worker.ts 在后台执行
    replay.ts    通过撤销历史或操作记录还原每回合棋盘与事件
  levels/        战役与每日关卡共用 parse.ts 校验，每种托盘设计只解析一次
  components/    棋盘、托盘操作面板、控制区、通关/选关/设置弹窗、提示条
  hooks/         useGame 连接 React 与会话，useGameInput 处理键盘，useLocalDay 处理跨日，useAudio 处理音效
  lib/
    sessionStore.ts  每个游戏实例独立订阅，集中提交本地操作和接收跨标签页事件
    storage.ts       存档编解码、版本迁移、校验与容量不足时的回退
    progress.ts      解锁、奖牌、回合上限与每日轮换
    strategy.ts      解法回放、策略指标和机制消融
    i18n.ts          三语言翻译与按游戏实例隔离的语言上下文
  globals.css    原生 CSS 入口，按层引入样式，无需 Tailwind 扫描
  styles/        base.css 管理主题变量，glass.css 管理材质与控件状态，board.css 管理棋盘
                 layout.css 按可用空间排列棋盘与控制区，play.css 管理棋盘工具与复盘，menus.css 管理菜单布局
scripts/
  build.mjs      生产构建（固定 NODE_ENV 后调用 Vite）
  check-node.mjs 运行时版本闸门（npm 生命周期钩子）
  qa/            后台 WebKit 布局验收、操作回放、双标签页与触摸回归
public/          网站图标、分享封面与演示视频
audit/           npm run audit 生成的本地策略报告（不提交）
```

正式操作、下一步预览、求解器、测试与回放共用同一个 `applyAction`；
动画只展示结算结果，不参与规则计算。项目为纯静态站点：无后端函数、无账号、
无未使用的组件库；运行时依赖只有 React。

### 修改代码时的边界

- 新动作从 `engine/types.ts` 与 `applyAction` 开始，在 `legalActions` 中列出。托盘选项从 `trayActions` 生成。
- 回合用 `advance` 一次结算棋盘、历史与成绩。选关、切换模式和重开走 `transition`。日期由调用方传入，界面只负责呈现与反馈。
- `sessionStore` 处理读写和订阅。跨标签页事件只更新本地快照。设置的改变不会覆盖其他标签页的棋盘。
- 求解器按层合并相同局面，累加所有等长前缀的数量，沿父节点回溯一条代表路线。审计遇到计数预算耗尽会报错，避免把部分结果记入快照。

## 存档

LocalStorage 键 `dirilend.save`，**版本号 5**（兼容 v1 至 v4）：当前关卡与完整状态、
撤销历史、已完成关卡与各关最佳、挑战通关记录、挑战重来剩余次数、音效与动效设置、主题、
旧版教学记录、今日每日挑战的档位与局面、已完成的每日日期。刷新恢复上一局；损坏或不兼容
存档安全回退为新局，非法坐标、重复托盘、重复方向键与异常历史会被拒绝或清理。

v5 以关卡 ID 保留原有的棋盘、奖牌和最佳回合，并通过 `inherited` 保留原顺序中已解锁的关卡。旧版全通后新增 7 道未完成题。
秘境沿用 v5 的可选字段机制。`secretId` 指向当前秘境，`secrets` 按关卡和玩法保存独立棋局，`best` 共用最短纪录表。战役统计只遍历主线 ID。读档会校验章节是否完成、棋盘和历史是否有效，损坏的秘境不会重置战役。
v4 新增可选字段 `dailyActive`，区分正在玩的棋盘与已暂停的每日进度。旧存档缺少该字段时沿用原来的恢复规则。
标准模式保留撤销历史，复盘最多展示最近 400 步。浏览器容量不足时优先保留最近 400 步用于刷新恢复。
挑战和每日模式用可选字段 `actions` 保存操作，不追加撤销历史。读档时由引擎重放并核对终局。
旧存档缺少完整操作或记录损坏时仍可继续有效棋盘，该局可能无法复盘。
同一浏览器内多标签页共享一个继续位置，同一棋盘以最后一次实际操作写入为准。通关记录取并集，各关最佳取最小值。
同时操作不同棋盘时各自更新对应局面，独立标签页没有单独的长期存档槽。

## 新增关卡

在 [levels.json](../src/levels/levels.json) 中添加关卡，使用新的稳定 ID。关卡顺序只决定显示编号，存档通过 ID 关联成绩。坐标从左上角的 (0, 0) 起算，行长和行数需与棋盘尺寸一致。托盘、出口和玩家位置由 [parseLevel](../src/levels/parse.ts) 校验。

运行 `npm run audit` 后检查 `audit/campaign.json`，核对最短步数和预期机制。比如让两台托盘接力时，可以查看移除其中一台后的 `withoutTray`，以及禁止同回合多台移动后的 `noMultiShortest`。新增机制或调整顺序时同步检查关卡测试、翻译、旧存档迁移和章节统计。

[秘境定义](../src/levels/secrets.ts) 同时记录两种玩法的最短步数。[秘境测试](../src/game/secrets.test.ts) 检查最短解与复盘，逐道封门验证必要性，并确认拿掉全部门能缩短路线、禁用等待会改变最优路线。

## GitHub Pages

[发布工作流](../.github/workflows/pages.yml) 在远程 macOS 上安装锁定依赖，执行测试、关卡审计和生产构建，再用原生 Safari 完成首关、进入第二关并刷新检查存档和两级提示。随后在隔离会话中写入第一章完成记录，实际操作第一间秘境，验证开门、通关、切换玩法与返回战役。拉取请求仅验证，主分支验证通过后发布同一份 `dist/`。Pages 的构建来源选择 GitHub Actions。

构建使用相对路径。后台 WebKit 默认在 `/Dirilend/` 下验证生产包。线上回归可执行以下命令。

```sh
npm run qa -- https://lunora-gather.github.io/Dirilend/
```

站点只需要静态文件服务。如果迁移到其他域名或子目录，记得同步更新入口页分享元数据、README 和文档链接。浏览器按来源隔离存档，旧域名上的进度不会自动迁移。

[项目来源](../PROVENANCE.md)
