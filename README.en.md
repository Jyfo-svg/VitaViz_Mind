# VitaViz · Personal health and cycling analytics

[中文](README.md) · [Architecture and sync](docs/architecture.md) · [Build guide](docs/build.md) · [Milestones](CHANGELOG.md)

One ride can reach a phone through Health Connect and a bike computer through iGPSPORT. A heart rate sample may arrive a day later. VitaViz brings these records into one Android dashboard while keeping provisional daily estimates separate from historical comparisons.

The product baseline is **Android 6.8.1, version code 60802**, released on both the production and Demo channels. This repository contains a separately packaged offline showcase derived from the Demo UI, plus executable examples of the sync contracts.

| Overview | Trends | Cycling | Local assistant |
|:---:|:---:|:---:|:---:|
| ![Daily health cards](docs/screens/overview.png) | ![Steps and energy](docs/screens/trends.png) | ![Cycling summary](docs/screens/cycling.png) | ![Simulated chat](docs/screens/assistant.png) |

The images show the built web interface at a 393 × 852 mobile viewport. All records are fictional. The chat uses local templates. These images do not establish device compatibility or clinical accuracy.

## Verification

The showcase includes 12 web tests and 7 Android JVM tests. Try editing a fictional meal, open **本地数据与隐私** from Overview and confirm the reset. The old draft should remain absent after reload. [Privacy tests](web/src/tests/privacy.test.ts) exercise failed resets, legacy keys, late writes and the preservation of corrected totals. The Android tests cover local isolation and a subset of the sync contract.

## Run locally

Use Node.js 22.13+ with npm. From the repository root run

```sh
cd web
npm ci --ignore-scripts
npm test
npm run build
npm run preview
```

Open [the loopback preview](http://127.0.0.1:4173). Use the Trends tab to compare activity and steps. In the AI tab, try `最近一周睡眠怎么样？` to see a simulated weekly summary. Use fictional inputs only. Edits persist locally.

To build Android, install JDK 17, Gradle 8.11.1 and Android SDK 36. Return to the root after building the web assets and run `gradle :app:testDebugUnitTest :app:assembleRelease`. The output is unsigned. Use `gradle :app:assembleDebug` for local device testing with your own debug certificate.

## What to inspect

- [Kotlin contract tests](app/src/test/java/org/example/vitaviz/showcase/SyncContractTest.kt) exercise a bounded, overlapping read window and the validation of complete, repeated and malformed receipts. No network or health permission is required.
- [Time-aware energy views](web/src/utils/energyView.ts) keep an open day out of historical averages. [Tests](web/src/tests/energy68.test.ts) cover midnight rollover and snapshot immutability.
- [The Android shell](app/src/main/java/org/example/vitaviz/showcase/MainActivity.kt) restricts WebView requests to packaged assets. [The local store](web/src/demo/demoStore.ts) provides synthetic reports, diet edits and mock answers.

The full product uses Kotlin, WorkManager, Health Connect, React, TypeScript, ECharts, and an authoritative SQLite store on ECS with Node.js services. The production backend, device authentication, model assets and update infrastructure are outside this distribution. The showcase has its own application ID and no internet, package installation or Health Connect permissions.

**VVM (Health Connect Reader)** is a separate test utility. Its device results do not validate VitaViz. Authenticated installation, in-place upgrades and background behavior across midnight on the target phone still need verification. No APK or open-source license is included. See [distribution boundaries](docs/scope.md).
