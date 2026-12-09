export const MELODY_BAR_COUNT = 36;
export const MELODY_WAVE_WIDTH = 360;
export const MELODY_WAVE_HEIGHT = 28;
const MELODY_WAVE_STEPS = 48;

export interface MelodyWaveGeometry {
  primaryD: string;
  echoD: string;
  ribbonD: string;
  headX: number;
  headY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothSpatialBands(bands: readonly number[]): number[] {
  const n = bands.length;
  if (n <= 2) return [...bands];
  const pass = bands.map((value, i) => {
    const prev = bands[Math.max(0, i - 1)];
    const next = bands[Math.min(n - 1, i + 1)];
    return prev * 0.25 + value * 0.5 + next * 0.25;
  });
  return pass.map((value, i) => {
    const prev = pass[Math.max(0, i - 1)];
    const next = pass[Math.min(n - 1, i + 1)];
    return prev * 0.25 + value * 0.5 + next * 0.25;
  });
}

function sampleInterpolated(values: readonly number[], ratio: number): number {
  if (values.length === 0) return 0.4;
  if (values.length === 1) return values[0];
  const scaled = clamp(ratio, 0, 1) * (values.length - 1);
  const low = Math.floor(scaled);
  const high = Math.min(values.length - 1, low + 1);
  const frac = scaled - low;
  return values[low] * (1 - frac) + values[high] * frac;
}

function buildQuadraticSpline(xs: readonly number[], ys: readonly number[]): string {
  const len = xs.length;
  if (len === 0) return '';
  if (len === 1) return `M${xs[0].toFixed(2)},${ys[0].toFixed(2)}`;
  if (len === 2) return `M${xs[0].toFixed(2)},${ys[0].toFixed(2)} L${xs[1].toFixed(2)},${ys[1].toFixed(2)}`;
  let d = `M${xs[0].toFixed(2)},${ys[0].toFixed(2)}`;
  for (let i = 1; i < len - 2; i += 1) {
    const midX = (xs[i] + xs[i + 1]) * 0.5;
    const midY = (ys[i] + ys[i + 1]) * 0.5;
    d += ` Q${xs[i].toFixed(2)},${ys[i].toFixed(2)} ${midX.toFixed(2)},${midY.toFixed(2)}`;
  }
  return `${d} Q${xs[len - 2].toFixed(2)},${ys[len - 2].toFixed(2)} ${xs[len - 1].toFixed(2)},${ys[len - 1].toFixed(2)}`;
}

function buildRibbonPath(xs: readonly number[], topYs: readonly number[], bottomYs: readonly number[]): string {
  const len = xs.length;
  if (len < 2) return '';
  let d = buildQuadraticSpline(xs, topYs);
  const revXs = [...xs].reverse();
  const revYs = [...bottomYs].reverse();
  d += ` L${revXs[0].toFixed(2)},${revYs[0].toFixed(2)}`;
  for (let i = 1; i < len - 2; i += 1) {
    const midX = (revXs[i] + revXs[i + 1]) * 0.5;
    const midY = (revYs[i] + revYs[i + 1]) * 0.5;
    d += ` Q${revXs[i].toFixed(2)},${revYs[i].toFixed(2)} ${midX.toFixed(2)},${midY.toFixed(2)}`;
  }
  return `${d} Q${revXs[len - 2].toFixed(2)},${revYs[len - 2].toFixed(2)} ${revXs[len - 1].toFixed(2)},${revYs[len - 1].toFixed(2)} Z`;
}

/**
 * Convert smoothed melody bands into continuous C1-smooth SVG wave curves and
 * an interactive playhead coordinate anchored directly onto the primary crest.
 */
export function buildMelodyWavePaths(
  bands: readonly number[],
  progressPercent: number,
  clockMs: number,
  timeSec: number,
): MelodyWaveGeometry {
  const cy = MELODY_WAVE_HEIGHT * 0.5;
  const maxSwing = 9.2;
  const headRatio = clamp(progressPercent / 100, 0, 1);
  const smoothed = smoothSpatialBands(bands);
  const phase = clockMs * 0.0042 + timeSec * 1.15;

  const evalPoint = (ratio: number): { y1: number; y2: number } => {
    const energy = clamp(sampleInterpolated(smoothed, ratio), 0.25, 1);
    const edgeTaper = Math.pow(Math.sin(ratio * Math.PI), 0.48);
    const headSwell = 1 + 0.16 * Math.exp(-Math.pow((ratio - headRatio) * 6.0, 2));
    const amp = energy * maxSwing * edgeTaper * headSwell;

    const wave1 = 0.74 * Math.sin(ratio * Math.PI * 7.2 - phase) + 0.26 * Math.sin(ratio * Math.PI * 12.6 + phase * 0.65);
    const wave2 = 0.78 * Math.sin(ratio * Math.PI * 5.0 - phase * 0.72 + 1.35) + 0.22 * Math.cos(ratio * Math.PI * 9.8 + phase * 0.45);
    return {
      y1: cy - amp * wave1,
      y2: cy - amp * 0.66 * wave2,
    };
  };

  const xs = new Array<number>(MELODY_WAVE_STEPS + 1);
  const y1s = new Array<number>(MELODY_WAVE_STEPS + 1);
  const y2s = new Array<number>(MELODY_WAVE_STEPS + 1);
  for (let i = 0; i <= MELODY_WAVE_STEPS; i += 1) {
    const ratio = i / MELODY_WAVE_STEPS;
    const { y1, y2 } = evalPoint(ratio);
    xs[i] = ratio * MELODY_WAVE_WIDTH;
    y1s[i] = y1;
    y2s[i] = y2;
  }

  const head = evalPoint(headRatio);
  return {
    primaryD: buildQuadraticSpline(xs, y1s),
    echoD: buildQuadraticSpline(xs, y2s),
    ribbonD: buildRibbonPath(xs, y1s, y2s),
    headX: Number((headRatio * MELODY_WAVE_WIDTH).toFixed(2)),
    headY: Number(head.y1.toFixed(2)),
  };
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

/**
 * Compute smooth deterministic melody-like bar amplitudes in [0.16, 1] when a
 * track is playing without live Web Audio FFT output (for example before user
 * audio capture is available, under muted output, or in automated tests).
 */
export function synthesizeMelodyBands(
  trackId: string,
  timeSec: number,
  progress: number,
  clockMs: number,
  count = MELODY_BAR_COUNT,
): number[] {
  const seed = hashSeed(trackId);
  const t = clockMs * 0.0024 + timeSec * 0.9 + seed * 12.56;
  const beatPulse = 0.5 + 0.5 * Math.sin(t * 1.85 + Math.cos(t * 0.65) * 1.4);
  const head = clamp(progress <= 1 ? progress : progress / 100, 0, 1);

  return Array.from({ length: count }, (_, index) => {
    const ratio = count > 1 ? index / (count - 1) : 0;
    const waveA = 0.5 + 0.5 * Math.sin(ratio * Math.PI * 5.2 - t * 2.2 + seed * 6.28);
    const waveB = 0.5 + 0.5 * Math.cos(ratio * Math.PI * 9.5 + t * 1.6 + seed * 3.14);
    const bassLift = Math.exp(-Math.pow((ratio - 0.18) * 2.4, 2)) * beatPulse * 0.24;
    const playheadBloom = Math.exp(-Math.pow((ratio - head) * 5.0, 2)) * 0.12;
    const arch = 0.72 + 0.28 * Math.sin(ratio * Math.PI);
    const amp = 0.34 + (waveA * 0.36 + waveB * 0.22) * arch + bassLift + playheadBloom;
    return clamp(amp, 0.34, 1);
  });
}

type CapturableAudioElement = HTMLAudioElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

let sharedAudioContext: AudioContext | null = null;
let sharedAnalyser: AnalyserNode | null = null;
const attachedNodes = new WeakMap<HTMLAudioElement, MediaStreamAudioSourceNode>();

function getAnalyser(): AnalyserNode | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioContext) {
    try {
      sharedAudioContext = new Ctor();
      sharedAnalyser = sharedAudioContext.createAnalyser();
      sharedAnalyser.fftSize = 512;
      sharedAnalyser.smoothingTimeConstant = 0.72;
    } catch {
      sharedAudioContext = null;
      sharedAnalyser = null;
      return null;
    }
  }
  if (sharedAudioContext.state === 'suspended') {
    void sharedAudioContext.resume().catch(() => undefined);
  }
  return sharedAnalyser;
}

