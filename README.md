# VitaViz · 个人健康交互式可视化及AI辅助分析系统

[English](README.en.md) · [系统架构](docs/architecture.md) · [构建说明](docs/build.md) · [验证记录](docs/verification.md) · [分发与隐私](docs/scope.md) · [里程碑](CHANGELOG.md)

**VitaViz** 是一套面向日常使用的端云协同个人健康与骑行分析产品。它将分散在手机、穿戴设备、骑行码表和饮食记录里的**睡眠、心率、步数、营养摄入、普通运动与专项骑行**整合到同一条时间线上，结合时间感知的能耗模型与事实驱动的 AI 复盘，提供原生级移动交互体验。

### 最新产品界面（`VitaViz 7.0.4-demo.1` 实际运行截图）

| 概览（Overview） | 综合趋势（Trends） | AI 问答（Assistant） | 运动与骑行（Cycling） |
|:---:|:---:|:---:|:---:|
| ![7.0.4 Demo 概览页面](docs/demo-screens/overview.png) | ![7.0.4 Demo 综合趋势页面](docs/demo-screens/trends.png) | ![7.0.4 Demo AI 问答页面](docs/demo-screens/assistant.png) | ![7.0.4 Demo 运动与骑行页面](docs/demo-screens/cycling.png) |

<sub>截图采集自 7.0.4 公开 Demo 实际运行页面（移动端 2x 视口），界面中的健康与骑行指标均为程序生成的虚构合成样本，不代表真实个人记录或医学建议。</sub>

---

### 立即体验与下载入口

