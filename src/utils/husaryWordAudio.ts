import { LATHAWIYA_HUSARY_AUDIO_MAP, type HusaryWordSegmentRef } from '../data/lathawiyaHusaryAudioMap';
import {
  NOON_MEEM_HUSARY_AUDIO_MAP,
  GHUNNAH_CONNECTED_AYAH_SEGMENTS,
  type HusaryConnectedAyahSegmentRef,
} from '../data/noonMeemHusaryAudioMap';
import { QALQALAH_HUSARY_AUDIO_MAP } from '../data/qalqalahHusaryAudioMap';
import { getSharedTajweedAudioContext } from './tajweedAudio';

export interface HusaryAudioPlaybackState {
  activeKey: string | null;
  status: 'idle' | 'loading' | 'playing';
}

type StateListener = (state: HusaryAudioPlaybackState) => void;

const listeners = new Set<StateListener>();
let currentState: HusaryAudioPlaybackState = { activeKey: null, status: 'idle' };

let playSessionGen = 0;
let activeSourceNode: AudioBufferSourceNode | null = null;
let activeBusGain: GainNode | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeEndTimer: number | null = null;
let activeLoadToken: { cancelled: boolean } | null = null;
let activeCleanupListeners: (() => void) | null = null;
let activeOnNaturalEnd: (() => void) | null = null;
let activeOnPlaybackError: (() => void) | null = null;

export interface PlayHusaryWordOptions {
  onNaturalEnd?: () => void;
  onError?: () => void;
}

// Cache decoded standalone word AudioBuffers so repeat taps play with zero latency
const wordBufferCache = new Map<string, AudioBuffer>();
const inflightWordLoads = new Map<string, Promise<AudioBuffer>>();
const MAX_CACHED_WORDS = 66;

function pad3(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(3, '0');
}

function getStandaloneWordUrl(seg: HusaryWordSegmentRef): string {
  return `https://audio.qurancdn.com/wbw/${pad3(seg.s)}_${pad3(seg.a)}_${pad3(seg.p)}.mp3`;
}

function getConnectedAyahUrl(seg: HusaryConnectedAyahSegmentRef): string {
  return `https://mirrors.quranicaudio.com/everyayah/Husary_Muallim_128kbps/${pad3(seg.s)}${pad3(seg.a)}.mp3`;
}

function emitState(next: HusaryAudioPlaybackState): void {
  currentState = next;
  listeners.forEach((cb) => cb(currentState));
}

export function getHusaryAudioState(): HusaryAudioPlaybackState {
  return currentState;
}

export function subscribeHusaryAudioState(listener: StateListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

function clearTimers(): void {
  if (activeEndTimer !== null) {
    window.clearTimeout(activeEndTimer);
    activeEndTimer = null;
  }
}

async function loadDecodedWordBuffer(
  url: string,
  ctx: AudioContext
): Promise<AudioBuffer> {
  const cached = wordBufferCache.get(url);
  if (cached) {
    wordBufferCache.delete(url);
    wordBufferCache.set(url, cached);
    return cached;
  }

  let promise = inflightWordLoads.get(url);
  if (!promise) {
    let loadPromise: Promise<AudioBuffer> | null = null;
    loadPromise = (async () => {
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const arrayBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));

        if (wordBufferCache.size >= MAX_CACHED_WORDS) {
          const oldestKey = wordBufferCache.keys().next().value;
          if (oldestKey !== undefined) {
            wordBufferCache.delete(oldestKey);
          }
        }
        wordBufferCache.set(url, decoded);
        return decoded;
      } finally {
        if (loadPromise && inflightWordLoads.get(url) === loadPromise) {
          inflightWordLoads.delete(url);
        }
      }
    })();

    promise = loadPromise;
    inflightWordLoads.set(url, promise);
  }

  return promise;
}

export function stopHusaryWordAudio(): void {
  playSessionGen += 1;
  activeOnNaturalEnd = null;
  activeOnPlaybackError = null;
  clearTimers();

  if (activeLoadToken) {
    activeLoadToken.cancelled = true;
    activeLoadToken = null;
  }

  if (activeCleanupListeners) {
    activeCleanupListeners();
    activeCleanupListeners = null;
  }

  const ctx = getSharedTajweedAudioContext();
  if (activeBusGain && ctx) {
    try {
      const now = ctx.currentTime;
      activeBusGain.gain.cancelScheduledValues(0);
      activeBusGain.gain.setValueAtTime(0, now);
      activeBusGain.disconnect();
    } catch {
      // Ignore gain cleanup errors
    }
    activeBusGain = null;
  }

  if (activeSourceNode) {
    try {
      activeSourceNode.onended = null;
      activeSourceNode.stop();
      activeSourceNode.disconnect();
    } catch {
      // Ignore already stopped source node
    }
    activeSourceNode = null;
  }

  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.removeAttribute('src');
      activeAudioEl.load();
    } catch {
      // Ignore HTMLAudio cleanup errors
    }
    activeAudioEl = null;
  }

  if (currentState.status !== 'idle' || currentState.activeKey !== null) {
    emitState({ activeKey: null, status: 'idle' });
  }
}

function completeNaturalPlayback(gen: number): void {
  if (gen !== playSessionGen) return;
  const onEndCb = activeOnNaturalEnd;
  stopHusaryWordAudio();
  onEndCb?.();
}

function failPlayback(gen: number): void {
  if (gen !== playSessionGen) return;
  const onErrCb = activeOnPlaybackError;
  stopHusaryWordAudio();
  onErrCb?.();
}

