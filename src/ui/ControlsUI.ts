import {
  RESONANCE_PRESETS,
  type CameraPresetKey,
  type PresetKey,
} from '../utils/kinematics';
import type { AstrolabeApp, TelemetryCallbackPayload } from '../scene/AstrolabeApp';
import type { SoundEngine } from '../utils/SoundEngine';

export class ControlsUI {
  private readonly app: AstrolabeApp;
  private readonly soundEngine: SoundEngine;

  private readonly fluxEl: HTMLElement;
  private readonly torqueEl: HTMLElement;
  private readonly harmonicEl: HTMLElement;
  private readonly fpsEl: HTMLElement;

  private readonly btnHud: HTMLButtonElement;
  private readonly btnSurge: HTMLButtonElement;
  private readonly btnAudio: HTMLButtonElement;
  private readonly btnDockToggle: HTMLButtonElement;
  private readonly dockPanel: HTMLElement;

  private readonly ctrlSwell: HTMLInputElement;
  private readonly ctrlFreq: HTMLInputElement;
  private readonly ctrlSpeed: HTMLInputElement;
  private readonly ctrlBloom: HTMLInputElement;

  private readonly valSwell: HTMLElement;
  private readonly valFreq: HTMLElement;
  private readonly valSpeed: HTMLElement;
  private readonly valBloom: HTMLElement;

  private readonly btnMagCursor: HTMLButtonElement;
  private readonly btnAutoOrbit: HTMLButtonElement;
  private readonly presetButtons: NodeListOf<HTMLButtonElement>;
  private readonly cameraButtons: NodeListOf<HTMLButtonElement>;

  private hudVisible = true;
  private dockExpanded = false;
  private magCursorOn = true;
  private autoOrbitOn = true;

  constructor(app: AstrolabeApp, soundEngine: SoundEngine) {
    this.app = app;
    this.soundEngine = soundEngine;

    this.fluxEl = document.getElementById('flux-readout')!;
    this.torqueEl = document.getElementById('torque-readout')!;
    this.harmonicEl = document.getElementById('harmonic-readout')!;
    this.fpsEl = document.getElementById('fps-readout')!;

    this.btnHud = document.getElementById('btn-hud') as HTMLButtonElement;
    this.btnSurge = document.getElementById('btn-surge') as HTMLButtonElement;
    this.btnAudio = document.getElementById('btn-audio') as HTMLButtonElement;
    this.btnDockToggle = document.getElementById('btn-dock-toggle') as HTMLButtonElement;
    this.dockPanel = document.getElementById('control-dock-panel')!;

    this.ctrlSwell = document.getElementById('ctrl-swell') as HTMLInputElement;
    this.ctrlFreq = document.getElementById('ctrl-freq') as HTMLInputElement;
    this.ctrlSpeed = document.getElementById('ctrl-speed') as HTMLInputElement;
    this.ctrlBloom = document.getElementById('ctrl-bloom') as HTMLInputElement;

    this.valSwell = document.getElementById('val-swell')!;
    this.valFreq = document.getElementById('val-freq')!;
    this.valSpeed = document.getElementById('val-speed')!;
    this.valBloom = document.getElementById('val-bloom')!;

    this.btnMagCursor = document.getElementById('btn-mag-cursor') as HTMLButtonElement;
    this.btnAutoOrbit = document.getElementById('btn-auto-orbit') as HTMLButtonElement;
    this.presetButtons = document.querySelectorAll<HTMLButtonElement>('[data-preset]');
    this.cameraButtons = document.querySelectorAll<HTMLButtonElement>('[data-camera]');

    // Guarantee top-left telemetry & bottom-left title card are explicitly visible on startup
    this.forceStartupHudVisibility();
    this.bindEvents();
    this.syncSlidersToScene();
  }

  private forceStartupHudVisibility(): void {
    document.body.dataset.hud = 'visible';
    const telemetryBar = document.getElementById('telemetry-bar');
    const titleCard = document.getElementById('title-card');
    if (telemetryBar) {
      telemetryBar.style.display = 'flex';
      telemetryBar.style.opacity = '1';
      telemetryBar.style.visibility = 'visible';
    }
    if (titleCard) {
      titleCard.style.display = 'block';
      titleCard.style.opacity = '1';
      titleCard.style.visibility = 'visible';
    }
  }

  public updateTelemetry(data: TelemetryCallbackPayload): void {
    this.fluxEl.textContent = `${data.fluxTesla.toFixed(2)} T`;
    this.torqueEl.textContent = `${data.torqueNm.toFixed(2)} N·m`;
    this.harmonicEl.textContent = `${data.harmonicHz.toFixed(1)} Hz`;
    this.fpsEl.textContent = String(data.fps);
  }

