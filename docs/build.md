# 构建、测试与部署边界

[项目首页](../README.md) · [系统架构](architecture.md) · [验证记录](verification.md)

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

[生成器](../web/src/demo/syntheticGenerator.ts) 使用固定种子构造每日记录、骑行、食物目录和饮食条目。预览使用浏览器存储，原生容器用独立的 SQLite 存储。可在“本地数据与隐私”重置本地补录。请仅输入虚构信息。

## Android 离线展示容器

使用独立安装的 Gradle 8.11.1，配置 `JAVA_HOME` 和 `ANDROID_HOME`。本目录不附带 Wrapper 二进制。先完成上面的网页构建，随后在项目根目录执行以下命令：

```sh
gradle :app:testDebugUnitTest :app:assembleRelease
```

构建会将 `web/dist` 暂存到 `web/android-assets/site`。修改网页后需要重新执行 `npm run build`。未签名输出为 `app/build/outputs/apk/release/app-release-unsigned.apk`，仅用于检查。需要本机安装时运行 `gradle :app:assembleDebug` 并使用本机 Android 调试签名。请勿接入产品密钥或用它覆盖正式版或公开 Demo 安装包。

| 检查项 | 当前结果（`7.0.3-showcase.1`） | 验证内容 |
|---|---|---|
| TypeScript 与 Vite | 通过 | 生成离线静态资源 |
| Node 自动化测试 | **22/22** | 合成数据、离线约束、饮食增改删、累计和闭日、隐私重置及迟到写入、165ms 渐显与 2D 拖拽回归 |
| Android JVM 测试 | **7/7** | WebView 来源隔离、Manifest 权限、重叠窗口、回执重放与异常路径 |
| Android Release 构建 | 通过 | 独立包名 `org.example.vitaviz.showcase`、未签名、无联网和安装权限 |
| 移动视口校验 | 4 个页面 | 概览、趋势、骑行、模板问答，无外部请求与控制台错误 |

可用 SDK 的 `aapt dump permissions` 检查最终 APK，预期仅包含振动和应用内部动态接收器权限。

## 截图目录分离说明

为避免本地自动化测试脚本覆盖 README 使用的公开 Demo 产品展示图，本仓库将两类截图物理分离：

- **`docs/demo-screens/`**：存放最新 **`7.0.4-demo.1`** 公开 Demo 实际运行页面的高清展示截图（7 张，供 `README.md` 与 `README.en.md` 引用）。**本地 QA 脚本不会触碰该目录。**
- **`docs/screens/`**：仅供本仓库 Showcase 离线自动化截图脚本（`web/qa/capture.cjs`）输出回归检查图（4 张）。

可选 Showcase 截图检查在 `web` 目录下执行，需本机 Edge 与 `playwright-core@1.56.1`：

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright-core@1.56.1
node qa/capture.cjs
```

该脚本只重写 `docs/screens/` 下的四张离线检查图，不影响 `docs/demo-screens/`。

## 部署与回退边界

本 Showcase 目录只面向本机源码审查与本地预览。停止预览进程即可关闭网页，Android 端只安装独立调试应用。

正式版（线上 `7.0.3`）与公开 Demo（线上 OTA `7.0.4-demo.1`）使用独立的签名与发行通道，ECS 服务端依赖未随本目录分发的设备准入模块、权威数据库迁移、模型配置与更新签名配置。本目录不包含线上产品部署入口。
