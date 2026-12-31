# VitaViz · Personal Health Interactive Visualization and AI-Assisted Analysis System

[中文](README.md) · [Architecture](docs/architecture.md) · [Build Guide](docs/build.md) · [Verification](docs/verification.md) · [Scope & Privacy](docs/scope.md) · [Milestones](CHANGELOG.md)

**VitaViz** is a client-cloud personal health and cycling analytics product built for daily use. It unifies **sleep, heart rate, steps, dietary intake, general workouts, and dedicated cycling metrics** across phones, wearables, and bike computers onto one timeline—combining time-aware energy modeling, fact-driven AI reviews, and native-grade mobile interaction.

### Latest Product UI (Live `VitaViz 7.0.4-demo.1` Screenshots)

| Overview | Trends | AI Assistant | Sports & Cycling |
|:---:|:---:|:---:|:---:|
| ![7.0.4 Demo Overview](docs/demo-screens/overview.png) | ![7.0.4 Demo Trends](docs/demo-screens/trends.png) | ![7.0.4 Demo AI Assistant](docs/demo-screens/assistant.png) | ![7.0.4 Demo Cycling Analytics](docs/demo-screens/cycling.png) |

<sub>Captured from the live 7.0.4 Public Demo build at a 2x mobile viewport. All displayed metrics are procedurally generated synthetic records and do not represent personal health data or medical advice.</sub>

---

### Try & Download