/**
 * Non-destructively taps the active HTML5 audio element via captureStream so
 * speaker output never passes through Web Audio routing and never risks muting.
 */
export class MelodyAnalyser {
  private bins: Uint8Array<ArrayBuffer> | null = null;
  private readonly smoothed: number[];
  private activeSource: MediaStreamAudioSourceNode | null = null;
  private activeElement: HTMLAudioElement | null = null;

  constructor(private readonly count = MELODY_BAR_COUNT) {
    this.smoothed = new Array<number>(count).fill(0.36);
  }

  private ensureAttached(element: HTMLAudioElement | null): AnalyserNode | null {
    if (!element) {
      this.detach();
      return null;
    }
    const analyser = getAnalyser();
    if (!analyser || !sharedAudioContext) return null;

    if (this.activeElement !== element) {
      this.detach();
      this.activeElement = element;
      let source = attachedNodes.get(element) ?? null;
      if (!source) {
        try {
          const media = element as CapturableAudioElement;
          const stream = media.captureStream?.() ?? media.mozCaptureStream?.();
          if (stream) {
            source = sharedAudioContext.createMediaStreamSource(stream);
            attachedNodes.set(element, source);
          }
        } catch {
          source = null;
        }
      }
      if (source) {
        try {
          source.connect(analyser);
          this.activeSource = source;
        } catch {
          this.activeSource = null;
        }
      }
    }

    if (!this.bins || this.bins.length !== analyser.frequencyBinCount) {
      this.bins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }
    return this.activeSource ? analyser : null;
  }

