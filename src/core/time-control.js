export const TIME_SPEEDS = Object.freeze([0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 10, 12, 16, 24, 32, 48, 64, 96, 128]);

export function normalizeTimeSpeed(value) {
  const speed = Number(value);
  if (!Number.isFinite(speed)) return 1;
  return TIME_SPEEDS.reduce((best, candidate) =>
    Math.abs(candidate - speed) < Math.abs(best - speed) ? candidate : best, TIME_SPEEDS[0]);
}

export function nextTimeSpeed(current, direction = 1, maxSpeed = 128) {
  const available = TIME_SPEEDS.filter(value => value <= maxSpeed);
  const speed = available.reduce((best, candidate) => Math.abs(candidate - Number(current)) < Math.abs(best - Number(current)) ? candidate : best, available[0] || 1);
  const index = available.indexOf(speed);
  const next = (index + (direction < 0 ? -1 : 1) + available.length) % available.length;
  return available[next] || 1;
}

/**
 * Turns a real frame delta into bounded simulation slices. This does not cap
 * rendering FPS: requestAnimationFrame still draws on every browser frame.
 * The small slices keep unit movement, projectile motion and construction
 * progress stable when the simulation runs at high speed.
 */
export function getSimulationSteps(frameDelta, speed, {
  maxRealDelta = 0.05,
  maxStep = 1 / 30
} = {}) {
  const realDelta = Math.min(Math.max(0, Number(frameDelta) || 0), maxRealDelta);
  let remaining = realDelta * normalizeTimeSpeed(speed);
  const steps = [];
  while (remaining > 1e-8) {
    const step = Math.min(maxStep, remaining);
    steps.push(step);
    remaining -= step;
  }
  return steps;
}
