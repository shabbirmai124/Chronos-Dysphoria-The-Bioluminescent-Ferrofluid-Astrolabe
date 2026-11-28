import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampLiquidParams,
  computeTelemetry,
  coupledGearAngle,
  coupledGearVelocity,
  crankSliderDisplacement,
  dampValue,
  escapementStepState,
  LIQUID_LIMITS,
  RESONANCE_PRESETS,
} from './kinematics';

test('clampLiquidParams enforces smooth low-frequency liquid chrome bounds', () => {
  const clampedHigh = clampLiquidParams(0.85, 2.4);
  assert.equal(clampedHigh.swellAmp, LIQUID_LIMITS.maxAmp);
  assert.ok(clampedHigh.waveFreq < 1.0, 'waveFreq must stay strictly < 1.0');

  const clampedLow = clampLiquidParams(-0.5, 0.1);
  assert.equal(clampedLow.swellAmp, LIQUID_LIMITS.minAmp);
  assert.equal(clampedLow.waveFreq, LIQUID_LIMITS.minFreq);

  // Every preset must stay within smooth liquid chrome limits
  for (const preset of Object.values(RESONANCE_PRESETS)) {
    assert.ok(preset.swellAmp <= 0.22, `${preset.id} swellAmp exceeds 0.22`);
    assert.ok(preset.waveFreq < 1.0, `${preset.id} waveFreq must be < 1.0`);
  }
});

test('coupledGearVelocity and coupledGearAngle obey exact 18:10 meshed tooth ratio', () => {
  const omegaDriver = 1.5;
  const omegaPinion = coupledGearVelocity(omegaDriver, 18, 10);
  assert.equal(omegaPinion, -2.7);

  const angleDriver = Math.PI / 2;
  const anglePinion = coupledGearAngle(angleDriver, 18, 10, 0.25);
  assert.ok(Math.abs(anglePinion - (-angleDriver * 1.8 + 0.25)) < 1e-12);
});

test('crankSliderDisplacement computes exact bounded periodic piston stroke', () => {
  const r = 0.11;
  const L = 0.44;
  // At theta = 0, piston is at max top dead center: +r
  assert.ok(Math.abs(crankSliderDisplacement(0, r, L) - r) < 1e-12);
  // At theta = PI, piston is at bottom dead center: -r
  assert.ok(Math.abs(crankSliderDisplacement(Math.PI, r, L) - -r) < 1e-12);
  // Periodicity over 2*PI
  const dA = crankSliderDisplacement(0.73, r, L);
  const dB = crankSliderDisplacement(0.73 + Math.PI * 2, r, L);
  assert.ok(Math.abs(dA - dB) < 1e-12);
});

test('escapementStepState advances monotonically and increments discrete ticks', () => {
  const s0 = escapementStepState(0.2, 48);
  const s1 = escapementStepState(0.5, 48);
  const s2 = escapementStepState(0.9, 48);
  const s3 = escapementStepState(1.1, 48);

  assert.equal(s0.tickIndex, 0);
  assert.equal(s1.tickIndex, 0);
  assert.equal(s0.angle, s1.angle, 'dwell portion holds tooth stationary before impulse');
  assert.ok(s2.angle > s1.angle, 'impulse portion advances toward next tooth');
  assert.equal(s3.tickIndex, 1);
  assert.ok(s3.angle > s2.angle);
});

test('dampValue converges smoothly without overshoot', () => {
  let val = 0;
  for (let i = 0; i < 60; i++) {
    val = dampValue(val, 10, 6, 1 / 60);
    assert.ok(val >= 0 && val <= 10);
  }
  assert.ok(val > 9.9, `expected convergence near 10, got ${val}`);
});

test('computeTelemetry reflects surge energy spikes accurately', () => {
  const calm = computeTelemetry({
    swellAmp: 0.2,
    waveFreq: 0.85,
    effectiveSpeed: 1.0,
    surgeEnergy: 0,
    time: 0,
  });
  const surged = computeTelemetry({
    swellAmp: 0.2,
    waveFreq: 0.85,
    effectiveSpeed: 3.5,
    surgeEnergy: 1.0,
    time: 0,
  });

  assert.ok(surged.fluxTesla > calm.fluxTesla + 2.5);
  assert.ok(surged.torqueNm > calm.torqueNm + 7.0);
  assert.ok(surged.harmonicHz > calm.harmonicHz + 15.0);
});
