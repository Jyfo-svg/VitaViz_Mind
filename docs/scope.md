# 分发范围与隐私 / Distribution and privacy

| 范围 | 公开候选内容 |
|---|---|
| 可运行 | 合成数据、饮食与运动补录、图表、模板对话、Android WebView 与本地 SQLite |
| 仅单元测试 | 从 60802 提炼的重叠窗口、回执完整性、重复回执和失败路径。测试不进入展示 APK |
| 仅架构说明 | Health Connect 读取、ECS 写入、iGPSPORT FIT 解析、模型训练及系数、服务端推理、签名更新 |
| 排除 | 真实记录、原始照片、数据库、密钥、日志、生产服务配置、安装包、独立 VVM 工具 |

展示版固定使用本地数据源，不提供服务地址配置。原生容器没有联网、应用安装或健康读取权限。页面禁止外部连接。安装身份为 `org.example.vitaviz.showcase`。构建不引用产品签名。图表中的设备来源及模型回复均为模拟示例。

请只输入虚构内容。本地补录会保存在浏览器站点或应用的私有存储中。打开“本地数据与隐私”并确认重置，可以清除补录、草稿、待处理项和当前会话，保留外观偏好。重置会核对结果并重新载入页面。无法确认时请重试。已复制或截屏的内容由对应应用管理。此版本没有反馈导出和设备诊断入口。旧的浏览器预览如与其他应用共用过端口，请使用新的浏览器配置或独立端口，避免混用旧站点存储。

未附加开源许可证。代码和素材的公开及再授权由权利人决定。第三方依赖保留各自的许可。请勿将真实数据、地址、诊断日志或凭据附在公开问题中。

## English

The runnable client uses deterministic synthetic records, a local template assistant and private app storage. The sample sync contracts live in unit tests. The server, real device access, model parameters, update infrastructure, original APKs and separate VVM utility are excluded.

Use fictional input in a fresh browser profile or on a dedicated loopback port. Open **本地数据与隐私** to clear local edits, drafts, pending items and the active session. Appearance preferences remain. Screenshots and clipboard copies stay under the control of other apps. There is no feedback export or device diagnostics interface. No open-source license is granted. Dependencies retain their own licenses.