- **Download Public Demo APK (Recommended)**: Visit [GitHub Releases · `v7.0.4-demo.1`](https://github.com/Jyfo-svg/VitaViz_Mind/releases/tag/v7.0.4-demo.1) or download [`VitaViz-Demo-7.0.4-demo.1.apk`](https://github.com/Jyfo-svg/VitaViz_Mind/releases/download/v7.0.4-demo.1/VitaViz-Demo-7.0.4-demo.1.apk) directly (Android 9+, `5.02 MB`). After first installation, explore all features locally on synthetic data with no login and no access to your real health records; future Demo updates install in-app via the isolated Demo OTA channel with signature and SHA-256 verification (checksum details in [Verification](docs/verification.md)).
- **Preview Sanitized Source Locally**: To inspect the codebase or preview the offline web UI in a desktop browser, jump to [Run This Showcase Locally](#run-this-showcase-locally).

> **Product Variants**: **VitaViz Production** (live OTA `7.0.3`) is a private self-hosted client-cloud product whose server source and real health data are not distributed publicly. The **Public Demo APK** (live Demo OTA `7.0.4-demo.1`) runs all health/AI features locally on synthetic data with an isolated Demo OTA updater. **This Repository (Showcase)** is a sanitized, completely offline source showcase (`7.0.3-showcase.1`, zero internet/OTA permissions) and is neither the complete Demo binary source nor the production source.

---

## Why VitaViz

Tracking personal health and cycling daily means your data lives in disconnected silos: sleep and heart rate stay in wearables and Health Connect, ride distance, elevation, and heart-rate load sit in bike computers, and nutrition lives in separate trackers or notes.

Bringing them together goes far beyond a simple export—four real engineering problems surface immediately:

1. **Duplicate workout accounting**: One outdoor ride often arrives from both a phone health platform and a bike computer FIT file with minute-level timestamp drift; naive sums double-count duration and active calories.
2. **Late arrivals distorting trends**: Resting heart rate and sleep stages often settle across midnight or a day later. Mixing an unfinished "today" into 7-day averages—or zero-filling missing values—silently corrupts baselines.
3. **Flaky mobile networks**: Background sync tasks drop mid-upload or get killed by the OS; without decoupled read checkpoints and idempotent server receipts, records are silently lost or duplicated.
4. **Unconstrained AI summaries**: Passing raw numbers directly to a general LLM invites arithmetic hallucination and window drift instead of reproducible insights.

VitaViz was built iteratively to solve each of these bottlenecks from data ingestion to mobile presentation.

---

## Product Design & Experience

VitaViz separates live intraday progress from closed-day historical comparisons across four focused modules:

- **Overview**: Single-screen daily snapshot of sleep, heart rate, steps, nutrition, and intraday calorie balance, with quick meal/workout logging and one-tap local privacy reset.
- **Trends**: 7-day and 30-day multi-metric comparisons, interactive macro donut charts (with smooth slice click lift), and dual-metric overlays that exclude open days and keep missing metrics blank.
- **AI Assistant**: Natural-language reviews over sleep, diet, energy balance, and cycling; production generates responses from deterministic server fact packs, while Demo and Showcase run local mock reviews.
- **Sports & Cycling**: Dedicated cycling analytics separated from general training logs, presenting deduplicated ride distance, moving time, average speed, elevation gain, and heart-rate load.

### Dark Liquid Glass, Local Privacy & Isolated In-App OTA

| Dark Liquid Glass | Local Data & Privacy Reset | Isolated In-App Demo OTA |
|:---:|:---:|:---:|
| ![7.0.4 Demo Dark Mode Overview](docs/demo-screens/overview-dark.png) | ![7.0.4 Demo Privacy Reset & Feedback](docs/demo-screens/settings-feedback.png) | ![7.0.4 Demo In-App OTA Prompt](docs/demo-screens/ota-update.png) |

The visual system adopts translucent liquid-glass layering across light and dark modes: tab bar and segmented-control taps use **165ms fade-only transitions**, horizontal swipes track strictly in **2D planar motion** (no disorienting 3D flips), and interactive donut charts recover cleanly across tab switches and app resume.

---

## Evolution Roadmap

VitaViz grew from early local collection scripts and static dashboards through six iterative engineering stages driven by daily real-world usage:

```mermaid
flowchart LR
  subgraph P1["1 · Early Prototype"]
    A1["Windows Collectors"] --> A2["Local SQLite + Static Web"]
  end
  subgraph P2["2 · Cloud Authority"]
    B1["ECS Authoritative Store & Revisions"] --> B2["FIT Cycling + Diet + HC Ingestion"]
  end
  subgraph P3["3 · Native Android"]
    C1["Android Client (Kotlin + WebView)"] --> C2["Durable Sync Queue + Device Admission"]
  end
  subgraph P4["4 · Isolated Demo & OTA"]
    D1["Seeded Synthetic Demo"] --> D2["Dual-Channel Signed OTA"]
  end
  subgraph P5["5 · Fusion & Visual Upgrade"]
    E1["Dual Energy Models + Closed-Day Views"] --> E2["7.0.3 Liquid Glass + 165ms Fade + 2D Swipe"]
  end
  subgraph P6["6 · Public Release Hardening"]
    F1["7.0.4-demo.1 Privacy Audit & Device QA"] --> F2["Live Demo OTA Rate/Bandwidth/Egress Guard"]
  end
  P1 --> P2 --> P3 --> P4 --> P5 --> P6
```

Each milestone addressed the next concrete bottleneck—from trustworthy storage and resilient mobile sync, to accurate energy modeling and fact-grounded AI, to a polished, isolated public Demo. Full chronological history lives in [Milestones](CHANGELOG.md).

---

## System Architecture

The diagram below shows the end-to-end architecture and isolation boundaries across VitaViz Production, the Public Demo APK, and this Showcase source repository:

```mermaid
flowchart TB
  subgraph sources["Multi-Source Inputs (Production Only)"]
    HC["Health Connect (Sleep / HR / Steps / Workouts)"]
    FIT["iGPSPORT FIT & Legacy Strava (Dedicated Cycling)"]
    MANUAL["Mobile Manual Logging (Diet / Workouts)"]
  end

  subgraph prodClient["VitaViz Production Android (Live 7.0.3)"]
    SYNC["Kotlin Paged Reader + Durable Sync Queue"]
    PUI["React + TypeScript + ECharts (WebView + Private Cache)"]
    POTA["Prod Native OTA Updater (Hardware-Signed Admission)"]
  end

  subgraph cloud["Cloud Backend (ECS · Node.js / TypeScript + SQLite)"]
    ADMIT["Device Admission & Idempotency Layer"]
    DB[("Authoritative SQLite Store & Revisions")]
    FUSE["Deduplication & Energy Fusion (46d2c_refit + v3b_cycling)"]
    PROJ["Intraday & Closed-Day Projections"]
    AI["Deterministic Fact Packs + Constrained Queries + LLM Adapter"]
    OTASRV["Dual-Channel Signed OTA (Authenticated Prod / Guarded Demo)"]
  end

  subgraph demoApp["Public Demo APK (Live Demo OTA 7.0.4-demo.1)"]
    DSYN["Local Synthetic Engine + Local SQLite & Mock AI"]
    DUI["Full 7.0.4 Liquid Glass UI"]
    DOTA["Isolated Demo Signed OTA Updater"]
  end

  subgraph showcase["This Repo · Showcase Source (7.0.3-showcase.1)"]
    SSYN["100% Offline Synthetic Data + Template AI (No Internet / No OTA)"]
    STEST["Sync Contract & Privacy Regression Tests"]
  end

  HC --> SYNC
  SYNC -->|Signed HTTPS Batches| ADMIT
  ADMIT -->|Batch Receipts| SYNC
  ADMIT --> DB
  FIT --> FUSE
  MANUAL --> ADMIT
  DB --> FUSE
  FUSE --> PROJ
  PROJ --> PUI
  PROJ --> AI
  AI --> PUI
  OTASRV -->|Prod Channel| POTA
  OTASRV -.->|Isolated Demo Channel| DOTA
  DSYN --> DUI
  SSYN -.-> STEST
```

### Variant Comparison

| Dimension | VitaViz Production (Prod) | Public Demo APK | This Repo (Showcase Source) |
|---|---|---|---|
| **Role & Baseline** | Private self-hosted product (live `7.0.3`) | Public experience APK (live Demo OTA `7.0.4-demo.1`) | Publicly reviewable offline source (`7.0.3-showcase.1`) |
| **Data & Privacy** | Personal health data & private authoritative DB | 100% local synthetic data; never reads real health records | 100% local synthetic data; sanitized client & contract tests |
| **Network Scope** | Full sync, cloud AI, authenticated Prod OTA | Business runs locally; network used only for Demo OTA | Completely offline; zero `INTERNET` permission |

---

## Key Technical Challenges & Solutions

- **Multi-Source Cycling Deduplication**: The server parses FIT files with identity deduplication and performs **two-way unique matching** against legacy Strava and Health Connect cycling windows—emitting one canonical ride and routing ambiguous matches to review rather than silently overwriting records.
- **Offline Backlog Replay & Idempotent Receipts**: Local read checkpoints are decoupled from server acknowledgments using overlapping lookback windows (24h initial, 12h incremental overlap, 7-day resting HR lookback) and immutable batch digests; batches dequeue only after receipt verification (inspect [`SyncContract.kt`](app/src/test/java/org/example/vitaviz/showcase/SyncContract.kt)).
- **Time-Aware Energy Fusion**: Separates non-cycling (`46d2c_refit`) and cycling (`v3b_cycling`) models; daily views scale intraday progress in Beijing time and shift to pending-calibration across midnight, while trends exclude open days and avoid zero-filling missing values (see [`energyView.ts`](web/src/utils/energyView.ts)).
- **Fact-Driven AI Analysis**: Code computes metrics; the model writes explanations. Production builds verified fact packs and constrained queries before calling the LLM adapter under rate and budget guards, while Demo and Showcase mirror the UX locally with deterministic templates.
- **Layered Privacy Isolation & Verified Reset**: Prod, Demo, and Showcase isolate Application IDs, signing identities, and private storage. Local reset verifies native SQLite deletion alongside web storage keys, drafts, and pending queues (see [`privacy.test.ts`](web/src/tests/privacy.test.ts)), and Demo feedback diagnostics remain strictly opt-in.
- **Dual-Channel Signed OTA & Egress Protection**: Prod enforces hardware-signed device admission while Demo uses an isolated signed channel with `Range` resume support. Production servers now run a Demo-only bandwidth, concurrency, and restart-persisted daily egress guard sized to the host's 5 Mbps public link—prioritizing Prod sync and AI headroom at all times.

---

## Verified Outcomes

- **End-to-End Production Stability**: Production runs live on `7.0.3`, powering daily Health Connect incremental sync, FIT cycling archival, energy modeling, and AI reviews—completely unaffected by public Demo distribution work.
- **Audited Public Demo & Hardware Verification**: The signed `7.0.4-demo.1` Demo APK passed physical Android in-place upgrade and functional verification; the full APK **sensitive-data scan found no matches**, and the Demo OTA public bandwidth/rate/egress guard passed live acceptance and rollback drills on ECS.
- **Reproducible Automated Verification**: This Showcase repository passes **22 Web tests** and **7 Android JVM tests**, backed by full Web, Demo JVM, Prod JVM, and server OTA guard regression suites on the main codebase.

> Full version details, APK SHA-256 checksums, test counts, and explicit caveats (including that the offline Showcase APK does not claim physical-device sign-off and that the separate VVM test utility is not counted under VitaViz) are documented in [Verification & Release Evidence](docs/verification.md).

---

## Developer Role & AI Collaboration

The author independently led the full product and engineering lifecycle:

- **Product & Architecture Ownership**: Defined user pain points, metric semantics, client-cloud authority boundaries, multi-source deduplication, liquid-glass UI standards, privacy isolation, and dual-channel OTA protection.
- **Planning, QA & Release Governance**: Structured iterative milestones, executed automated regression and physical-device upgrade verification, and directed security remediation and live channel risk management.
- **AI-Assisted Development**: Collaborated extensively with **Codex** and **Antigravity** across implementation, refactoring, automated testing, security scanning, visual capture, and documentation—while retaining human ownership over architectural coherence, verification, and release gates.

---

## Run This Showcase Locally

To inspect the sanitized Showcase source or preview the offline web app locally (requires Node.js 22.13+ and npm):

```sh
cd web
npm ci --ignore-scripts
npm test
npm run build
npm run preview
```

Open `http://127.0.0.1:4173` (recommended `393 × 852` mobile viewport). Try logging a fictional meal in **Overview** and resetting it via **本地数据与隐私**, or ask `最近一周睡眠怎么样？` in **AI** to see the local template review. For building the offline Android Showcase container, see [Build Guide](docs/build.md).

---

## Technical Documentation & Code References

- **Documentation**: [Architecture & Sync](docs/architecture.md) · [Build & Verification](docs/build.md) · [Verification & Release Evidence](docs/verification.md) · [Scope & Privacy](docs/scope.md) · [Milestones](CHANGELOG.md)
- **Inspectable Source Entry Points**:
  - Sync window & receipt contracts: [`SyncContract.kt`](app/src/test/java/org/example/vitaviz/showcase/SyncContract.kt) · [`SyncContractTest.kt`](app/src/test/java/org/example/vitaviz/showcase/SyncContractTest.kt)
  - Offline WebView native shell: [`MainActivity.kt`](app/src/main/java/org/example/vitaviz/showcase/MainActivity.kt)
  - Time-aware energy logic & tests: [`energyView.ts`](web/src/utils/energyView.ts) · [`energy68.test.ts`](web/src/tests/energy68.test.ts) · [`balance681.test.ts`](web/src/tests/balance681.test.ts)
  - Synthetic engine & privacy reset: [`syntheticGenerator.ts`](web/src/demo/syntheticGenerator.ts) · [`demoStore.ts`](web/src/demo/demoStore.ts) · [`privacy.test.ts`](web/src/tests/privacy.test.ts)
  - Liquid glass & motion regressions: [`phase70b-glass.test.ts`](web/src/tests/phase70b-glass.test.ts) · [`phase701-polish.test.ts`](web/src/tests/phase701-polish.test.ts)
  - Sports & cycling view: [`SportsPage.tsx`](web/src/components/SportsPage.tsx)

---

> **Copyright & Licensing**: **No open-source license is granted** for this repository. All rights to the source code, UI design, and documentation assets remain with the author; third-party dependencies retain their respective licenses. See [Scope & Privacy](docs/scope.md).
