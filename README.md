<div align="center">

<!-- Replace this URL with your actual banner screenshot or generated hero image -->
<img src="./docs/assets/astrava-banner.png" alt="ASTRAVA 3D Tactical Digital Twin Banner" width="100%" />

# 🛰️ ASTRAVA
### *Zero GPS. Zero Cellular. Zero New Hardware.*
**3D Tactical Digital Twin & GPS-Denied Convoy Navigation Command Center**

[![Innerve 11.0](https://img.shields.io/badge/Innerve_11.0-AIT_Pune-00F5D4?style=for-the-badge&logo=shield&logoColor=070B14)](https://innerve.tech)
[![Track](https://img.shields.io/badge/Track-Defence_Systems-EF4444?style=for-the-badge)](https://innerve.tech)
[![Status](https://img.shields.io/badge/Build-100%25_Pure_Software-0EA5E9?style=for-the-badge)]()
[![License](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](LICENSE)

<br />

[![React](https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB)]()
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat-square&logo=typescript&logoColor=white)]()
[![Three.js](https://img.shields.io/badge/Three.js_/_R3F-000000?style=flat-square&logo=three.js&logoColor=white)]()
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white)]()
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)]()

[Live Demo](#) • [System Architecture](#system-architecture) • [Key Features](#key-features) • [Math Behind Drift Control](#the-math-keeping-drift-bounded) • [Quick Start](#quick-start)

</div>

---

## 🚨 The Problem

In high-altitude border corridors (**Ladakh, Arunachal Pradesh, Zoji La**), dense forest belts, and **Electronic Warfare (EW)** jamming zones:
1. **GPS jamming and spoofing** blind military convoys and disaster-relief fleets within seconds.
2. **Cellular towers do not exist**—every cloud-based fleet tracker freezes instantly.
3. When lead and trailing vehicles lose sight around blind hairpin bends, **convoy spacing collapses**, risking collisions, stranding, or ambush.
4. Legacy military Ring-Laser INS (Inertial Navigation Systems) cost **₹10L–₹50L+ per vehicle** and require years of hardware retrofitting.

> **ASTRAVA** solves this purely in software—turning any existing smartphone or rugged tablet into a **zero-infrastructure, anti-spoof tactical navigation node**.

---

## 📸 Visual Preview

| 3D Tactical Valley & Convoy Sync | EW Jamming Dome & Spoof Rejection |
| :---: | :---: |
| <img src="./docs/assets/preview-3d-twin.png" alt="3D Mountain Digital Twin" width="100%" /> | <img src="./docs/assets/preview-jammer.png" alt="EW Jamming Dome Active" width="100%" /> |
| *Procedural 3D mountain pass with 5-vehicle convoy & terrain-clamped meshes* | *Interactive red EW Jammer Dome forcing live switch to EKF dead-reckoning* |

| Split-Screen: GPS vs. ASTRAVA | 24-Byte Tactical Radio Terminal |
| :---: | :---: |
| <img src="./docs/assets/preview-split-view.png" alt="GPS Spoofing Comparison" width="100%" /> | <img src="./docs/assets/preview-packet-inspector.png" alt="24-Byte Binary Packet Inspector" width="100%" /> |
| *Standard GPS teleports into a cliff while ASTRAVA stays dead-on* | *Live hex frames proving ultra-low-bandwidth radio compatibility* |

*(Tip: Replace the `./docs/assets/*.png` images with screenshots captured directly from your running app!)*

---

## ✨ Key Features

* **🏔️ 100% Offline 3D Digital Twin (React Three Fiber)**
  * Procedural multi-octave mountain heightmap (snow ridges, rocky slopes, contour wireframe toggle, dynamic fog).
  * Realistic winding mountain road with a **5-vehicle tactical convoy** (Lead Scout + 3 Cargo + Tail Recovery) that pitches and rolls naturally with terrain slope.
* **🎯 Interactive "EW Jammer Brush" (God-Mode)**
  * Click anywhere on the 3D terrain to drop, resize, or remove **pulsing red RF/GPS jamming domes** (500 m – 3 km radius).
  * The instant a vehicle enters a dome, GPS locks out and status flips to `JAMMED — EKF ACTIVE`.
* **🛡️ Physics-Based GPS Spoofing Guard**
  * One-click **`INJECT GPS SPOOF`** teleports raw GPS 1.5–2 km off-road into a cliff.
  * Real-time Mahalanobis divergence gate flags **`SPOOF DETECTED (>18σ)`**, quarantines fake coordinates, and locks onto inertial fusion.
* **📡 24-Byte Binary Packet Inspector**
  * Live scrolling hex terminal showing exact simulated **24-byte encrypted frames** (`0x0A 0x3F 0x91...`) exchanged between vehicles.
  * Includes adjustable **Packet Loss (0–90%)**, **Radio Range**, and **Time-Scale** sliders to simulate real VHF/UHF/LoRa tactical links.
* **⚠️ Terrain-Aware Convoy Spacing & Gap-Break Alerts**
  * Continuously computes inter-vehicle 3D & road-arc distance.
  * Highlights broken links in amber/red with **`CONVOY GAP BREAK`** alerts and recommended catch-up speeds.
* **📱 Dual Input Mode (Simulation + Live Phone IMU)**
  * Runs out-of-the-box with a deterministic high-altitude replay so demos never fail, plus an optional **`LIVE PHONE IMU`** toggle hooked into `DeviceMotionEvent` / `DeviceOrientationEvent`.
* **🎥 Camera Presets & Split-View Storytelling**
  * Switch seamlessly between **Tactical Orbit**, **Chase Cam**, and **Top-Down Map**, plus a live **Ghost GPS vs. ASTRAVA Truth** ribbon overlay.

---

## ⚖️ Why ASTRAVA Wins

| Solution | Works Offline? | Survives GPS Jamming? | Detects Spoofing? | Cost / Vehicle |
| :--- | :---: | :---: | :---: | :---: |
| Google / Offline Maps | Maps only (no blue dot) | ❌ No | ❌ No | ₹0 |
| Standard Fleet GPS | ❌ No | ❌ No | ❌ No | ₹15,000+ |
| Military Ring-Laser INS | ✅ Yes | ✅ Yes | ✅ Yes | ₹10L–₹50L+ |
| **ASTRAVA (Pure Software)** | **✅ 100% Yes** | **✅ Yes** | **✅ Yes** | **₹0** |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    subgraph Input["1. Sensor / Sim Input Layer"]
        A[Phone IMU Sensors\nAccel • Gyro • Mag]
        B[Deterministic 3D\nTerrain Replay Engine]
    end

    subgraph Core["2. ASTRAVA Fusion Core"]
        C[Extended Kalman Filter\nEKF Sensor Fusion]
        D[Zero-Velocity Update\nZUPT Drift Clamping]
        E[Mahalanobis Spoof Gate\n>3σ Warn • >10σ Lockout]
    end

    subgraph Sync["3. Tactical Sync Layer"]
        F[24-Byte Binary Encoder\nPacket Loss Simulator]
    end

    subgraph UI["4. 3D Command Center"]
        G[React Three Fiber\n3D Terrain Digital Twin]
        H[EW Jammer Domes &\nSpoof Alert Feed]
        I[Convoy Spacing &\nGap-Break Engine]
    end

    A --> C
    B --> C
    C <--> D
    C <--> E
    C --> F
    F --> G
    F --> H
    F --> I
