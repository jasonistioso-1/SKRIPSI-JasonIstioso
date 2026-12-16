/**
 * Modifikasi Frame Counting & Screen Distance Validator
 * - Aturan Temporal Kedipan (3 aturan):
 *   1. Minimum consecutive closed frames (default 2-3 frames, ~66-100ms) -> filter noise sesaat
 *   2. Maximum closed frames (default 15 frames, ~500ms at 30 FPS) -> >15 frame dianggap menunduk/mengetik, bukan kedipan
 *   3. Refractory period (default 180ms) -> mencegah 1 kedipan terhitung ganda
 * - Evaluasi Jarak Layar:
 *   Mengukur rasio lebar Face ROI terhadap lebar frame kamera dengan histeresis anti-flicker.
 */

export const FRAME_COUNTING_DEFAULTS = {
  minClosedFrames: 2,
  maxClosedFrames: 45, // Mendukung webcam 30-60 FPS serta kedipan alami/lambat hingga ~1.2 detik
  maxBlinkDurationMs: 1200, // >1.2 detik dianggap menunduk/mengetik/memejam lama, bukan kedipan
  refractoryPeriodMs: 120, // Responsif untuk kedipan cepat beruntun namun tetap menolak noise pantulan
  fullClosureFactor: 0.80, // EAR must dip <= 80% of threshold (e.g. <= 0.176 for THR 0.220) to filter squints & confirm full closure
};

/**
 * Validasi apakah durasi penutupan mata memenuhi kriteria kedipan normal (Modifikasi Frame Counting)
 * dan benar-benar mencapai penutupan penuh (full eye closure).
 */
export function validateBlinkFrameCounting({
  closedFrames,
  minClosedFrames = FRAME_COUNTING_DEFAULTS.minClosedFrames,
  maxClosedFrames = FRAME_COUNTING_DEFAULTS.maxClosedFrames,
  blinkDurationMs = null,
  maxBlinkDurationMs = FRAME_COUNTING_DEFAULTS.maxBlinkDurationMs,
  now = Date.now(),
  lastBlinkTime = 0,
  refractoryPeriodMs = FRAME_COUNTING_DEFAULTS.refractoryPeriodMs,
  minBlinkEar = null,
  fullClosureThreshold = null,
  bothEyesClosed = true,
}) {
  const reachedFullClosure =
    minBlinkEar === null || fullClosureThreshold === null
      ? true
      : minBlinkEar <= fullClosureThreshold;
  const hasTimedDuration = typeof blinkDurationMs === 'number' && blinkDurationMs > 0;
  const withinMinFrames =
    closedFrames >= minClosedFrames ||
    (closedFrames === 1 && hasTimedDuration && blinkDurationMs >= 55 && reachedFullClosure);
  const withinMaxDuration = hasTimedDuration
    ? blinkDurationMs <= maxBlinkDurationMs
    : closedFrames <= maxClosedFrames;
  const withinDurationWindow = withinMinFrames && withinMaxDuration;
  const cooldownPassed = now - lastBlinkTime > refractoryPeriodMs;

  return {
    isValidBlink: withinDurationWindow && cooldownPassed && reachedFullClosure && bothEyesClosed,
    isProlongedClosure: hasTimedDuration
      ? blinkDurationMs > maxBlinkDurationMs
      : closedFrames > maxClosedFrames,
    reachedFullClosure,
  };
}

/**
 * Stateful Screen Distance Monitor berbasis lebar Face ROI (rasio terhadap lebar frame).
 * Menggunakan durasi tahan (dwell time) dan histeresis agar peringatan tidak berkedip-kedip.
 */
export class ScreenDistanceMonitor {
  constructor(options = {}) {
    this.tooCloseRatio = options.tooCloseRatio ?? 0.42;
    this.releaseRatio = options.releaseRatio ?? 0.39;
    this.minDwellMs = options.minDwellMs ?? 1500;
    this.tooCloseSince = 0;
    this.isTooClose = false;
  }

  evaluate(faceWidthPx, frameWidthPx, now = Date.now()) {
    if (!faceWidthPx || !frameWidthPx) {
      this.tooCloseSince = 0;
      this.isTooClose = false;
      return { status: 'unknown', ratio: 0, isTooClose: false };
    }

    const ratio = faceWidthPx / frameWidthPx;

    if (!this.isTooClose) {
      if (ratio >= this.tooCloseRatio) {
        if (!this.tooCloseSince) {
          this.tooCloseSince = now;
        } else if (now - this.tooCloseSince >= this.minDwellMs) {
          this.isTooClose = true;
        }
      } else {
        this.tooCloseSince = 0;
      }
    } else if (ratio <= this.releaseRatio) {
      this.isTooClose = false;
      this.tooCloseSince = 0;
    }

    return {
      status: this.isTooClose ? 'too-close' : 'optimal',
      ratio: Number(ratio.toFixed(3)),
      isTooClose: this.isTooClose,
    };
  }

  reset() {
    this.tooCloseSince = 0;
    this.isTooClose = false;
  }
}

