/** Tactile Web Audio cues. No assets, no autoplay music.
 *  A soft master bus keeps overlapping turn sounds from becoming harsh. */
import { useCallback, useEffect, useRef } from "react";

export type SoundName =
  | "ride"
  | "gate"
  | "move"
  | "wait"
  | "lend"
  | "recover"
  | "blocked"
  | "invalid"
  | "undo"
  | "link"
  | "chapter"
  | "win"
  | "lose";

interface Tone {
  freq: number;
  end?: number;
  dur: number;
  type: OscillatorType;
  gain: number;
  delay?: number;
  attack?: number;
}

interface Noise {
  dur: number;
  gain: number;
  freq: number;
  type: BiquadFilterType;
  q?: number;
  delay?: number;
}

interface Recipe {
  tones: Tone[];
  noise?: Noise;
}

const MASTER_GAIN = 0.72;

const RECIPES: Record<SoundName, Recipe> = {
  ride: {
    tones: [
      { freq: 246, end: 330, dur: 0.17, type: "sine", gain: 0.065 },
      { freq: 370, end: 494, dur: 0.16, type: "triangle", gain: 0.025, delay: 0.025 },
    ],
  },
  gate: {
    tones: [
      { freq: 440, end: 554, dur: 0.12, type: "sine", gain: 0.085 },
      { freq: 659, dur: 0.18, type: "triangle", gain: 0.055, delay: 0.06 },
      { freq: 880, dur: 0.24, type: "sine", gain: 0.05, delay: 0.095 },
    ],
  },
  move: {
    tones: [
      { freq: 360, end: 270, dur: 0.075, type: "sine", gain: 0.1, attack: 0.004 },
      { freq: 720, end: 540, dur: 0.045, type: "triangle", gain: 0.018, attack: 0.003 },
    ],
    noise: { dur: 0.035, gain: 0.022, freq: 1500, type: "highpass", q: 0.6 },
  },
  wait: {
    tones: [{ freq: 240, end: 215, dur: 0.065, type: "sine", gain: 0.065, attack: 0.006 }],
    noise: { dur: 0.03, gain: 0.012, freq: 900, type: "lowpass", q: 0.5 },
  },
  lend: {
    tones: [
      { freq: 330, end: 440, dur: 0.1, type: "triangle", gain: 0.085, attack: 0.006 },
      { freq: 660, dur: 0.13, type: "sine", gain: 0.055, delay: 0.07, attack: 0.008 },
    ],
    noise: { dur: 0.025, gain: 0.01, freq: 1900, type: "highpass", q: 0.7 },
  },
  recover: {
    tones: [
      { freq: 520, end: 390, dur: 0.1, type: "triangle", gain: 0.085, attack: 0.006 },
      { freq: 390, end: 260, dur: 0.12, type: "sine", gain: 0.05, delay: 0.07, attack: 0.008 },
    ],
  },
  blocked: {
    tones: [
      { freq: 120, end: 72, dur: 0.15, type: "sine", gain: 0.13, attack: 0.004 },
      { freq: 180, end: 120, dur: 0.08, type: "triangle", gain: 0.03, attack: 0.003 },
    ],
    noise: { dur: 0.09, gain: 0.035, freq: 420, type: "lowpass", q: 0.8 },
  },
  invalid: {
    tones: [
      { freq: 185, end: 165, dur: 0.055, type: "triangle", gain: 0.07, attack: 0.003 },
      { freq: 155, end: 135, dur: 0.07, type: "triangle", gain: 0.06, delay: 0.075, attack: 0.003 },
    ],
  },
  undo: {
    tones: [
      { freq: 480, end: 300, dur: 0.09, type: "sine", gain: 0.075, attack: 0.004 },
      { freq: 240, end: 180, dur: 0.08, type: "triangle", gain: 0.025, delay: 0.025, attack: 0.004 },
    ],
  },
  link: {
    tones: [
      { freq: 392, dur: 0.14, type: "triangle", gain: 0.085 },
      { freq: 587, dur: 0.17, type: "sine", gain: 0.075, delay: 0.055 },
    ],
  },
  chapter: {
    tones: [392, 494, 587, 784, 988].map((freq, i) => ({
      freq, dur: 0.38, type: "sine", gain: 0.085, delay: i * 0.09, attack: 0.012,
    })),
  },
  win: {
    tones: [
      { freq: 392, dur: 0.16, type: "sine", gain: 0.085, attack: 0.008 },
      { freq: 494, dur: 0.16, type: "sine", gain: 0.08, delay: 0.1, attack: 0.008 },
      { freq: 587, dur: 0.2, type: "sine", gain: 0.08, delay: 0.2, attack: 0.008 },
      { freq: 784, dur: 0.34, type: "sine", gain: 0.075, delay: 0.3, attack: 0.01 },
      { freq: 392, dur: 0.42, type: "triangle", gain: 0.025, delay: 0.3, attack: 0.015 },
      { freq: 494, dur: 0.42, type: "triangle", gain: 0.022, delay: 0.3, attack: 0.015 },
      { freq: 587, dur: 0.42, type: "triangle", gain: 0.02, delay: 0.3, attack: 0.015 },
    ],
  },
  lose: {
    tones: [
      { freq: 294, end: 220, dur: 0.18, type: "triangle", gain: 0.085, attack: 0.008 },
      { freq: 220, end: 147, dur: 0.3, type: "sine", gain: 0.075, delay: 0.14, attack: 0.01 },
      { freq: 110, dur: 0.38, type: "sine", gain: 0.045, delay: 0.3, attack: 0.015 },
    ],
  },
};

