import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  clampLiquidParams,
  computeTelemetry,
  RESONANCE_PRESETS,
  type CameraPresetKey,
  type PresetKey,
  type TelemetrySnapshot,
} from '../utils/kinematics';
import {
  createAnisotropicBrushedMetalMaps,
  createGlassEngravingMaps,
  createRadialDustTexture,
} from '../utils/ProceduralMaps';
import { buildCircularStudioEnvironment } from './CircularStudioEnv';
import { createLiquidCore, type LiquidCoreBundle } from './LiquidCore';
import { createClockworkMechanism, type MechanismBundle } from './Mechanism';
import { CameraRig } from './CameraRig';
import type { SoundEngine } from '../utils/SoundEngine';

export interface TelemetryCallbackPayload extends TelemetrySnapshot {
  fps: number;
}

const BASE_FOV = 45;

// Soft-knee HDR limiter prevents single-pixel specular spikes from blooming into squares
const HdrLimiterShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      float peak = max(tex.r, max(tex.g, tex.b));
      if (peak > 1.65) {
        float excess = peak - 1.65;
        float compressed = 1.65 + (0.72 * excess) / (1.0 + excess);
        tex.rgb *= compressed / peak;
      }
      gl_FragColor = tex;
    }
  `,
};

function detectSoftwareWebGL(): boolean {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) ?? '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class AstrolabeApp {
  private readonly mountEl: HTMLElement;
  private readonly soundEngine: SoundEngine;
  private readonly onTelemetry: (data: TelemetryCallbackPayload) => void;
  private readonly isSoftwareGl: boolean;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly cameraRig: CameraRig;
  private readonly composer: EffectComposer | null;
  private readonly bloomPass: UnrealBloomPass | null;

  private readonly liquidCore: LiquidCoreBundle;
  private readonly mechanism: MechanismBundle;
  private readonly envTexture: THREE.Texture;
  private readonly disposeMaps: () => void;

  // Pre-allocated scratch vectors/matrices (zero GC in render loop)
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNDC = new THREE.Vector2();
  private readonly interactionPlane = new THREE.Plane();
  private readonly planeNormal = new THREE.Vector3();
  private readonly worldHit = new THREE.Vector3();
  private readonly camOffsetScratch = new THREE.Vector3();
  private readonly targetMouseWorld = new THREE.Vector3(0, 0, 2.3);
  private readonly invCoreMatrix = new THREE.Matrix4();
  private readonly localMouseVec = new THREE.Vector3();

  private pointerActive = false;
  private pointerFieldEnabled = true;
  private speedScale = RESONANCE_PRESETS.harmonic.velocity;
  private pulseStrength = 0;
  private shockwaveProgress = 1.0;
  private surgeSpinBoost = 0;
  private shaderTime = 0;
  private orbitalTime = 0;
  private frameCounter = 0;
  private fpsAccumulator = 0;

  private lastFrameMs = performance.now();
  private frameId = 0;
  private disposed = false;

  constructor(
    mountEl: HTMLElement,
    soundEngine: SoundEngine,
    onTelemetry: (data: TelemetryCallbackPayload) => void
  ) {
    this.mountEl = mountEl;
    this.soundEngine = soundEngine;
    this.onTelemetry = onTelemetry;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = mountEl.clientWidth || window.innerWidth;
    const height = mountEl.clientHeight || window.innerHeight;

    // 1. Scene & Atmospheric Void Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03050a);
    this.scene.fog = new THREE.FogExp2(0x03050a, 0.026);

    // 2. Camera
    this.camera = new THREE.PerspectiveCamera(BASE_FOV, width / height, 0.1, 140);
    this.camera.position.set(0, 2.2, 12.2);

    // 3. Renderer (ACESFilmic + SRGB + Software WebGL guard)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mountEl.appendChild(this.renderer.domElement);

    // 4. Circular-Only Studio PMREM Reflections (Zero Square Softboxes!)
    this.envTexture = buildCircularStudioEnvironment(this.renderer);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 1.4;

    // 5. Dedicated Three-Point Studio Lighting (Top-Front-Left Key 2.5 + Cool Rim + Hemi Fill)
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(5, 8, 6);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 26.0;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLightCyan = new THREE.DirectionalLight(0x28d6ff, 1.75);
    rimLightCyan.position.set(-7, 4.5, -6.5);
    this.scene.add(rimLightCyan);

    const hemiFill = new THREE.HemisphereLight(0x74a4ff, 0x1b1228, 0.55);
    this.scene.add(hemiFill);

    // 6. Procedural Surface Maps
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const metalMaps = createAnisotropicBrushedMetalMaps(maxAniso);
    const glassMaps = createGlassEngravingMaps(maxAniso);
    const dustTexture = createRadialDustTexture();
    this.disposeMaps = () => {
      metalMaps.dispose();
      glassMaps.dispose();
      dustTexture.dispose();
    };

    // 7. Build Core & Clockwork Mechanism
    this.liquidCore = createLiquidCore(this.scene, glassMaps, this.isSoftwareGl);
    this.mechanism = createClockworkMechanism(
      this.scene,
      metalMaps,
      dustTexture,
      this.renderer.getPixelRatio(),
      this.isSoftwareGl
    );

    // 8. OrbitControls & Motorized Camera Rig
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.045;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 22.0;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.35;
    this.cameraRig = new CameraRig(this.camera, this.controls);

    // 9. Post-Processing on GPUs (Skipped on Software WebGL to avoid multi-pass stalls)
    if (!this.isSoftwareGl) {
      const pr = this.renderer.getPixelRatio();
      const rt = new THREE.WebGLRenderTarget(
        Math.floor(width * pr),
        Math.floor(height * pr),
        { type: THREE.HalfFloatType, samples: 4 }
      );
      const composer = new EffectComposer(this.renderer, rt);
      composer.addPass(new RenderPass(this.scene, this.camera));
      composer.addPass(new ShaderPass(HdrLimiterShader));

      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        RESONANCE_PRESETS.harmonic.bloomStrength,
        0.44,
        0.78
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());

      this.composer = composer;
      this.bloomPass = bloomPass;
      this.renderer.compile(this.scene, this.camera);
    } else {
      this.composer = null;
      this.bloomPass = null;
    }

    // 10. Event Listeners (Pointer Raycast, Resize, WebGL Context Loss)
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerleave', this.handlePointerLeave);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Start render loop
    this.tick();
  }

  public setLiquidParams(swellAmp: number, waveFreq: number): void {
    const safe = clampLiquidParams(swellAmp, waveFreq);
    this.liquidCore.uniforms.uSwellAmp.value = safe.swellAmp;
    this.liquidCore.uniforms.uWaveFreq.value = safe.waveFreq;
  }

  public setVelocity(velocity: number): void {
    this.speedScale = Math.max(0.1, Math.min(2.5, velocity));
  }

  public setBloomStrength(strength: number): void {
    if (this.bloomPass) {
      this.bloomPass.strength = Math.max(0.05, Math.min(0.9, strength));
    }
  }

  public setPointerFieldEnabled(enabled: boolean): void {
    this.pointerFieldEnabled = enabled;
  }

  public setAutoOrbit(enabled: boolean): void {
    this.controls.autoRotate = enabled;
  }

  public applyPreset(presetKey: PresetKey): void {
    const preset = RESONANCE_PRESETS[presetKey];
    if (!preset) return;
    this.setLiquidParams(preset.swellAmp, preset.waveFreq);
    this.setVelocity(preset.velocity);
    this.setBloomStrength(preset.bloomStrength);
    this.triggerSurge(0.65);
  }

  public transitionCamera(presetKey: CameraPresetKey): void {
    this.cameraRig.transitionTo(presetKey);
  }

  public triggerSurge(power = 1.0): void {
    this.pulseStrength = Math.max(this.pulseStrength, power);
    this.shockwaveProgress = 0.0;
    this.surgeSpinBoost = Math.max(this.surgeSpinBoost, 2.5 * power);
    this.soundEngine.triggerSurgePulse();
  }

  private handlePointerMove = (e: PointerEvent): void => {
    this.pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;

    this.camera.getWorldDirection(this.planeNormal).negate();
    this.interactionPlane.setFromNormalAndCoplanarPoint(
      this.planeNormal,
      this.liquidCore.coreMesh.position
    );

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    if (this.raycaster.ray.intersectPlane(this.interactionPlane, this.worldHit)) {
      if (this.worldHit.length() < 4.5) {
        this.pointerActive = true;
        this.camOffsetScratch.copy(this.planeNormal).multiplyScalar(1.25);
        this.targetMouseWorld.copy(this.worldHit).add(this.camOffsetScratch);
        const len = this.targetMouseWorld.length();
        if (len > 2.6) this.targetMouseWorld.setLength(2.6);
        else if (len < 1.8) this.targetMouseWorld.setLength(1.8);
      } else {
        this.pointerActive = false;
      }
    }
  };

  private handlePointerLeave = (): void => {
    this.pointerActive = false;
  };

  private handleResize = (): void => {
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
    this.mechanism.dustMat.uniforms.uPixelRatio.value = pr;
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private handleContextRestored = (): void => {
    if (!this.disposed) {
      this.lastFrameMs = performance.now();
      this.tick();
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const dt = Math.min(Math.max(0.001, (nowMs - this.lastFrameMs) / 1000), 0.08);
    this.lastFrameMs = nowMs;

    // 1. Decay Surge Boost & Pulse Energy
    this.surgeSpinBoost *= Math.exp(-dt * 2.1);
    this.pulseStrength = Math.max(0, this.pulseStrength - dt * 0.92);

    const effectiveSpeed = this.speedScale + this.surgeSpinBoost;
    this.shaderTime += dt * (0.65 + this.speedScale * 0.35 + this.surgeSpinBoost * 0.25);
    this.orbitalTime += dt * effectiveSpeed;

    // 2. Expanding Shockwave Torus & Subtle Camera FOV Surge
    if (this.shockwaveProgress < 1.0) {
      this.shockwaveProgress = Math.min(1.0, this.shockwaveProgress + dt * 1.15);
      const scale = 1.45 + this.shockwaveProgress * 4.4;
      this.mechanism.shockwaveMesh.scale.setScalar(scale);
      this.mechanism.shockwaveMesh.lookAt(this.camera.position);
      this.mechanism.shockwaveMat.opacity = Math.pow(1.0 - this.shockwaveProgress, 1.4) * 0.72;

      const fovWave =
        Math.sin(this.shockwaveProgress * Math.PI * 2.0) *
        Math.exp(-this.shockwaveProgress * 3.2) *
        2.6;
      if (Math.abs(this.camera.fov - (BASE_FOV + fovWave)) > 0.01) {
        this.camera.fov = BASE_FOV + fovWave;
        this.camera.updateProjectionMatrix();
      }
    } else {
      this.mechanism.shockwaveMat.opacity = 0;
      if (Math.abs(this.camera.fov - BASE_FOV) > 0.02) {
        this.camera.fov += (BASE_FOV - this.camera.fov) * Math.min(1, dt * 8.0);
        this.camera.updateProjectionMatrix();
      }
    }

    // 3. Magnetic Cursor Pointer Projection into Core Local Space
    const targetStrength = this.pointerFieldEnabled && this.pointerActive ? 1.0 : 0.0;
    this.liquidCore.uniforms.uPointerStrength.value +=
      (targetStrength - this.liquidCore.uniforms.uPointerStrength.value) * Math.min(1, dt * 6.5);

    this.invCoreMatrix.copy(this.liquidCore.coreMesh.matrixWorld).invert();
    this.localMouseVec.copy(this.targetMouseWorld).applyMatrix4(this.invCoreMatrix);
    this.liquidCore.uniforms.uMouse3D.value.lerp(this.localMouseVec, Math.min(1, dt * 8.5));

    // 4. Update Liquid Core, Clockwork Mechanism & Web Audio
    this.liquidCore.updateVisuals(
      this.shaderTime,
      this.orbitalTime,
      this.pulseStrength,
      this.shockwaveProgress
    );

    this.mechanism.update(
      dt,
      this.shaderTime,
      this.orbitalTime,
      effectiveSpeed,
      this.pulseStrength,
      () => this.soundEngine.triggerEscapementTick(1.0 + this.pulseStrength * 0.5)
    );

    this.soundEngine.updateResonance(this.pulseStrength, effectiveSpeed);

    // 5. Update Motorized Camera Rig & OrbitControls
    this.cameraRig.update(dt);
    this.controls.update();

    // 6. Render Frame
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // 7. Throttled Telemetry Dispatch (~3 Hz)
    this.frameCounter++;
    this.fpsAccumulator += dt;
    if (this.fpsAccumulator >= 0.35) {
      const fps = Math.max(1, Math.round(this.frameCounter / this.fpsAccumulator));
      const telemetry = computeTelemetry({
        swellAmp: this.liquidCore.uniforms.uSwellAmp.value,
        waveFreq: this.liquidCore.uniforms.uWaveFreq.value,
        effectiveSpeed,
        surgeEnergy: this.pulseStrength,
        time: this.shaderTime,
      });
      this.onTelemetry({ ...telemetry, fps });
      this.frameCounter = 0;
      this.fpsAccumulator = 0;
    }

    // 8. Schedule Next Frame (afterDraw pacing on software WebGL; rAF on GPU)
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerleave', this.handlePointerLeave);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.liquidCore.dispose();
    this.mechanism.dispose();
    this.disposeMaps();
    this.envTexture.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
