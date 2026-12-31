# 验证记录与分发基线 / Verification & Release Evidence

[中文首页](../README.md) · [English](../README.en.md) · [架构与同步](architecture.md) · [构建说明](build.md) · [分发与隐私](scope.md)

本页集中沉淀 VitaViz 各版本的构建基线、自动化验证结果、安全扫描记录与边界说明，避免主 README 冗长堆砌工程表格。

---

## 1. 三端版本与发布基线

| 形态 | Application ID | 当前状态 | 联网与数据边界 |
|---|---|---|---|
| **VitaViz 正式版（Prod）** | `cn.com.jyfo.vitaviz` | 线上正式 OTA 基线 **`7.0.3`**（`versionCode: 70004`） | 连接个人 Health Connect、码表 FIT 与私有 ECS 权威库；Prod OTA 强制硬件签名设备准入 |
| **VitaViz 公开 Demo APK** | `cn.com.jyfo.vitaviz.demo` | 已发布至 [GitHub Releases (`v7.0.4-demo.1`)](https://github.com/Jyfo-svg/VitaViz_Mind/releases/tag/v7.0.4-demo.1) 并同步至线上 Demo OTA（`versionCode: 70005`） | 业务功能 100% 本地运行于确定性合成数据；仅应用内检查与下载独立 Demo 通道 OTA |
| **本仓库（Showcase 离线源码）** | `org.example.vitaviz.showcase` | 仓库基线 **`7.0.3-showcase.1`**（`versionCode: 2`） | 完全离线；APK 无 `INTERNET`、无应用安装、无 Health Connect 权限；不含 Demo 原生 OTA 客户端与服务端源码 |

> **独立工具边界**：**VVM（Health Connect Reader）** 是独立早期读取测试工具，其 APK 与真机验证结果不计入 VitaViz。

---

## 2. 公开 Demo APK 校验与安全核验（`7.0.4-demo.1`）

- **包名**：`cn.com.jyfo.vitaviz.demo`
- **版本**：`7.0.4-demo.1`（`versionCode: 70005`）
- **文件大小**：`5,259,443 B`（`5.02 MB`）
- **APK SHA-256**：`232d02d701ee651135491c53b1ddd45a7c5e79ee6feb8e3a950f29e6afe5c5b2`
- **隐私与安全核验**：
  - 公开分发前已完成针对历史硬编码常量、个人称呼、本地重置完整性及知情同意诊断的整改。
  - 对成品 APK 执行全量敏感字符串与特征规则扫描，**敏感数据扫描未发现命中**。
  - 历史旧版 Demo 安装包已停止匿名分发并清理，线上旧地址返回 `HTTP 410`。
  - 已在物理 Android 真机完成覆盖安装与核心页面体验验证。

---

## 3. 自动化测试与 OTA 防护验证摘要

| 范围 | 自动化验证结果 | 说明 |
|---|---|---|
| **本仓库 Showcase Web** | **22/22 PASS** | 覆盖合成数据、离线约束、饮食增改删、时间感知能耗口径、隐私重置与迟到写入、165ms 导航渐显与 2D 拖拽手势回归 |
| **本仓库 Showcase Android JVM** | **7/7 PASS** | 覆盖离线 WebView 资源边界、Manifest 权限隔离、同步重叠窗口与回执重放契约 |
| **VitaViz 主干 7.0.4 回归** | **54/54 Web** · **13/13 Demo JVM** · **73/73 Prod JVM** | 验证共享业务与双通道兼容性；`7.0.4` 正式版候选仅用于本地回归，当前线上正式通道仍为 `7.0.3`（`70004`） |
| **前端动效与交互验收** | Playwright 专项脚本通过 | 覆盖 165ms 渐显切换、2D 平面拖拽与 8 场景圆环浮起生命周期 |
| **Demo OTA 公网下载防护** | **6/6 集成与压测 PASS** + 线上验收与回退演练通过 | 已按实测 5 Mbps 轻量 ECS 容量配置单流 `240 KiB/s`、Demo 全局总带宽 `320 KiB/s`（为正式版保留 >= 50% 出站余量）、单 IP/全局并发、Range 断点续传分桶及重启持久化日流量熔断（`512 MiB` 告警 / `1024 MiB` 熔断）；Prod 通道完全隔离 |

---

## 4. 诚实边界说明

- 本仓库（Showcase）构建的离线 APK 仅完成桌面端构建、权限静态核查与移动视口渲染验证，**不宣称**已完成物理真机验收。
- 正式版在目标手机上的长期后台同步与跨午夜行为按独立生产记录持续跟踪。
- 敏感数据扫描未发现命中仅代表在既定扫描规则与构建制品范围内未检出匹配项，不构成对任何第三方环境或用户自行输入内容的绝对担保。

---

## English Summary

- **Variants**: Production (`cn.com.jyfo.vitaviz`, live OTA `7.0.3` / `70004`), Public Demo APK (`cn.com.jyfo.vitaviz.demo`, published on [GitHub Releases (`v7.0.4-demo.1`)](https://github.com/Jyfo-svg/VitaViz_Mind/releases/tag/v7.0.4-demo.1) & live Demo OTA `70005`, `5.02 MB`, SHA-256 `232d02d701ee651135491c53b1ddd45a7c5e79ee6feb8e3a950f29e6afe5c5b2`), and this offline Showcase repository (`org.example.vitaviz.showcase`, `7.0.3-showcase.1` / `versionCode: 2`).
- **Automated Verification**: Showcase passes **22/22 Web tests** and **7/7 Android JVM tests**. The main `7.0.4` codebase passes **54/54 Web**, **13/13 Demo JVM**, and **73/73 Prod JVM** tests. The Demo OTA public guard passes **6/6 integration/stress tests** plus live ECS capacity verification (`240 KiB/s` per-stream, `320 KiB/s` aggregate Demo cap, restart-persisted daily egress quota, and live rollback drill) with Prod isolated.
- **Security & Caveats**: The full APK sensitive-data scan found no matches; legacy Demo packages were retired (`HTTP 410`). Demo `7.0.4-demo.1` was verified on physical Android hardware, whereas the offline Showcase APK built from this repository does not claim physical-device sign-off. **VVM (Health Connect Reader)** is a separate test utility not counted under VitaViz.
