import './styles.css';
import { AstrolabeApp } from './scene/AstrolabeApp';
import { ControlsUI } from './ui/ControlsUI';
import { SoundEngine } from './utils/SoundEngine';

const mountEl = document.getElementById('canvas-mount');
if (!mountEl) {
  throw new Error('Missing #canvas-mount container element');
}

const soundEngine = new SoundEngine();
let controlsUI: ControlsUI | null = null;

const app = new AstrolabeApp(mountEl, soundEngine, (telemetry) => {
  controlsUI?.updateTelemetry(telemetry);
});

controlsUI = new ControlsUI(app, soundEngine);

window.addEventListener('beforeunload', () => {
  controlsUI?.dispose();
  app.dispose();
  soundEngine.dispose();
});
