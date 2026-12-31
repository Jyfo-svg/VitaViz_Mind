# VitaViz · Multi-Source Personal Health & Cycling Analytics

[中文](README.md) · [Architecture & Sync](docs/architecture.md) · [Build & Verification](docs/build.md) · [Scope & Privacy](docs/scope.md) · [Milestones](CHANGELOG.md)

> **Release & Repository Boundaries (Read First)**
>
> - **VitaViz Production (`cn.com.jyfo.vitaviz`)**: Personal end-to-end production client and cloud authoritative backend. The live production OTA baseline is **`7.0.3` (`versionCode: 70004`)**. Production server code, credentials, signing keys, and real health records are not distributed in this repository.
> - **VitaViz Public Demo APK (`cn.com.jyfo.vitaviz.demo`)**: Standalone public-facing Android experience package. All health, nutrition, workout, and AI features run locally on deterministic synthetic data, while keeping an isolated Demo-channel signed OTA updater. The live Demo OTA baseline is **`7.0.4-demo.1` (`versionCode: 70005`)**, scheduled for initial distribution via **GitHub Releases** (see [Section 10](#10-try--download)).
> - **This Repository (GitHub Showcase Source)**: A sanitized, completely offline source showcase (`org.example.vitaviz.showcase`, version `7.0.3-showcase.1 / versionCode: 2`) for code inspection and local build verification. It includes the product-grade UI, motion polish, charts, synthetic data engine, and sync contract unit tests, and **excludes** the Demo native OTA client, production cloud services, device admission, and production signing. It is neither the complete Demo binary source nor the production source.

---

## 1. Project Overview

**VitaViz** is a client-cloud personal health and cycling analytics product spanning wearable/bike-computer ingestion, cloud authoritative storage, energy and trend fusion models, fact-driven AI reviews, and a native Android client experience.

It unifies **sleep, heart rate, steps, dietary intake and macros, general workouts, and dedicated cycling metrics** on a single timeline to solve two persistent engineering problems:

1. **Fragmented, asynchronous data sources**: Records arrive from phones, watches, bike computers, and manual meal logs on different schedules. How do you show responsive intraday progress today while keeping weekly and monthly statistics auditable after late-arriving samples sync?
2. **Public showcase without privacy exposure**: How do you deliver a realistic downloadable product demo and reviewable engineering codebase with zero leakage of real personal health data, private infrastructure, or credentials?

---

## 2. Problem & Motivation

Personal health and cycling records are fragmented across incompatible ecosystems:

- **Siloed platforms**: Sleep and heart rate reside in wearables and Health Connect; cycling distance, elevation, and heart-rate load live in bike computers (iGPSPORT / historical Strava); nutrition lives in manual notes or separate trackers.
- **Cross-source duplication**: A single outdoor ride can appear in both Health Connect and a bike computer FIT file. Naive aggregation double-counts workout duration and active calories.
- **Late arrivals and open-day distortion**: Resting heart rate and sleep stages frequently settle across midnight or a day later. Including an unfinished "today" in 7-day or 30-day averages—or zero-filling missing samples—silently corrupts trend baselines.
- **Unconstrained LLM summaries**: Feeding raw unaggregated numbers directly to a general-purpose LLM invites arithmetic hallucination, inconsistent date windows, and non-reproducible advice.

VitaViz addresses these gaps with a **single cloud authoritative store, explicit time-boundary contracts, deterministic computation, and mobile-first native UI polish**.

---

## 3. Product Design

### Positioning & Design Principles

- **Live intraday vs. closed-day separation**: Daily views display real-time accumulation and quick logging; multi-day trends include only valid closed days and keep missing metrics explicitly blank rather than zero-filled.
- **Computation separated from AI narration**: Deterministic code computes every average, delta, macro breakdown, and energy projection; the LLM layer synthesizes readable insights solely from structured fact packs.
- **Mobile-first liquid glass visual system**: Full light and dark theme support, smooth 165ms fade-only transitions on tab bar and segmented-control clicks, 2D planar drag paging during swipe gestures (no disorienting 3D flips), and lifecycle-safe interactive donut chart lift animations.

### Four Core Modules

| Module | Purpose | Key Capabilities |
|---|---|---|
| **1. Overview** | Single-screen daily health snapshot & calorie balance | Sleep, heart rate, steps, nutrition, and active expenditure summaries; intraday energy progress & deficit/surplus; quick meal/workout logging and local privacy controls |
| **2. Trends** | Multi-period cross-metric comparison | 7-day / 30-day / custom range trend charts; interactive macro breakdown donut (slice click lift); dual-metric overlay; closed-day filtering without zero-filling |
| **3. AI Assistant** | Fact-grounded natural-language health review | Conversational Q&A over sleep, diet, energy balance, cycling, and periodic summaries; production uses server fact packs & constrained queries, while Demo/Showcase run local deterministic mock responses |
| **4. Sports & Cycling** | Dedicated cycling analytics alongside general workouts | Cycling distance, moving time, average speed, elevation gain, and heart-rate load; deduplicated single-ride details; separate view for non-cycling training sessions |

---

## 4. Development Roadmap

VitaViz evolved iteratively from local data collection and static dashboards into a cloud authoritative backend, native Android app, multi-source fusion engine, fact-driven AI assistant, dual-channel signed OTA infrastructure, and sanitized public Demo distribution:

```mermaid
flowchart LR
  S1["Stage 1 · Early Collector & Web (Windows / SQLite / static views)"] --> S2["Stage 2 · Cloud Authority & Ingestion (4.7-4.10 · ECS / FIT / diet)"]
  S2 --> S3["Stage 3 · Android App & Sync Engine (6.0-6.2 · Kotlin / queue / admission)"]
  S3 --> S4["Stage 4 · Isolated Demo & Dual OTA (6.3-6.6 · synthetic / signed OTA)"]
  S4 --> S5["Stage 5 · Energy Fusion & UI Upgrade (6.7-7.0.3 · closed-day / liquid glass)"]
  S5 --> S6["Stage 6 · Public Demo Hardening (7.0.4-demo.1 · privacy / OTA guard)"]
```

| Stage | Versions | Verifiable Milestones |
|---|---|---|
| **Early Prototype** | Early Web Repo | Windows-based health ingestion, local SQLite store, and static web dashboard (legacy publish path retired) |
| **Cloud Authority** | `4.7 – 4.10` | Authoritative SQLite store with revision logs on ECS; iGPSPORT FIT cycling ingestion, nutrition logging, and Health Connect source handling |
| **Native Android App** | `6.0 – 6.2` | VitaViz Android client (Kotlin + WebView); IME/haptics polish, durable native sync queue, and hardware-signed device admission |
| **Demo & Dual-Channel OTA** | `6.3 – 6.6` (`60601`) | Standalone Demo channel with deterministic synthetic engine; private dashboard cache, 7-day resting HR lookback, and independent Prod/Demo signed OTA |
| **Fusion & Unified Metrics** | `6.7 – 6.8.2` (`60702 – 60803`) | Separate non-cycling (`46d2c_refit`) and cycling (`v3b_cycling`) energy models; intraday projection vs. closed-day trend isolation; streamlined AI reports and quota controls |
| **Visual & Motion Upgrade** | `7.0.x – 7.0.3` (`70004`) | Liquid glass visual system across light/dark modes; 165ms fade navigation, 2D planar drag paging, and donut lifecycle fixes; **current live Prod baseline** |
| **Public Demo Remediation** | `7.0.4-demo.1` (`70005`) | Removed all hardcoded personal diet constants and developer handles; hardened multi-layer local privacy reset and opt-in diagnostics; retired all legacy sensitive Demo APKs (`HTTP 410`); built Demo OTA rate/concurrency/egress guard; **current live Demo OTA baseline** |

---

## 5. System Architecture

The diagram below illustrates the full end-to-end architecture across VitaViz Production, the downloadable Public Demo APK, and this offline GitHub Showcase repository:

```mermaid
flowchart TB
  subgraph sources["Multi-Source Inputs (Production Only)"]
    HC["Health Connect (Sleep / HR / Steps / Workouts)"]
    FIT["iGPSPORT FIT & Legacy Strava (Dedicated Cycling)"]
    MANUAL["Mobile Manual Logging (Diet / Workouts)"]
  end

  subgraph prodClient["VitaViz Production Android (Live 7.0.3 / 70004)"]
    SYNC["Kotlin Paged Reader + Durable Queue (Overlap / Checkpoints / Receipts)"]
    PUI["React + TypeScript + ECharts (WebView + Private Cache)"]
    POTA["Prod Native OTA Updater (Hardware-Signed Admission)"]
  end

  subgraph cloud["Cloud Backend (ECS · Node.js / TypeScript + SQLite)"]
    ADMIT["Device Admission & Idempotency Layer"]
    DB[("Authoritative SQLite Store (Records / Sources / Revisions)")]
    FUSE["Deduplication & Energy Fusion (46d2c_refit + v3b_cycling)"]
    PROJ["Daily & Closed-Day Projections"]
    AI["Fact Packs + Constrained Queries + Server LLM Adapter"]
    OTASRV["Dual-Channel Signed OTA Service (Authenticated Prod / Isolated Demo)"]
  end

  subgraph demoApp["VitaViz Public Demo APK (Live 7.0.4-demo.1 / 70005)"]
    DSYN["Seeded Synthetic Data Engine + Local SQLite & Mock AI"]
    DUI["Full 7.0.4 Liquid Glass UI"]
    DOTA["Demo Signed OTA Updater (Network Used Only for Demo OTA)"]
  end

  subgraph showcase["This Repo · GitHub Showcase Source (7.0.3-showcase.1)"]
    SSYN["Offline Synthetic Data + Template AI (No Internet / No OTA / No HC)"]
    STEST["Sync Contract & Privacy Test Suite"]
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
  OTASRV -->|Authenticated Prod Channel| POTA
  OTASRV -.->|Isolated Demo Channel| DOTA
  DSYN --> DUI
  SSYN -.-> STEST
```

### Comparison Across Product Variants

| Aspect | VitaViz Production (Prod) | VitaViz Public Demo (APK) | This Repo (Showcase Source) |
|---|---|---|---|
| **Application ID** | `cn.com.jyfo.vitaviz` | `cn.com.jyfo.vitaviz.demo` | `org.example.vitaviz.showcase` |
| **Current Version Status** | Live Prod OTA **`7.0.3` (`70004`)** | Live Demo OTA **`7.0.4-demo.1` (`70005`)** (prepared for GitHub Releases) | Repo version **`7.0.3-showcase.1` (`versionCode: 2`)** |
| **Data Source** | Personal Health Connect + FIT + ECS authoritative DB | 100% local synthetic dataset + local fictional edits | 100% local synthetic dataset + local fictional edits |
| **Network Scope** | Full sync, AI backend, authenticated Prod OTA | **All business features run locally**; network used strictly for Demo OTA | **100% offline**; APK declares zero `INTERNET` permission |
| **Real Data / Credentials** | Private self-hosted deployment only | **None** (0 leaks in full APK binary scan) | **None** (sanitized client & contract tests only) |
| **Public Availability** | Private | Signed public experience APK (via GitHub Releases) | Publicly reviewable & locally buildable source |

---

## 6. Key Engineering Challenges & Solutions

### 1) Multi-Source Workout & Cycling Deduplication
- **Challenge**: The same ride can arrive from both a bike computer FIT file and phone Health Connect with minute-level timestamp drift; naive merging double-counts distance and expenditure.
- **Solution**: The backend parses FIT activities with identity deduplication and performs **two-way unique matching** against legacy Strava and Health Connect cycling windows. Read projections emit a single canonical cycling workout and remove matched Health Connect rides from the general workout list; ambiguous matches enter review rather than silently overwriting data.

### 2) Offline Backlog Replay & Idempotent Sync
- **Challenge**: Mobile networks drop mid-upload or kill background tasks after Health Connect reads, risking silent data loss or duplicate writes.
- **Solution**: Read checkpoints and server-acknowledged progress are decoupled. Reads use bounded overlapping lookback windows (24h initial, 12h incremental overlap, plus 7-day resting HR lookback) and persist immutable batches with digests before upload. The server processes revisions idempotently, and the client dequeues only after verifying receipt digest, mode, and row counts. Executable contract tests live in [`SyncContract.kt`](app/src/test/java/org/example/vitaviz/showcase/SyncContract.kt).

### 3) Time-Aware Energy Fusion
- **Challenge**: Daily non-cycling movement and sustained outdoor cycling follow distinct energy profiles, while unfinished intraday totals distort multi-day averages.
- **Solution**: Non-cycling days use `46d2c_refit` while cycling days use `v3b_cycling` (combining moving duration, heart-rate load, and off-ride activity). Intraday views scale resting baseline by elapsed Beijing-time fraction plus accrued activity, transitioning to pending-calibration across midnight; trends strictly evaluate valid closed days and leave missing entries blank. See [`energyView.ts`](web/src/utils/energyView.ts) and [`energy68.test.ts`](web/src/tests/energy68.test.ts).

### 4) Fact-Driven AI Analysis
- **Challenge**: Passing raw unvalidated metrics directly into LLMs leads to arithmetic errors, window drift, and unbounded API costs.
- **Solution**: **Code computes facts; models synthesize explanations.** The production backend assembles verified fact packs and constrained query tools before invoking the LLM adapter under rate, concurrency, timeout, and cost guards. Demo and Showcase replicate the UX locally via deterministic templates with zero external inference cost.

### 5) Strict Privacy & Data Isolation
- **Challenge**: Delivering a realistic public Demo and reviewable source repo without exposing personal records, handles, private endpoints, or legacy artifacts.
- **Solution**: Prod, Demo, and Showcase use separate Application IDs, signing certificates, and private storage namespaces. The `7.0.4` remediation purged all hardcoded personal diet constants and developer handles, hardened local reset to verify native SQLite deletion alongside web storage keys, drafts, and pending queues ([`privacy.test.ts`](web/src/tests/privacy.test.ts)), and made device diagnostics strictly opt-in for feedback exports.

### 6) Dual-Channel Signed OTA & Public Download Protection
- **Challenge**: Serving both private Prod updates and public Demo updates from a single lightweight server requires strict channel isolation and protection against download abuse.
- **Solution**: Both server and native clients verify channel identity, package ID, signing certificate, manifest signature, version code, and APK SHA-256 with `Range` resume support. Prod requires hardware-signed device admission; all legacy sensitive Demo APKs are permanently retired (`HTTP 410`). A dedicated Demo-only rate, concurrency, byte-pacing, anti-XFF-spoofing, and Beijing-day egress cap guard has been built and stress-tested with zero impact on Prod (pending ECS rollout).

---

## 7. Product Showcase

All screenshots below were captured from the live **`VitaViz 7.0.4-demo.1`** build at a `393 × 852` 2x mobile viewport. Every metric shown is procedurally generated synthetic data and does not represent personal health records or medical advice.

### Four Core Modules (Light Mode)

| Overview | Trends | AI Assistant | Sports & Cycling |
|:---:|:---:|:---:|:---:|
| ![7.0.4 Demo Overview](docs/screens/overview.png) | ![7.0.4 Demo Trends](docs/screens/trends.png) | ![7.0.4 Demo AI Assistant](docs/screens/assistant.png) | ![7.0.4 Demo Cycling Analytics](docs/screens/cycling.png) |

### Dark Liquid Glass, Local Privacy Reset & In-App Demo OTA

| Dark Mode Overview | Local Data, Privacy Reset & Feedback | Isolated In-App Demo OTA |
|:---:|:---:|:---:|
| ![7.0.4 Demo Dark Mode Overview](docs/screens/overview-dark.png) | ![7.0.4 Demo Privacy & Feedback Modal](docs/screens/settings-feedback.png) | ![7.0.4 Demo In-App OTA Prompt](docs/screens/ota-update.png) |

**UI & Motion Highlights**:
- Translucent liquid-glass surfaces and floating navigation bar with full light/dark theme parity.
- **165ms fade-only transitions** on tab bar and segmented-control taps; **2D planar drag tracking** on horizontal swipes (zero 3D flip artifacts).
- Interactive nutrition donut slice lift with lifecycle-safe animation recovery across tab switches and app resume.

---

## 8. Verified Outcomes

Every item below reflects verified local/live engineering records—no fabricated metrics or unverified claims:

| Area | Target | Verified Result |
|---|---|---|
| **Public Demo Distribution** | `cn.com.jyfo.vitaviz.demo` (`7.0.4-demo.1 / 70005`) | Privacy remediation complete, signed APK built (`5.02 MB`, SHA-256 `232d02d7...e5c5b2`) and published to Demo OTA; **verified on physical Android hardware** (in-place upgrade + functional walkthrough); full APK binary sensitive-data scan = **0 leaks**; all 8 legacy sensitive Demo APKs retracted and physically deleted (verified `HTTP 410`) |
| **Production Isolation & Regression** | `cn.com.jyfo.vitaviz` | Live Prod OTA remains stable on **`7.0.3` (`70004`)** with zero disruption; `7.0.4` shared codebase verified with **54/54 Web tests** and **73/73 Prod Android JVM tests** |
| **Demo Client Regression** | `VitaViz-6.1A` (`7.0.4`) | **13/13 Demo Android JVM tests** passing (package ID, signing, OTA channel isolation & compatibility); Playwright interaction suite passing (165ms fade switching, 2D drag paging, 8-scenario donut lift) |
| **Demo OTA Public Guard** | Server `DemoOtaGuard` | Strict TypeScript check passing; **5/5 integration & stress tests passing** (XFF spoofing defense, Range resume, per-IP/global concurrency, 40-request burst + mid-stream abort zero slot leak, Beijing-day egress cap, 100% Prod `200 OK` isolation; awaiting ECS rollout) |
| **Showcase Source Repo** | `org.example.vitaviz.showcase` (`7.0.3-showcase.1`) | Synced to 7.0.3 visual & motion baseline; **22/22 Web tests** + **7/7 Android JVM tests** passing; APK declares zero internet, package-install, or Health Connect permissions |

> **Honest Caveats**:
> - The offline Showcase APK built from this repository has passed local builds, permission checks, and mobile-viewport web verification, and does **not** claim physical-device sign-off.
> - **VVM (Health Connect Reader)** is a separate test utility; its binaries and device test runs are never counted toward VitaViz.

---

## 9. Developer Role & AI Collaboration

The author independently led the entire product and engineering lifecycle from concept to real-world mobile delivery:

- **Product & Requirements Ownership**: Defined core user problems, metric semantics, information architecture, liquid-glass visual direction, and light/dark interaction standards.
- **Architecture & Boundary Decisions**: Architected the client-cloud authoritative data split, two-way cycling deduplication, durable sync queue & receipt verification, time-aware energy projections, privacy isolation, and dual-channel signed OTA infrastructure.
- **Planning, Verification & Release Governance**: Planned iterative milestones, ran multi-round automated regression suites and physical-device upgrade acceptance, and directed security remediation and live channel risk mitigation.
- **AI-Assisted Engineering Workflow**: Actively collaborated with **Codex** and **Antigravity** across implementation, refactoring, automated test authoring, security auditing, visual capture, and technical documentation—while maintaining human ownership over architectural coherence, quality verification, and release gates.

---

## 10. Try & Download

### Option 1: Install the Downloadable Demo APK (Recommended for Full Mobile UX)

- **Distribution Channel**: The public signed **`VitaViz Demo v7.0.4-demo.1` (`versionCode: 70005`)** APK will be distributed through **GitHub Releases** of this repository.
- **Current Status**: Release candidate audited, verified on physical Android hardware, and checksummed; **the GitHub Releases entry is reserved and will open upon public release** (no placeholder or broken direct APK links are published ahead of time).
- **Artifact Verification Fingerprint**:
  - Application ID: `cn.com.jyfo.vitaviz.demo`
  - Size: `5,259,443 B` (`5.02 MB`)
  - APK SHA-256: `232d02d701ee651135491c53b1ddd45a7c5e79ee6feb8e3a950f29e6afe5c5b2`
- **First Install & In-App Demo OTA Updates**:
  1. Download and install the initial Demo APK from GitHub Releases (Android 9 / API 28+).
  2. Explore all modules immediately with synthetic data—no account login and zero access to your real health records.
  3. Future Demo updates can be checked and installed directly inside the app via the **isolated Demo OTA channel** with manifest signature verification, SHA-256 integrity checks, and compatible in-place upgrades that preserve your local demo entries (never receiving Prod packages).

### Option 2: Run & Inspect This Offline Showcase Source Locally

To review the sanitized codebase or preview the offline web interface locally (requires Node.js 22.13+ and npm):

```sh
cd web
npm ci --ignore-scripts
npm test
npm run build
npm run preview
```

Open `http://127.0.0.1:4173` (recommended mobile viewport `393 × 852`). Try logging a fictional meal in **Overview**, then reset it via **本地数据与隐私** in the top-right corner, or ask `最近一周睡眠怎么样？` in **AI** to inspect the local template review. Use fictional inputs only.

For building and testing the offline Android Showcase container (JDK 17, Gradle 8.11.1, Android SDK 36), see [Build & Verification](docs/build.md).

---

## 11. Technical Documentation

Existing engineering documentation and inspectable source references remain linked below:

- **Architecture & Sync Flows**: [Architecture & Sync](docs/architecture.md)
- **Build & Local Verification**: [Build & Verification](docs/build.md)
- **Distribution Scope & Privacy**: [Scope & Privacy](docs/scope.md)
- **Engineering History**: [Milestones](CHANGELOG.md)
- **Inspectable Core Contracts & Tests**:
  - Sync windows & receipt validation (Kotlin): [`SyncContract.kt`](app/src/test/java/org/example/vitaviz/showcase/SyncContract.kt) · [`SyncContractTest.kt`](app/src/test/java/org/example/vitaviz/showcase/SyncContractTest.kt)
  - Offline WebView native isolation shell: [`MainActivity.kt`](app/src/main/java/org/example/vitaviz/showcase/MainActivity.kt)
  - Time-aware energy calculations: [`energyView.ts`](web/src/utils/energyView.ts) · [`energy68.test.ts`](web/src/tests/energy68.test.ts) · [`balance681.test.ts`](web/src/tests/balance681.test.ts)
  - Privacy reset & synthetic data engine: [`privacy.test.ts`](web/src/tests/privacy.test.ts) · [`syntheticGenerator.ts`](web/src/demo/syntheticGenerator.ts) · [`demoStore.ts`](web/src/demo/demoStore.ts)
  - Visual & motion regression tests: [`phase70b-glass.test.ts`](web/src/tests/phase70b-glass.test.ts) · [`phase701-polish.test.ts`](web/src/tests/phase701-polish.test.ts)
  - Cycling & sports analytics view: [`SportsPage.tsx`](web/src/components/SportsPage.tsx)

---

> **Copyright & Licensing**: **No open-source license is granted** for this repository. All rights to the source code, UI design, and documentation assets remain with the author; third-party dependencies retain their respective licenses. See [Scope & Privacy](docs/scope.md).
