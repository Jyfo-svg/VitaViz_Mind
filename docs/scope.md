# 分发范围与隐私 / Distribution & Privacy

[项目首页](../README.md) · [验证记录](verification.md)

| 产品形态 | Application ID | 分发与隐私范围 |
|---|---|---|
| **VitaViz 正式版（Prod）** | `cn.com.jyfo.vitaviz` | 私有自托管，不公开源码、不公开发布安装包，当前线上基线 `7.0.3` |
| **VitaViz 公开 Demo APK** | `cn.com.jyfo.vitaviz.demo` | 通过 [GitHub Releases (`v7.0.4-demo.1`)](https://github.com/Jyfo-svg/VitaViz_Mind/releases/tag/v7.0.4-demo.1) 公开发布的体验安装包（同步线上 Demo OTA 基线 `7.0.4-demo.1`）；所有业务功能基于合成数据在本地运行，不读取真实健康数据；仅应用内检查与下载独立 Demo 通道 OTA；诊断信息仅在用户主动同意后附带 |
| **本仓库（Showcase 源码）** | `org.example.vitaviz.showcase` | 公开可审查的离线脱敏源码（`7.0.3-showcase.1`），包含前端 UI、合成数据层、Android 离线容器与同步契约单测；无联网权限、无 OTA 客户端、无反馈导出与设备诊断入口 |
| **排除内容** | — | 真实个人健康记录、原始照片、生产数据库、签名私钥、私密凭据、非公开接口配置、服务端完整部署代码、独立 VVM 工具 |

## Showcase 离线使用说明

本仓库展示版固定使用本地合成数据源，不提供服务地址配置。原生容器没有联网、应用安装或健康读取权限，页面阻断外部请求，构建不引用产品或公开 Demo 的签名身份。

请只输入虚构内容。本地补录会保存在浏览器站点或应用的私有存储中。打开“本地数据与隐私”并确认重置，可以清除补录、草稿、待处理项和当前会话，保留外观偏好。重置会复核结果并重新载入页面。已复制或截屏的内容由对应应用管理。旧的浏览器预览如与其他应用共用过端口，请使用新的浏览器配置或独立端口。

**版权与许可**：本仓库未附加开源许可证。代码、界面设计与文档素材的公开及再授权均由权利人决定，第三方依赖保留各自原始许可。请勿在公开 Issue 中附带真实健康数据、非公开地址或凭据。

## English

- **VitaViz Production (`cn.com.jyfo.vitaviz`)**: Private self-hosted deployment (live baseline `7.0.3`); not distributed publicly.
- **VitaViz Public Demo APK (`cn.com.jyfo.vitaviz.demo`)**: Public experience APK published via [GitHub Releases (`v7.0.4-demo.1`)](https://github.com/Jyfo-svg/VitaViz_Mind/releases/tag/v7.0.4-demo.1) (matching live Demo OTA baseline `7.0.4-demo.1`). All health, diet, and AI features run locally on synthetic data with zero access to your real health records; network access is used strictly for isolated Demo-channel OTA updates, and device diagnostics are opt-in only.
- **This Repository (`org.example.vitaviz.showcase`)**: Sanitized offline source showcase (`7.0.3-showcase.1`) containing the UI, synthetic data engine, offline Android WebView container, and unit-tested sync contracts. It declares zero internet, install, or Health Connect permissions and excludes the Demo OTA client, production server, credentials, real records, and the separate VVM test utility.

Use fictional input only in a fresh browser profile or dedicated loopback port. Open **本地数据与隐私** to reset local edits, drafts, pending items, and active sessions while keeping appearance preferences. **No open-source license is granted**; third-party dependencies retain their own licenses.
