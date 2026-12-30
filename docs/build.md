# 构建、测试与部署边界

[项目首页](../README.md) · [数据流](architecture.md)

## 本机预览

已验证环境为 Windows、Node.js 22.22.1、npm、JDK 17、Gradle 8.11.1、Android SDK 36、Build Tools 35.0.0。最低 Android API 为 28。准备依赖时需要访问相应包仓库或已有缓存，页面运行无需外部服务。

```sh
cd web
npm ci --ignore-scripts
npm test
npm run build
npm run preview
```

只在 [127.0.0.1](http://127.0.0.1:4173) 预览构建好的 `dist`。不要双击 HTML 或用开发服务器测试离线限制。需要更改端口时，把 [web/.env.example](../web/.env.example) 复制为同目录的 `.env`，修改 `SHOWCASE_PORT` 后重启预览。无需设置数据库、模型或服务地址。端口占用时会停止启动。

[生成器](../web/src/demo/syntheticGenerator.ts) 使用固定种子，从 2024 年起构造每日记录、骑行、食物目录和饮食条目。日期上限默认是北京时间今天。单测用固定截止日，不依赖导出的数据库。预览使用浏览器存储，原生容器用独立的 SQLite 存储。在“本地数据与隐私”重置本地补录。浏览器请使用独立端口。勿输入真实信息。

## Android

使用独立安装的 Gradle 8.11.1，配置 `JAVA_HOME` 和 `ANDROID_HOME`。本目录不附带 Wrapper 二进制。先完成上面的网页构建，随后在项目根目录执行以下命令。

```sh
gradle :app:testDebugUnitTest :app:assembleRelease
```

构建会将 `web/dist` 暂存到 `web/android-assets/site`。修改网页后需要重新执行 `npm run build`。未签名输出为 `app/build/outputs/apk/release/app-release-unsigned.apk`，仅用于检查。需要本机安装时运行 `gradle :app:assembleDebug` 并使用本机 Android 调试签名。请勿接入产品密钥或用它覆盖已发布产品。

| 检查 | 这次的结果 | 验证内容 |
|---|---|---|
| TypeScript 与 Vite | 通过，存在大分块提示 | 生成静态资源 |
| Node 测试 | 12/12 | 合成数据、禁止请求、饮食增改删、累计和闭日、错误映射、重置及迟到写入 |
| Android JVM | 7/7 | WebView 来源、清单、重叠窗口、回执重放和异常 |
| Android Release | 构建通过 | 独立包名、未签名、无联网和安装权限 |
| 移动视口 | 4 个页面 | 概览、趋势、骑行、模板问答，无外部请求 |

可用 SDK 的 `aapt dump permissions` 检查最终 APK。预期只出现振动和应用内部动态接收器权限。可选截图测试在 `web` 下执行，另需本机 Edge 和可解析的 `playwright-core@1.56.1`。

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright-core@1.56.1
node qa/capture.cjs
```

截图脚本用新上下文和固定时钟加载本地资源，仅允许构建的 HTML、JS 与 CSS，重写 `docs/screens` 下的四张图。没有加载既有用户配置。截图不涉及手机原生授权界面。

## 部署与回退

本展示版只部署在本机。停止预览进程即可关闭网页，Android 端只安装独立调试应用。不要启用 GitHub Pages 旧工作流、推送网页快照，或将任何目录覆盖到产品服务器。

产品使用分开的 Android 发行渠道和 ECS 上的权威服务。完整服务还依赖未分发的准入模块、数据库迁移、模型文件、任务调度和签名配置。正式变更须经维护者在隔离环境执行数据迁移演练、回执与修订核对、清单兼容验证，再独立发布。回退要保留新修订和客户端兼容性。本目录没有产品部署入口。