- **下载公开体验版 Demo APK（推荐）**：前往 [GitHub Releases · `v7.0.4-demo.1`](https://github.com/Jyfo-svg/VitaViz_Mind/releases/tag/v7.0.4-demo.1) 或直接下载 [`VitaViz-Demo-7.0.4-demo.1.apk`](https://github.com/Jyfo-svg/VitaViz_Mind/releases/download/v7.0.4-demo.1/VitaViz-Demo-7.0.4-demo.1.apk)（Android 9+，`5.02 MB`）。首次安装后即可免登录体验全部界面与本地合成数据，不读取您的真实健康记录；后续 Demo 更新支持通过应用内独立 Demo 通道完成签名校验与兼容覆盖升级（完整 SHA-256 校验值见[验证记录](docs/verification.md)）。
- **本地预览脱敏源码**：如需在桌面浏览器审查代码与离线交互，可直接运行本仓库 Web 预览（见[本地运行本仓库](#本地运行本仓库)）。

> **三端形态说明**：**VitaViz 正式版**（当前线上版本 `7.0.3`）为私有自托管端云产品，不公开服务端源码与个人数据；**公开 Demo APK**（当前 Demo OTA 线上版本 `7.0.4-demo.1`）业务全本地运行并保留独立 Demo OTA 更新；**本仓库（Showcase）** 为脱敏离线源码展示工程（`7.0.3-showcase.1`，零联网、无 OTA），不等同于完整 Demo 或正式版生产源码。

---

## 为什么做 VitaViz

坚持记录健康与骑行时，数据天然割裂在互不相通的工具里：睡眠和心率留在手表与 Health Connect，骑行距离、爬升与心率负荷记在码表里，三餐热量散落在记账软件或备忘录里。

把这些数据拼在一起并非简单的“导出汇总”，而是会立刻撞上四个真实问题：

1. **同一场骑行被重复计算**：手机健康平台与码表 FIT 文件同时记下一次户外骑行，时间边界还有分钟级偏差，直接相加会让运动时长和消耗翻倍。
2. **迟到数据扭曲历史趋势**：静息心率与睡眠常常跨午夜或次日才同步补齐；若把“尚未结束的今天”混入 7 日均值，或把缺失值填零，趋势图很快失真。
3. **手机弱网导致断层**：后台同步中途断网或进程被系统回收，若没有可靠的断点与幂等回执机制，就会悄悄漏数或重复入库。
4. **通用 AI 容易算错口径**：直接把零散数字丢给大模型，经常出现算术幻觉与时间窗口漂移，缺少可追溯的确定性统计底座。

VitaViz 正是从解决这些日常痛点出发，一步步演进为一套完整的端云健康分析产品。

---

## 产品设计与交互体验

产品聚焦“今日实时进展”与“历史闭日统计”清晰分离，最终沉淀为四大核心模块：

- **概览（Overview）**：一屏掌握当日睡眠、心率、步数、饮食与实时能耗盈亏，支持随手补录饮食/运动与一键本地隐私重置。
- **综合趋势（Trends）**：跨 7 日 / 30 日对比多指标变化，内置营养素圆环图（支持点击片段平滑浮起）与双指标叠加，严格排除未闭日且缺失值留空不补零。
- **AI 问答（Assistant）**：围绕睡眠、饮食、能耗与骑行表现自然语言提问；正式版由服务端先算事实包再生成洞察，Demo 与本仓库则提供离线模拟复盘。
- **运动分析（Sports & Cycling）**：专项骑行视图与普通训练列表分离，呈现去重后的单次骑行里程、时长、均速、爬升与心率负荷。

### 暗色液态玻璃、本地隐私与独立应用内更新

| 暗色模式液态玻璃 | 本地数据管理与隐私重置 | 独立通道应用内 Demo OTA |
|:---:|:---:|:---:|
| ![7.0.4 Demo 暗色液态玻璃概览](docs/demo-screens/overview-dark.png) | ![7.0.4 Demo 隐私重置与反馈弹窗](docs/demo-screens/settings-feedback.png) | ![7.0.4 Demo 应用内更新提醒界面](docs/demo-screens/ota-update.png) |

视觉与交互上采用半透明液态玻璃层级与亮暗双主题：点击导航栏与滑动选择器使用 **165ms 纯渐显过渡**，主动左右滑动保持 **2D 平面跟随**（杜绝 3D 翻转晕眩感），并确保圆环图表在切页返回与后台恢复后状态一致。

---

## 开发演进路线

VitaViz 从最初的本地采集脚本与静态网页看板起步，围绕真实使用反馈经历了六个阶段的持续演进：

```mermaid
flowchart LR
  subgraph P1["1 · 原型验证"]
    A1["Windows 采集脚本"] --> A2["本地 SQLite + 静态看板"]
  end
  subgraph P2["2 · 云端权威化"]
    B1["ECS 权威库与修订日志"] --> B2["FIT 骑行 + 饮食 + HC 接入"]
  end
  subgraph P3["3 · 原生移动化"]
    C1["Android 客户端 (Kotlin + WebView)"] --> C2["持久同步队列 + 设备准入"]
  end
  subgraph P4["4 · Demo 与双通道 OTA"]
    D1["独立合成数据 Demo"] --> D2["正式 / Demo 双通道签名更新"]
  end
  subgraph P5["5 · 模型融合与视觉升级"]
    E1["骑行/非骑行双能耗模型 + 闭日投影"] --> E2["7.0.3 液态玻璃 + 165ms 渐显 + 2D 手势"]
  end
  subgraph P6["6 · 公众分发加固"]
    F1["7.0.4-demo.1 隐私整改与真机验收"] --> F2["Demo OTA 带宽/限流/熔断防护上线"]
  end
  P1 --> P2 --> P3 --> P4 --> P5 --> P6
```

每个阶段都紧扣前一步暴露出的真实瓶颈推进：先解决“数据能存准”，再解决“手机能可靠传”，接着打磨“能耗算得清、AI 说得准”，最后通过独立 Demo 通道与液态玻璃重塑让产品既日常顺手又可安全对外展示。详细版本轨迹见[工程里程碑](CHANGELOG.md)。

---

## 系统架构

下图展示正式版端云链路、公开 Demo APK 与本 Showcase 源码仓库之间的完整架构及隔离边界：

```mermaid
flowchart TB
  subgraph sources["多源数据入口（仅正式版）"]
    HC["Health Connect (睡眠 / 心率 / 步数 / 运动)"]
    FIT["iGPSPORT FIT 与历史 Strava (专项骑行)"]
    MANUAL["移动端手动补录 (饮食 / 运动)"]
  end

  subgraph prodClient["VitaViz 正式版 Android（线上 7.0.3）"]
    SYNC["Kotlin 分页读取 + 持久同步队列"]
    PUI["React + TypeScript + ECharts (WebView + 私有缓存)"]
    POTA["Prod 原生 OTA 更新器 (硬件签名准入)"]
  end

  subgraph cloud["云端服务（ECS · Node.js / TypeScript + SQLite）"]
    ADMIT["设备准入与幂等校验"]
    DB[("SQLite 权威数据库与修订日志")]
    FUSE["多源去重与能耗融合 (46d2c_refit + v3b_cycling)"]
    PROJ["实时当日 / 历史闭日投影层"]
    AI["确定性事实包 + 受限查询 + LLM 适配层"]
    OTASRV["双通道签名 OTA (Prod 鉴权 / Demo 独立限流防护)"]
  end

  subgraph demoApp["公开 Demo APK（线上 Demo OTA 7.0.4-demo.1）"]
    DSYN["本地合成数据引擎 + 本地 SQLite 与模拟 AI"]
    DUI["完整 7.0.4 液态玻璃交互界面"]
    DOTA["Demo 独立签名 OTA 更新器"]
  end

  subgraph showcase["本仓库 · Showcase 源码（7.0.3-showcase.1）"]
    SSYN["完全离线合成数据 + 模板 AI (零联网 / 无 OTA)"]
    STEST["同步契约与隐私回归测试"]
  end

  HC --> SYNC
  SYNC -->|HTTPS 签名批次| ADMIT
  ADMIT -->|批次回执| SYNC
  ADMIT --> DB
  FIT --> FUSE
  MANUAL --> ADMIT
  DB --> FUSE
  FUSE --> PROJ
  PROJ --> PUI
  PROJ --> AI
  AI --> PUI
  OTASRV -->|Prod 通道| POTA
  OTASRV -.->|Demo 独立通道| DOTA
  DSYN --> DUI
  SSYN -.-> STEST
```

### 三种形态的核心差异

| 维度 | VitaViz 正式版（Prod） | 公开 Demo APK | 本仓库 Showcase 源码 |
|---|---|---|---|
| **定位与版本** | 个人私有生产版本（线上 `7.0.3`） | 公众下载体验包（Demo OTA `7.0.4-demo.1`） | 公开可审查离线源码（`7.0.3-showcase.1`） |
| **数据与隐私** | 个人真实健康数据与私有权威库 | 100% 本地合成数据，不读取真实健康记录 | 100% 本地合成数据，仅含脱敏客户端与契约测试 |
| **联网边界** | 完整同步、云端 AI、Prod 鉴权 OTA | 业务全本地运行，仅应用内检查 Demo OTA | 完全离线，APK 无 `INTERNET` 权限 |

---

## 核心技术挑战与解决方案

- **多源骑行去重**：服务端解析码表 FIT 并按活动身份去重，与历史 Strava 和 Health Connect 骑行时段执行**双向唯一匹配**；读视图仅保留一份规范骑行记录，歧义样本转入复核而不静默覆盖。
- **断网补传与幂等回执**：将本地读取检查点与服务端确认进度彻底拆分，使用重叠回看窗口（首次 24h、增量重叠 12h、静息心率 7 日回读）与不可变批次摘要；客户端校验完整回执后才出队（可审查契约：[`SyncContract.kt`](app/src/test/java/org/example/vitaviz/showcase/SyncContract.kt)）。
- **时间感知的能耗融合**：区分非骑行（`46d2c_refit`）与骑行（`v3b_cycling`）双模型；单日视图按北京时间已过比例实时推算，跨午夜自动转入待校准；趋势严格排除未闭日且缺失值不补零（见 [`energyView.ts`](web/src/utils/energyView.ts)）。
- **事实驱动的 AI 分析**：坚持“代码算数字、模型写洞察”——所有周期统计由服务端确定性代码生成事实包后再交由 LLM 组织解读，避免算术幻觉与不可控调用费用；Demo 与 Showcase 采用本地模板引擎还原交互体验。
- **多层隐私隔离与可验证重置**：正式版、Demo 与 Showcase 严格分离包名、签名与存储命名空间；本地重置通过原子事务核对原生 SQLite、Web 存储键、草稿与待处理队列清理结果（见 [`privacy.test.ts`](web/src/tests/privacy.test.ts)），Demo 反馈默认不附带设备诊断信息，须用户主动同意。
- **双通道签名 OTA 与公网带宽防护**：Prod 强制硬件签名设备准入，Demo 通道独立签名校验与 `Range` 断点续传；服务端已按轻量主机实际 5 Mbps 公网带宽上线 Demo 专属防护（单流限速、Demo 全局总带宽上限、单 IP/全局并发、重启持久化的日流量告警与熔断），优先保障正式版同步与 AI 响应。

---

## 真实成果

- **端云完整闭环与稳定运行**：正式版稳定运行于 `7.0.3` 线上通道，日常承载 Health Connect 增量同步、码表 FIT 归档、能耗融合计算与 AI 复盘；所有 Demo 分发改造全程对正式版零影响。
- **公开 Demo 安全验收与真机验证**：`7.0.4-demo.1` 签名安装包已完成物理 Android 真机覆盖安装与功能体验验证；成品 APK 全量**敏感数据扫描未发现命中**；服务端 Demo OTA 限流、总带宽与日流量保护已完成线上实测与实机回退演练。
- **可复现的自动化测试底座**：本 Showcase 仓库稳定通过 **22 项 Web 测试**与 **7 项 Android JVM 测试**；完整产品主干在 Web、Demo JVM、Prod JVM 及服务端 OTA 防护侧均具备完整自动化回归覆盖。

> 完整的版本号、APK 校验指纹、各项测试统计及边界说明（含 Showcase 离线 APK 未作真机验收宣称、以及独立测试工具 VVM 不计入 VitaViz 的说明）均已沉淀在[验证记录与分发基线](docs/verification.md)。

---

## 开发者贡献与 AI 协作

本项目由开发者本人独立主导并推进完整生命周期：

- **独立产品与架构决策**：主导需求定义、数据统计口径、端云权威架构、多源融合策略、液态玻璃视觉体系、隐私隔离边界及双通道 OTA 防护设计。
- **全流程工程规划与验收**：拆解迭代里程碑，主导多轮自动化回归、物理真机覆盖升级验证、隐私整改审计及线上发布风险治理。
- **AI 协作工程实践**：在研发全程深度使用 **Codex** 与 **Antigravity** 进行 AI 协作开发（涵盖代码实现、重构、测试编写、安全扫描、截图自动化与文档沉淀），由开发者本人把控架构一致性、质量标准与最终发布决策。

---

## 本地运行本仓库

如需本地审查 Showcase 脱敏源码并预览离线界面（需 Node.js 22.13+ 与 npm）：

```sh
cd web
npm ci --ignore-scripts
npm test
npm run build
npm run preview
```

浏览器访问 `http://127.0.0.1:4173`（建议切换 `393 × 852` 移动视口）。可在「概览」输入虚构饮食记录并在右上角「本地数据与隐私」验证重置，或在「AI」输入 `最近一周睡眠怎么样？` 查看本地模板复盘。Android 离线容器构建步骤见[构建说明](docs/build.md)。

---

## 技术文档与源码入口

- **工程文档**：[系统架构与同步流程](docs/architecture.md) · [构建、测试与部署边界](docs/build.md) · [验证记录与分发基线](docs/verification.md) · [分发范围与隐私说明](docs/scope.md) · [工程里程碑](CHANGELOG.md)
- **可核查核心源码**：
  - 同步窗口与回执契约：[`SyncContract.kt`](app/src/test/java/org/example/vitaviz/showcase/SyncContract.kt) · [`SyncContractTest.kt`](app/src/test/java/org/example/vitaviz/showcase/SyncContractTest.kt)
  - 离线 WebView 原生容器：[`MainActivity.kt`](app/src/main/java/org/example/vitaviz/showcase/MainActivity.kt)
  - 能耗时间边界与回归：[`energyView.ts`](web/src/utils/energyView.ts) · [`energy68.test.ts`](web/src/tests/energy68.test.ts) · [`balance681.test.ts`](web/src/tests/balance681.test.ts)
  - 合成数据与隐私重置：[`syntheticGenerator.ts`](web/src/demo/syntheticGenerator.ts) · [`demoStore.ts`](web/src/demo/demoStore.ts) · [`privacy.test.ts`](web/src/tests/privacy.test.ts)
  - 液态玻璃与动效回归：[`phase70b-glass.test.ts`](web/src/tests/phase70b-glass.test.ts) · [`phase701-polish.test.ts`](web/src/tests/phase701-polish.test.ts)
  - 运动与骑行分析页面：[`SportsPage.tsx`](web/src/components/SportsPage.tsx)

---

> **版权与许可**：本仓库**未附加开源许可证**。代码、界面设计与文档素材的公开及再授权均由权利人保留，第三方依赖保留各自原始许可。详见[分发范围与隐私说明](docs/scope.md)。
