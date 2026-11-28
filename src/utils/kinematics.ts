export type PresetKey = 'harmonic' | 'surge' | 'stasis' | 'singularity';
export type CameraPresetKey = 'overview' | 'gear-macro' | 'core-closeup' | 'polar-dipole';

export interface ResonancePreset {
  id: PresetKey;
  label: string;
  swellAmp: number;
  waveFreq: number;
  velocity: number;
  bloomStrength: number;
}

export interface CameraPresetConfig {
  id: CameraPresetKey;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface TelemetryInput {
  swellAmp: number;
  waveFreq: number;
  effectiveSpeed: number;
  surgeEnergy: number;
  time: number;
}

export interface TelemetrySnapshot {
  fluxTesla: number;
  torqueNm: number;
  harmonicHz: number;
}

export const LIQUID_LIMITS = {
  minAmp: 0.05,
  maxAmp: 0.22,
  minFreq: 0.45,
  maxFreq: 0.96,
} as const;

export const RESONANCE_PRESETS: Record<PresetKey, ResonancePreset> = {
  harmonic: {
    id: 'harmonic',
    label: 'Harmonic',
    swellAmp: 0.20,
    waveFreq: 0.85,
    velocity: 1.0,
    bloomStrength: 0.44,
  },
  surge: {
    id: 'surge',
    label: 'Magnetic Surge',
    swellAmp: 0.22,
    waveFreq: 0.94,
    velocity: 1.65,
    bloomStrength: 0.56,
  },
  stasis: {
    id: 'stasis',
    label: 'Chronos Stasis',
    swellAmp: 0.12,
    waveFreq: 0.62,
    velocity: 0.30,
    bloomStrength: 0.32,
  },
  singularity: {
    id: 'singularity',
    label: 'Singularity',
    swellAmp: 0.22,
    waveFreq: 0.96,
    velocity: 2.15,
    bloomStrength: 0.66,
  },
};

export const CAMERA_PRESETS: Record<CameraPresetKey, CameraPresetConfig> = {
  overview: {
    id: 'overview',
    label: 'Overview',
    position: [0, 2.2, 12.2],
    target: [0, 0, 0],
  },
  'gear-macro': {
    id: 'gear-macro',
    label: 'Gear Train Macro',
    position: [3.8, 1.4, 5.4],
    target: [1.6, 0.25, 0.1],
  },
  'core-closeup': {
    id: 'core-closeup',
    label: 'Core Close-Up',
    position: [0.3, 0.55, 5.1],
    target: [0, 0, 0],
  },
  'polar-dipole': {
    id: 'polar-dipole',
    label: 'Polar Orbit',
    position: [1.6, 8.6, 6.8],
    target: [0, 0, 0],
  },
};

/**
 * Enforces strict smooth liquid-mercury parameters:
 * - Spatial frequency strictly < 1.0 so the core forms 5-8 wide liquid swells
 * - Displacement amplitude capped at 0.22 max so curves stay round and glossy
 */
export function clampLiquidParams(swellAmp: number, waveFreq: number): {
  swellAmp: number;
  waveFreq: number;
} {
  return {
    swellAmp: Math.min(LIQUID_LIMITS.maxAmp, Math.max(LIQUID_LIMITS.minAmp, swellAmp)),
    waveFreq: Math.min(LIQUID_LIMITS.maxFreq, Math.max(LIQUID_LIMITS.minFreq, waveFreq)),
  };
}

/**
 * Exact coupled gear train angular velocity: omega2 = -omega1 * (N1 / N2).
 */
export function coupledGearVelocity(
  driverOmega: number,
  driverTeeth: number,
  drivenTeeth: number
): number {
  if (drivenTeeth <= 0 || driverTeeth <= 0) {
    throw new Error('Gear tooth counts must be positive integers');
  }
  return -driverOmega * (driverTeeth / drivenTeeth);
}

/**
 * Exact coupled gear train cumulative angle so meshed teeth never clip or drift.
 */
export function coupledGearAngle(
  driverAngle: number,
  driverTeeth: number,
  drivenTeeth: number,
  phaseOffset = 0
): number {
  if (drivenTeeth <= 0 || driverTeeth <= 0) {
    throw new Error('Gear tooth counts must be positive integers');
  }
  return -driverAngle * (driverTeeth / drivenTeeth) + phaseOffset;
}

/**
 * Exact analytical crank-slider displacement centered around nominal rod length:
 * x(theta) = r * cos(theta) + sqrt(L^2 - r^2 * sin^2(theta)) - L
 */
export function crankSliderDisplacement(
  theta: number,
  crankRadius: number,
  rodLength: number
): number {
  if (rodLength <= crankRadius || crankRadius < 0) {
    throw new Error('Crank-slider requires rodLength > crankRadius >= 0');
  }
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const radical = Math.max(0, rodLength * rodLength - crankRadius * crankRadius * sinT * sinT);
  return crankRadius * cosT + Math.sqrt(radical) - rodLength;
}

/**
 * Swiss-watch stepped escapement progression.
 * Returns the smooth visual rotation angle and the discrete integer tick index
 * used to trigger exact 12ms procedural mechanical clicks.
 */
export function escapementStepState(
  tickPhase: number,
  teethCount = 48
): { angle: number; tickIndex: number } {
  const safePhase = Math.max(0, tickPhase);
  const tickIndex = Math.floor(safePhase);
  const frac = safePhase - tickIndex;
  // Crisp dwell for first 55% of beat, then rapid cubic impulse for the remaining 45%
  const impulse = frac < 0.55 ? 0 : Math.pow((frac - 0.55) / 0.45, 2.6);
  const steppedBeats = tickIndex + impulse;
  const angle = (steppedBeats * (Math.PI * 2)) / teethCount;
  return { angle, tickIndex };
}

/**
 * Frame-rate-independent exponential damping.
 */
export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Computes live mechanical & electromagnetic telemetry readouts.
 */
export function computeTelemetry(input: TelemetryInput): TelemetrySnapshot {
  const { swellAmp, waveFreq, effectiveSpeed, surgeEnergy, time } = input;
  const fluxTesla = 2.85 + swellAmp * 4.4 + surgeEnergy * 3.25 + Math.sin(time * 1.4) * 0.08;
  const torqueNm = 4.65 + effectiveSpeed * 1.15 + surgeEnergy * 5.8 + Math.sin(time * 2.1) * 0.28;
  const harmonicHz = 18.0 + waveFreq * 6.5 + effectiveSpeed * 2.4 + surgeEnergy * 16.5;

  return {
    fluxTesla: Number(fluxTesla.toFixed(2)),
    torqueNm: Number(torqueNm.toFixed(2)),
    harmonicHz: Number(harmonicHz.toFixed(1)),
  };
}
