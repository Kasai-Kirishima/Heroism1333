export const TIME_SPEEDS = Object.freeze([0.25, 0.5, 1, 2, 3, 4, 8]);

export function normalizeTimeSpeed(value) {
  const speed = Number(value);
  if (!Number.isFinite(speed)) return 1;
  return TIME_SPEEDS.reduce((best, candidate) =>
    Math.abs(candidate - speed) < Math.abs(best - speed) ? candidate : best, TIME_SPEEDS[0]);
}

export function nextTimeSpeed(current, direction = 1) {
  const speed = normalizeTimeSpeed(current);
  const index = TIME_SPEEDS.indexOf(speed);
  const next = (index + (direction < 0 ? -1 : 1) + TIME_SPEEDS.length) % TIME_SPEEDS.length;
  return TIME_SPEEDS[next];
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