  private syncSlidersToScene(): void {
    const swell = parseFloat(this.ctrlSwell.value);
    const freq = parseFloat(this.ctrlFreq.value);
    const speed = parseFloat(this.ctrlSpeed.value);
    const bloom = parseFloat(this.ctrlBloom.value);

    this.app.setLiquidParams(swell, freq);
    this.app.setVelocity(speed);
    this.app.setBloomStrength(bloom);

    this.valSwell.textContent = swell.toFixed(2);
    this.valFreq.textContent = freq.toFixed(2);
    this.valSpeed.textContent = `${speed.toFixed(2)}x`;
    this.valBloom.textContent = bloom.toFixed(2);
  }

  private toggleHud(): void {
    this.hudVisible = !this.hudVisible;
    document.body.dataset.hud = this.hudVisible ? 'visible' : 'hidden';
    this.btnHud.setAttribute('aria-pressed', String(this.hudVisible));
    this.btnHud.textContent = this.hudVisible ? 'HUD [H]' : 'Show HUD [H]';

    const telemetryBar = document.getElementById('telemetry-bar');
    const titleCard = document.getElementById('title-card');
    if (telemetryBar) {
      telemetryBar.style.opacity = this.hudVisible ? '1' : '0';
      telemetryBar.style.visibility = this.hudVisible ? 'visible' : 'hidden';
    }
    if (titleCard) {
      titleCard.style.opacity = this.hudVisible ? '1' : '0';
      titleCard.style.visibility = this.hudVisible ? 'visible' : 'hidden';
    }
  }

  private toggleDock(): void {
    this.dockExpanded = !this.dockExpanded;
    this.dockPanel.classList.toggle('dock-collapsed', !this.dockExpanded);
    this.btnDockToggle.setAttribute('aria-expanded', String(this.dockExpanded));
    this.btnDockToggle.textContent = this.dockExpanded ? 'Hide Controls' : 'Show Controls';
  }

  private toggleAudio(): void {
    const active = this.soundEngine.toggle();
    this.btnAudio.setAttribute('aria-pressed', String(active));
    this.btnAudio.classList.toggle('is-active', active);
    this.btnAudio.textContent = active ? 'Audio: On' : 'Audio: Off';
  }

  private selectPreset(key: PresetKey): void {
    const preset = RESONANCE_PRESETS[key];
    if (!preset) return;
    document.body.dataset.preset = key;

    this.presetButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.preset === key);
    });

    this.ctrlSwell.value = String(preset.swellAmp);
    this.ctrlFreq.value = String(preset.waveFreq);
    this.ctrlSpeed.value = String(preset.velocity);
    this.ctrlBloom.value = String(preset.bloomStrength);
    this.syncSlidersToScene();
    this.app.applyPreset(key);
  }

  private selectCamera(key: CameraPresetKey): void {
    document.body.dataset.camera = key;
    this.cameraButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.camera === key);
    });
    this.app.transitionCamera(key);
  }

  private bindEvents(): void {
    this.btnHud.addEventListener('click', () => this.toggleHud());
    this.btnSurge.addEventListener('click', () => this.app.triggerSurge(1.0));
    this.btnAudio.addEventListener('click', () => this.toggleAudio());
    this.btnDockToggle.addEventListener('click', () => this.toggleDock());

    this.btnMagCursor.addEventListener('click', () => {
      this.magCursorOn = !this.magCursorOn;
      this.btnMagCursor.classList.toggle('is-active', this.magCursorOn);
      this.btnMagCursor.setAttribute('aria-pressed', String(this.magCursorOn));
      this.app.setPointerFieldEnabled(this.magCursorOn);
    });

    this.btnAutoOrbit.addEventListener('click', () => {
      this.autoOrbitOn = !this.autoOrbitOn;
      this.btnAutoOrbit.classList.toggle('is-active', this.autoOrbitOn);
      this.btnAutoOrbit.setAttribute('aria-pressed', String(this.autoOrbitOn));
      this.app.setAutoOrbit(this.autoOrbitOn);
    });

    const onSliderInput = () => {
      this.presetButtons.forEach((btn) => btn.classList.remove('is-active'));
      document.body.dataset.preset = 'custom';
      this.syncSlidersToScene();
    };
    this.ctrlSwell.addEventListener('input', onSliderInput);
    this.ctrlFreq.addEventListener('input', onSliderInput);
    this.ctrlSpeed.addEventListener('input', onSliderInput);
    this.ctrlBloom.addEventListener('input', onSliderInput);

    this.presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.preset as PresetKey | undefined;
        if (key) this.selectPreset(key);
      });
    });

    this.cameraButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.camera as CameraPresetKey | undefined;
        if (key) this.selectCamera(key);
      });
    });

    window.addEventListener('keydown', this.handleKeyDown);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.code === 'Space') {
      e.preventDefault();
      this.app.triggerSurge(1.0);
    } else if (e.key === 'h' || e.key === 'H') {
      this.toggleHud();
    } else if (e.key === 'm' || e.key === 'M') {
      this.toggleAudio();
    } else if (e.key === '1') {
      this.selectCamera('overview');
    } else if (e.key === '2') {
      this.selectCamera('gear-macro');
    } else if (e.key === '3') {
      this.selectCamera('core-closeup');
    } else if (e.key === '4') {
      this.selectCamera('polar-dipole');
    }
  };

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
  }
}