  sample(
    audioElement: HTMLAudioElement | null,
    trackId: string,
    timeSec: number,
    progress: number,
    clockMs: number,
  ): number[] {
    const analyser = this.ensureAttached(audioElement);
    let hasLiveSignal = false;
    const raw = new Array<number>(this.count);

    if (analyser && this.bins) {
      analyser.getByteFrequencyData(this.bins);
      let energy = 0;
      const usableBins = Math.min(28, Math.max(8, Math.floor(this.bins.length * 0.3)));
      for (let i = 0; i < usableBins; i += 1) energy += this.bins[i];
      if (energy > usableBins * 1.5) {
        hasLiveSignal = true;
        let bassSum = 0;
        const bassSpan = Math.max(4, Math.floor(usableBins * 0.35));
        for (let i = 0; i < bassSpan; i += 1) bassSum += this.bins[i];
        const bassLevel = bassSum / (bassSpan * 255);
        const overallLevel = energy / (usableBins * 255);
        const head = clamp(progress <= 1 ? progress : progress / 100, 0, 1);
        const t = clockMs * 0.0028 + timeSec * 0.9;

        for (let i = 0; i < this.count; i += 1) {
          const ratio = this.count > 1 ? i / (this.count - 1) : 0;
          const folded = 0.5 - 0.5 * Math.cos(ratio * Math.PI * 3 + t * 0.35);
          const binIndex = Math.min(usableBins - 1, Math.floor(Math.pow(folded, 1.45) * (usableBins - 1)));
          const neighbor = Math.min(usableBins - 1, binIndex + 1);
          const bandLevel = (this.bins[binIndex] * 0.65 + this.bins[neighbor] * 0.35) / 255;
          const liveRipple = (0.5 + 0.5 * Math.sin(ratio * Math.PI * 6.5 - t * 2.1)) * (0.28 + bassLevel * 0.45 + overallLevel * 0.35);
          const headBoost = Math.exp(-Math.pow((ratio - head) * 5.0, 2)) * 0.12;
          raw[i] = clamp(0.34 + Math.pow(bandLevel, 0.78) * 0.48 + liveRipple * 0.36 + headBoost, 0.34, 1);
        }
      }
    }

    const target = hasLiveSignal
      ? raw
      : synthesizeMelodyBands(trackId, timeSec, progress, clockMs, this.count);

    for (let i = 0; i < this.count; i += 1) {
      this.smoothed[i] = this.smoothed[i] * 0.62 + target[i] * 0.38;
    }
    return [...this.smoothed];
  }

  detach(): void {
    if (this.activeSource) {
      try {
        this.activeSource.disconnect();
      } catch {
        // Ignore already-disconnected audio graph nodes.
      }
      this.activeSource = null;
    }
    this.activeElement = null;
  }
}
