// @vitest-environment happy-dom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAudio } from "./useAudio";

class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
  setTargetAtTime = vi.fn();
  cancelScheduledValues = vi.fn();
}

class FakeNode {
  connect = vi.fn((node: FakeNode) => node);
}

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

class FakeOscillator extends FakeNode {
  type: OscillatorType = "sine";
  frequency = new FakeParam();
  start = vi.fn();
  stop = vi.fn();
}

class FakeBufferSource extends FakeNode {
  buffer: unknown = null;
  start = vi.fn();
  stop = vi.fn();
}

class FakeFilter extends FakeNode {
  type: BiquadFilterType = "lowpass";
  frequency = new FakeParam();
  Q = new FakeParam();
}

class FakeCompressor extends FakeNode {
  threshold = new FakeParam();
  knee = new FakeParam();
  ratio = new FakeParam();
  attack = new FakeParam();
  release = new FakeParam();
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: AudioContextState = "running";
  currentTime = 0;
  sampleRate = 44100;
  destination = new FakeNode();
  createGain = vi.fn(() => new FakeGain());
  createOscillator = vi.fn(() => new FakeOscillator());
  createBufferSource = vi.fn(() => new FakeBufferSource());
  createBiquadFilter = vi.fn(() => new FakeFilter());
  createDynamicsCompressor = vi.fn(() => new FakeCompressor());
  createBuffer = vi.fn((_channels: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
  }));
  resume = vi.fn(async () => {});
  suspend = vi.fn(async () => {});
  close = vi.fn(async () => {});

  constructor() {
    FakeAudioContext.instances.push(this);
  }
}

const originalAudioContext = window.AudioContext;

beforeEach(() => {
  FakeAudioContext.instances = [];
  Object.defineProperty(window, "AudioContext", {
    configurable: true,
    writable: true,
    value: FakeAudioContext,
  });
});

afterEach(() => {
  Object.defineProperty(window, "AudioContext", {
    configurable: true,
    writable: true,
    value: originalAudioContext,
  });
});

describe("useAudio", () => {
  it("stays silent and does not create a context while muted", () => {
    const { result } = renderHook(() => useAudio(true));
    act(() => result.current("move"));
    expect(FakeAudioContext.instances).toHaveLength(0);
  });

  it("routes layered move cues through a soft master bus", () => {
    const { result } = renderHook(() => useAudio(false));
    act(() => result.current("move"));

    const ctx = FakeAudioContext.instances[0];
    expect(ctx).toBeTruthy();
    expect(ctx.createDynamicsCompressor).toHaveBeenCalledTimes(1);
    expect(ctx.createOscillator).toHaveBeenCalledTimes(2);
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(1);
    expect(ctx.createBiquadFilter).toHaveBeenCalledTimes(1);

    const master = ctx.createGain.mock.results[0].value as FakeGain;
    const compressor = ctx.createDynamicsCompressor.mock.results[0].value as FakeCompressor;
    expect(master.connect).toHaveBeenCalledWith(compressor);
    expect(compressor.connect).toHaveBeenCalledWith(ctx.destination);
    expect(compressor.ratio.value).toBe(4);
  });

  it("ramps the master down on mute and closes the context on unmount", () => {
    const { result, rerender, unmount } = renderHook(
      ({ muted }) => useAudio(muted),
      { initialProps: { muted: false } },
    );
    act(() => result.current("lend"));
    const ctx = FakeAudioContext.instances[0];
    const master = ctx.createGain.mock.results[0].value as FakeGain;

    rerender({ muted: true });
    expect(master.gain.setTargetAtTime).toHaveBeenCalledWith(0.0001, 0, 0.015);

    unmount();
    expect(ctx.close).toHaveBeenCalledTimes(1);
  });
});
