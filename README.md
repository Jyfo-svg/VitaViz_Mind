# VitaViz · 个人健康与骑行分析

[English](README.en.md) · [架构与同步流程](docs/architecture.md) · [运行和验证](docs/build.md) · [版本记录](CHANGELOG.md)

VitaViz 把睡眠、心率、饮食、运动和骑行放在同一条时间线上。它要解决的一个具体问题是，一次骑行可能同时出现在手机和码表里，心率还可能第二天才补齐。怎样让用户先看到今天的进展，又让一周后的统计有据可查？

**产品基线** 为已发布的 Android 6.8.1 双通道版本（60802）。本目录提供独立的离线展示版，保留原生 WebView 容器、交互、图表与部分同步规则的测试。它只使用合成数据和本地模拟回答，无需账号。ECS 服务、正式签名和更新通道不随展示版分发。

| 单日概览 | 跨指标趋势 | 骑行分析 | 离线问答 |
|:---:|:---:|:---:|:---:|
| ![按日查看睡眠心率饮食和活动](docs/screens/overview.png) | ![比较步数与活动消耗](docs/screens/trends.png) | ![骑行里程时长和爬升](docs/screens/cycling.png) | ![体验版模拟睡眠复盘](docs/screens/assistant.png) |

截图来自展示版实际构建页面，使用 393 × 852 的移动浏览器视口。图中数据与建议仅用于演示，不代表真机验收或医学结论。

## 本地可验证的范围

| 运行界面 | 自动化验证 | 架构说明 |
|---|---|---|
| 图表、补录、模板问答 | 12 个前端测试和 7 个 Android JVM 测试 | 采集、权威库、骑行匹配、LLM 与更新 |

在概览中试填一条虚构记录，然后从右上角的“本地数据与隐私”重置。重载后不应恢复之前的草稿。可在[隐私回归测试](web/src/tests/privacy.test.ts)查看重置失败、历史键清理和延迟写入的处理。

## 快速体验

使用 Node.js 22.13+ 和 npm，进入项目根目录运行以下命令。

```sh
cd web
npm ci --ignore-scripts
npm test
npm run build
npm run preview
```

访问 [本机预览](http://127.0.0.1:4173)。试着在「趋势」比较步数与活动消耗，再在「AI」输入「最近一周睡眠怎么样？」。回答由本机模板生成。仅输入虚构信息，修改会保存在本机。Android 构建步骤见[构建说明](docs/build.md)。

## 可以核查的工程取舍

| 问题 | 正式产品的处理 | 在此目录中查看 |
|---|---|---|
| 已经读完，网络却断了 | 用持久队列分开记录读取进度与服务端确认，补传须核对摘要与行数 | [时间窗口和回执规则](app/src/test/java/org/example/vitaviz/showcase/SyncContract.kt) |
| 手机和码表都记录了一次骑行 | 在服务端做双向唯一匹配，骑行与普通训练分开输出 | [数据合并说明](docs/architecture.md) · [骑行视图](web/src/components/SportsPage.tsx) |
| 今天尚未结束 | 单日按当前进度展示，趋势排除未闭日能耗，缺失值不补零 | [能耗口径](web/src/utils/energyView.ts) · [回归测试](web/src/tests/balance681.test.ts) |
| 体验版如何保持独立 | 独立应用 ID、离线 WebView、命名空间限制和固定种子的虚构数据 | [原生容器](app/src/main/java/org/example/vitaviz/showcase/MainActivity.kt) · [生成器](web/src/demo/syntheticGenerator.ts) |

## 项目边界

- **VitaViz 正式版** 使用 Kotlin、Health Connect、WorkManager、React、TypeScript、ECharts 与 ECS 上的 Node.js / SQLite 服务。正式版与既有 Demo 各有独立的应用内更新通道。
- **本地展示版** 的应用 ID 是 `org.example.vitaviz.showcase`。不读取设备健康记录，不发起模型请求，不检查更新。部分共用源码保留接口类型和历史字段。
- **VVM（Health Connect Reader）** 是独立测试工具。其 APK 和测试结果不计入 VitaViz。数据结构中的 `vvm` 是历史饮食来源枚举，不能用来判断应用身份。

目标手机上的认证下载、覆盖升级、后台同步和跨日行为仍待复验。当前目录不提供线上服务部署包、APK 下载或开源许可。详见[分发与隐私说明](docs/scope.md)。