function playHtmlAudioFallback(
  url: string,
  gen: number,
  slice?: { offsetSec: number; durationSec: number }
): void {
  if (gen !== playSessionGen || typeof Audio === 'undefined') {
    failPlayback(gen);
    return;
  }

  const audio = new Audio(url);
  activeAudioEl = audio;

  const finishNatural = () => {
    completeNaturalPlayback(gen);
  };

  const finishError = () => {
    failPlayback(gen);
  };

  const onPlaying = () => {
    if (gen !== playSessionGen) return;
    emitState({ activeKey: currentState.activeKey, status: 'playing' });
    if (slice) {
      clearTimers();
      activeEndTimer = window.setTimeout(finishNatural, Math.ceil((slice.durationSec + 0.08) * 1000));
    }
  };

  const onLoadedMetadata = () => {
    if (gen !== playSessionGen || !slice) return;
    try {
      audio.currentTime = Math.max(0, slice.offsetSec);
    } catch {
      // Ignore seek error if metadata not ready
    }
  };

  audio.addEventListener('loadedmetadata', onLoadedMetadata, { once: true });
  audio.addEventListener('playing', onPlaying, { once: true });
  audio.addEventListener('ended', finishNatural, { once: true });
  audio.addEventListener('error', finishError, { once: true });

  activeCleanupListeners = () => {
    audio.removeEventListener('loadedmetadata', onLoadedMetadata);
    audio.removeEventListener('playing', onPlaying);
    audio.removeEventListener('ended', finishNatural);
    audio.removeEventListener('error', finishError);
  };

  audio.play().catch(finishError);
}

/**
 * Plays a standalone Quranic word-by-word (WBW) studio recording (`audio.qurancdn.com/wbw`)
 * or a connected Husary Muallim ayah slice. Decodes into a cached AudioBuffer for zero-latency repeats.
 */
export function playHusaryWordAudio(
  wordText: string,
  itemKey = wordText,
  options?: PlayHusaryWordOptions
): void {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;

  if (currentState.activeKey === itemKey && currentState.status !== 'idle') {
    stopHusaryWordAudio();
    return;
  }

  const seg =
    LATHAWIYA_HUSARY_AUDIO_MAP[wordText] ??
    NOON_MEEM_HUSARY_AUDIO_MAP[wordText] ??
    QALQALAH_HUSARY_AUDIO_MAP[wordText];
  const connectedSeg = !seg ? GHUNNAH_CONNECTED_AYAH_SEGMENTS[wordText] : undefined;
  if (!seg && !connectedSeg) {
    options?.onError?.();
    return;
  }

  stopHusaryWordAudio();
  const gen = playSessionGen;
  activeOnNaturalEnd = options?.onNaturalEnd ?? null;
  activeOnPlaybackError = options?.onError ?? null;
  emitState({ activeKey: itemKey, status: 'loading' });

  const url = seg ? getStandaloneWordUrl(seg) : getConnectedAyahUrl(connectedSeg!);
  const slice = connectedSeg
    ? {
        offsetSec: Math.max(0, connectedSeg.t0 / 1000),
        durationSec: Math.max(0.15, (connectedSeg.t1 - connectedSeg.t0) / 1000),
      }
    : undefined;

  const ctx = getSharedTajweedAudioContext();
  if (!ctx) {
    playHtmlAudioFallback(url, gen, slice);
    return;
  }

  const loadToken = { cancelled: false };
  activeLoadToken = loadToken;

  const startPlayback = async () => {
    try {
      const [buffer] = await Promise.all([
        loadDecodedWordBuffer(url, ctx),
        ctx.state === 'suspended' ? ctx.resume().catch(() => {}) : Promise.resolve(),
      ]);

      if (gen !== playSessionGen || loadToken.cancelled) return;

      const offset = slice ? Math.min(slice.offsetSec, Math.max(0, buffer.duration - 0.08)) : 0;
      const dur = slice
        ? Math.max(0.08, Math.min(slice.durationSec, buffer.duration - offset))
        : Math.max(0.05, buffer.duration);

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const busGain = ctx.createGain();
      const now = ctx.currentTime + 0.008;
      const fadeIn = slice ? Math.min(0.018, dur * 0.1) : Math.min(0.008, dur * 0.1);
      const fadeOut = slice ? Math.min(0.032, dur * 0.15) : Math.min(0.008, dur * 0.1);

      busGain.gain.setValueAtTime(0.0001, now);
      busGain.gain.linearRampToValueAtTime(1, now + fadeIn);
      busGain.gain.setValueAtTime(1, Math.max(now + fadeIn, now + dur - fadeOut));
      busGain.gain.linearRampToValueAtTime(0, now + dur);

      source.connect(busGain);
      busGain.connect(ctx.destination);

      activeSourceNode = source;
      activeBusGain = busGain;
      if (activeLoadToken === loadToken) {
        activeLoadToken = null;
      }

      source.onended = () => {
        completeNaturalPlayback(gen);
      };

      source.start(now, offset, dur);
      emitState({ activeKey: itemKey, status: 'playing' });

      activeEndTimer = window.setTimeout(() => {
        completeNaturalPlayback(gen);
      }, Math.ceil((dur + 0.15) * 1000));
    } catch {
      if (gen === playSessionGen && !loadToken.cancelled) {
        if (activeLoadToken === loadToken) {
          activeLoadToken = null;
        }
        playHtmlAudioFallback(url, gen, slice);
      }
    }
  };

  void startPlayback();
}
