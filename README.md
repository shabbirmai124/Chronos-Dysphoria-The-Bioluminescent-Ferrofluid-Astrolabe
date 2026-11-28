# Chronos Dysphoria: The Bioluminescent Ferrofluid Astrolabe

An interactive, zero-asset **WebGL / Three.js (`r172`)** procedural 3D simulation depicting an ancient-futuristic kinetic astrolabe suspending a sleek, undulating liquid-mercury chrome core inside an engraved optical glass containment sphere (`r = 2.05`). Every surface detail—from low-frequency Ashima 3D Simplex liquid-chrome swells and satin champagne-gold architectural bands to circular studio PMREM reflections, dark-indigo volumetric backlighting, dipole plasma arcs, and soft-knee HDR bloom—is generated 100% procedurally inside a single self-contained [`index.html`](index.html) file.

---

## Table of Contents

1. [Visual Showcase (10 Live Captures)](#visual-showcase-10-live-captures)
2. [Core Architecture & Visual Engineering](#core-architecture--visual-engineering)
3. [Interactive Controls, Presets & Telemetry](#interactive-controls-presets--telemetry)
4. [Quick Start & Local Execution](#quick-start--local-execution)
5. [Shader & Material Technical Breakdown](#shader--material-technical-breakdown)
6. [Project Structure](#project-structure)

---

## Visual Showcase (10 Live Captures)

All screenshots below were captured directly at `1440×900` from the live WebGL render of [`index.html`](index.html).

### 1. Default Harmonic Equilibrium & Full HUD
![Harmonic HUD Overview](docs/images/01-harmonic-hud-overview.png)
Default **Harmonic** state (`Liquid Swell: 0.22`, `Wave Frequency: 0.85`, `Astrolabe Velocity: 1.00x`, `Bioluminescence: 0.42`, reading `Flux 3.79 T` / `Harmonic 6.1 Hz` / `FPS 60`) showing the satin champagne-gold & dark titanium architectural bands, sleek liquid-chrome core, `r = 2.05` optical glass containment shell, dark-indigo backlight, and fully visible startup HUD panels.

---

### 2. Cinema Mode Hero View (`H` Key)
![Cinema Mode Hero View](docs/images/02-cinema-hero-view.png)
Pressing `H` (or clicking **HUD [H]**) toggles Cinema Mode cleanly, showcasing the wide undulating liquid-mercury swells, smooth round emissive `SphereGeometry(0.08, 32, 32)` light orbs, circular studio reflections, and dark-indigo atmospheric silhouette.

---

### 3. Liquid-Chrome Macro Close-Up (`IcosahedronGeometry(1.45, 96)`)
![Ferrofluid Macro Close-Up](docs/images/03-ferrofluid-macro-closeup.png)
Macro view highlighting the smooth low-frequency liquid-mercury undulations (`unitDir * 0.85`, `0.22` max swell, zero `abs()` or sharp `pow()` ridges), seamless finite-difference normals (`eps = 0.02`), and crystal-clear optical glass containment highlights.

---

### 4. Solid Architectural Champagne-Gold Rings & Micro-Gears
![Mechanical Gimbal Gears](docs/images/04-mechanical-gimbal-gears.png)
Detailed view of the thickened `TorusGeometry` gimbal rings (`0.075` outer band, `0.055` middle band) in satin champagne-gold (`#ffd27d`) and dark titanium, illuminated by the top-front-left `DirectionalLight(0xffffff, 2.5)` with `24` instanced clamps and counter-rotating planetary gear stations.

---

### 5. Polar Orbit & Dipole Magnetic Field Arcs
![Dipole Polar Orbit](docs/images/05-dipole-polar-orbit.png)
Elevated polar camera orbit exposing the `16` `CatmullRomCurve3` / `TubeGeometry` magnetic dipole field lines arcing outside the `2.05` glass shell from North (`+Y`) to South (`-Y`) poles with traveling plasma packets and real-time gimbal shadows.

---

### 6. Magnetic Surge Preset
![Magnetic Surge Preset](docs/images/06-magnetic-surge-preset.png)
**Magnetic Surge** preset (`Liquid Swell: 0.22`, `Wave Frequency: 0.95`, `Astrolabe Velocity: 1.60x`, `Bioluminescence: 0.54`) accelerating multi-axis gimbal precession and fluid convection.

---

### 7. Chronos Stasis Preset
![Chronos Stasis Preset](docs/images/07-chronos-stasis-preset.png)
**Chronos Stasis** preset (`Liquid Swell: 0.14`, `Wave Frequency: 0.65`, `Astrolabe Velocity: 0.30x`, `Bioluminescence: 0.32`) demonstrating serene, slow-motion zero-gravity liquid chrome equilibrium.

---

### 8. Abyssal Singularity Preset
![Abyssal Singularity Preset](docs/images/08-abyssal-singularity-preset.png)
**Singularity** preset (`Liquid Swell: 0.22`, `Wave Frequency: 0.98`, `Astrolabe Velocity: 2.05x`, `Bioluminescence: 0.66`) running peak wave frequency and rapid gimbal precession.

---

### 9. Golden-Cyan Harmonic Shockwave Pulse (`Space` Key)
![Singularity Pulse Shockwave](docs/images/09-singularity-pulse-shockwave.png)
Captured mid-pulse after pressing `Space` or **Trigger Singularity Pulse** (`Flux 6.74 T` / `Harmonic 11.2 Hz`): a golden-cyan spherical harmonic ripple sweeps across the liquid-chrome blob, an additive `TorusGeometry` shockwave expands outward, the gimbals temporarily spin up, and the camera FOV pulses dynamically.

---

### 10. Interactive 3D Magnetic Cursor Attraction (`Mag Cursor`)
![Magnetic Cursor Pull](docs/images/10-magnetic-cursor-pull.png)
With **Mag Cursor** enabled, projecting the pointer onto a camera-facing raycaster plane (`uMouse3D`) gently swells and leans nearby liquid-chrome curves toward the cursor inside the glass containment shell.

---

## Core Architecture & Visual Engineering

| Subsystem | Implementation Details |
| :--- | :--- |
| **Zero External Assets & Zero Sprite Quads** | Single-file ES Module HTML app (`three@0.172.0`) with **zero** `THREE.Sprite`, `SpriteMaterial`, `PlaneGeometry`, or `PointsMaterial`; all glowing orbs and ring nodes are real 3D `SphereGeometry(0.08, 32, 32)` meshes. |
| **Liquid-Chrome Core** | `IcosahedronGeometry(1.45, 96)` merged into an indexed mesh via `mergeVertices`; displaced purely by low-frequency single-octave Ashima 3D Simplex noise (`unitDir * 0.85`, max `0.22` swell, no `abs()` or sharp `pow()`), with grazing Fresnel iridescence (`0.65`). |
| **Normalized GPU Normals & Shadows** | Finite-difference `objectNormal` calculation at `eps = 0.02` normalized before `#include <defaultnormal_vertex>`, with `transformedNormal` re-normalized before `<normal_vertex>`, mirrored in `mercuryDepthMaterial` for `PCFSoftShadowMap` shadows. |
| **Circular Studio Light-Stage PMREM** | Custom procedural light-stage fed into `PMREMGenerator` built solely with round `CircleGeometry` domes (overhead, back-left, back-right) and a `SphereGeometry` bounce light (`scene.environmentIntensity = 1.45`)—preventing rectangular reflections. |
| **Volumetric Indigo Backlight** | `SphereGeometry(3.35, 48, 48)` `BackSide` Fresnel shader casting a soft dark-indigo glow behind the core so dark liquid-chrome edges separate cleanly from the void. |
| **Optical Glass Containment Shell** | `SphereGeometry(2.05, 96, 96)` with `MeshPhysicalMaterial` (`transmission: 0.96`, `ior: 1.48`, `roughness: 0.03`, `thickness: 0.25`, `specularIntensity: 1.0`, `transparent: true`) and procedural `1024×512` meridian engraving maps. |
| **Thickened Architectural Rings** | `3` concentric `THREE.Group` gimbal assemblies using solid `TorusGeometry` bands (`0.048` inner, `0.055` middle, `0.075` outer) in satin champagne-gold (`#ffd27d`, `metalness: 0.85`, `roughness: 0.20`) and dark titanium (`#263142`), `24` instanced clamps per ring, `2048×256` vernier ruler maps, and planetary gears. |
| **Dedicated Key Lighting & HDR Pipeline** | `DirectionalLight(0xffffff, 2.5)` at `(5, 8, 6)` + `3` orbiting `PointLight` spheres (`0x00f0ff`, `0xff1488`, `0xffaa33`) -> `4`-sample MSAA `HalfFloatType` target -> `RenderPass` -> `HdrLimiterShader` (soft-knee HDR cap preventing mipmap square bloom) -> `UnrealBloomPass` (`0.42`, `0.48`, `0.78`) -> `OutputPass` (`ACESFilmicToneMapping`) -> `CinemaLensShader`. |

---

## Interactive Controls, Presets & Telemetry

### Mouse & Keyboard Shortcuts

| Input | Action |
| :--- | :--- |
| **Left-Drag** | Orbit 3D camera around the astrolabe (`OrbitControls` with damping `0.045`) |
| **Scroll Wheel** | Zoom camera smoothly (`minDistance: 4.4`, `maxDistance: 24.0`) |
| **Hover Pointer** | Raycast pointer into 3D space (`uMouse3D`) so nearby liquid-chrome swells lean toward cursor |
| **`Space`** | Trigger golden-cyan harmonic surface ripple, expanding `TorusGeometry` shockwave, gimbal spin-up, and camera FOV pulse |
| **`H`** | Toggle **Cinema Mode** (both HUD panels are forced visible on load and hide only when toggled) |

### Control Deck & Temporal Resonance Presets

| Preset | Liquid Swell | Wave Frequency | Astrolabe Velocity | Bioluminescence (Bloom) |
| :--- | :---: | :---: | :---: | :---: |
| **Harmonic** (Default) | `0.22` | `0.85` | `1.00x` | `0.42` |
| **Magnetic Surge** | `0.22` | `0.95` | `1.60x` | `0.54` |
| **Chronos Stasis** | `0.14` | `0.65` | `0.30x` | `0.32` |
| **Singularity** | `0.22` | `0.98` | `2.05x` | `0.66` |

---

## Quick Start & Local Execution

1. **Direct Browser Launch**: Open [`index.html`](index.html) directly in Chrome, Edge, or Firefox (requires internet access for the `unpkg.com` Three.js `0.172.0` ES module CDN).
2. **Local Static Server (Recommended)**:
   ```bash
   python -m http.server 8765 --bind 127.0.0.1
   ```
   Then open `http://127.0.0.1:8765/index.html` (hard-refresh with `Ctrl+Shift+R` if viewing an earlier cached tab).

---

## Project Structure

```text
Chronos Dysphoria The Bioluminescent Ferrofluid Astrolabe/
├── index.html                                  # Complete single-file Three.js WebGL2 experience
├── README.md                                   # Full technical documentation & 10-image showcase
└── docs/
    └── images/
        ├── 01-harmonic-hud-overview.png        # Default Harmonic mode + startup HUD visibility
        ├── 02-cinema-hero-view.png             # Fullscreen Cinema Mode (HUD hidden)
        ├── 03-ferrofluid-macro-closeup.png     # Macro close-up of liquid chrome & glass shell
        ├── 04-mechanical-gimbal-gears.png      # Thickened champagne-gold rings & micro-gears
        ├── 05-dipole-polar-orbit.png           # Polar view of 16 magnetic dipole field lines
        ├── 06-magnetic-surge-preset.png        # Magnetic Surge preset
        ├── 07-chronos-stasis-preset.png        # Chronos Stasis low-swell equilibrium
        ├── 08-abyssal-singularity-preset.png   # Abyssal Singularity peak wave frequency
        ├── 09-singularity-pulse-shockwave.png  # Golden-cyan shockwave & FOV pulse mid-surge
        └── 10-magnetic-cursor-pull.png         # 3D raycaster magnetic cursor liquid lean
```
