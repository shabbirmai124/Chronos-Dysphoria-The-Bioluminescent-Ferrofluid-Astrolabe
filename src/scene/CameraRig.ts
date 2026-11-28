import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CAMERA_PRESETS,
  type CameraPresetKey,
  dampValue,
} from '../utils/kinematics';

/**
 * Motorized cinema crane camera rig with frame-rate-independent exponential
 * damping on both camera.position and controls.target. Immediately yields to
 * manual OrbitControls interaction ('start') so it never fights the user.
 */
export class CameraRig {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private transitioning = false;
  private activePreset: CameraPresetKey = 'overview';

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.camera = camera;
    this.controls = controls;

    // Cancel active scripted camera transition as soon as user grabs or zooms
    this.controls.addEventListener('start', () => {
      this.transitioning = false;
    });
  }

  public getActivePreset(): CameraPresetKey {
    return this.activePreset;
  }

  public transitionTo(presetId: CameraPresetKey): void {
    const cfg = CAMERA_PRESETS[presetId];
    if (!cfg) return;
    this.activePreset = presetId;
    this.desiredPos.set(cfg.position[0], cfg.position[1], cfg.position[2]);
    this.desiredTarget.set(cfg.target[0], cfg.target[1], cfg.target[2]);
    this.transitioning = true;
  }

  public update(dt: number): void {
    if (!this.transitioning) return;

    const lambda = 4.6;
    this.camera.position.x = dampValue(this.camera.position.x, this.desiredPos.x, lambda, dt);
    this.camera.position.y = dampValue(this.camera.position.y, this.desiredPos.y, lambda, dt);
    this.camera.position.z = dampValue(this.camera.position.z, this.desiredPos.z, lambda, dt);

    this.controls.target.x = dampValue(this.controls.target.x, this.desiredTarget.x, lambda, dt);
    this.controls.target.y = dampValue(this.controls.target.y, this.desiredTarget.y, lambda, dt);
    this.controls.target.z = dampValue(this.controls.target.z, this.desiredTarget.z, lambda, dt);

    const posDelta = this.camera.position.distanceTo(this.desiredPos);
    const targetDelta = this.controls.target.distanceTo(this.desiredTarget);
    if (posDelta < 0.015 && targetDelta < 0.015) {
      this.camera.position.copy(this.desiredPos);
      this.controls.target.copy(this.desiredTarget);
      this.transitioning = false;
    }
  }
}