function noiseBuffer(ctx: AudioContext, dur: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const fade = 1 - i / length;
    data[i] = (Math.random() * 2 - 1) * fade;
  }
  return buffer;
}

export function useAudio(muted: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);

  const ensureContext = useCallback((): AudioContext | null => {
    try {
      const Ctx = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!ctxRef.current) {
        const ctx = new Ctx();
        const master = ctx.createGain();
        const compressor = ctx.createDynamicsCompressor();
        master.gain.value = muted ? 0.0001 : MASTER_GAIN;
        compressor.threshold.value = -18;
        compressor.knee.value = 12;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.18;
        master.connect(compressor).connect(ctx.destination);
        ctxRef.current = ctx;
        masterRef.current = master;
      }
      const ctx = ctxRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }, [muted]);

  useEffect(() => {
    const ctx = ctxRef.current;
    const master = masterRef.current;
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(muted ? 0.0001 : MASTER_GAIN, now, 0.015);
  }, [muted]);

  useEffect(() => {
    const onVisibility = () => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      if (document.hidden) void ctx.suspend();
      else if (!muted) void ctx.resume();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [muted]);

  useEffect(() => () => {
    const ctx = ctxRef.current;
    ctxRef.current = null;
    masterRef.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close();
  }, []);

  return useCallback(
    (name: SoundName) => {
      if (muted) return;
      const ctx = ensureContext();
      const master = masterRef.current;
      if (!ctx || !master) return;
      const recipe = RECIPES[name];
      const now = ctx.currentTime;

      for (const tone of recipe.tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = now + (tone.delay ?? 0);
        const attack = Math.min(tone.attack ?? 0.008, tone.dur * 0.25);
        osc.type = tone.type;
        osc.frequency.setValueAtTime(tone.freq, t0);
        if (tone.end) osc.frequency.exponentialRampToValueAtTime(tone.end, t0 + tone.dur);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(tone.gain, t0 + attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + tone.dur);
        osc.connect(gain).connect(master);
        osc.start(t0);
        osc.stop(t0 + tone.dur + 0.03);
      }

      if (recipe.noise) {
        const noise = recipe.noise;
        const source = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        const t0 = now + (noise.delay ?? 0);
        const attack = Math.min(0.004, noise.dur * 0.25);
        source.buffer = noiseBuffer(ctx, noise.dur);
        filter.type = noise.type;
        filter.frequency.value = noise.freq;
        filter.Q.value = noise.q ?? 0.7;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(noise.gain, t0 + attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + noise.dur);
        source.connect(filter).connect(gain).connect(master);
        source.start(t0);
        source.stop(t0 + noise.dur + 0.02);
      }
    },
    [ensureContext, muted],
  );
}
