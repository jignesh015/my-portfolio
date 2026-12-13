import clickUrl from '../assets/audio/button_press.mp3';
import fallUrl from '../assets/audio/fall_down.mp3';
import deviceUrl from '../assets/audio/clicky_positive_correct.mp3';

const lengths = { chime: 1.65, book: .67, page: .32, bus: 1.15 };
type Effect = keyof typeof lengths;
const storageKey = 'desk-sfx-muted';
let context: AudioContext | undefined;
let active: AudioBufferSourceNode | undefined;
let muted = false;

export function readMute() {
  try { muted = localStorage.getItem(storageKey) === 'true'; } catch { /* Storage is optional. */ }
  return muted;
}

export function setMute(value: boolean) {
  muted = value;
  if (muted) active?.stop();
  try { localStorage.setItem(storageKey, String(value)); } catch { /* Keep the session setting. */ }
}

// Mix short, overlapping layers into one mono voice with a conservative peak ceiling.
function synthesize(ctx: AudioContext, effect: Effect) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(rate * lengths[effect]), rate);
  const data = buffer.getChannelData(0);
  function layer(start: number, length: number, attack: number, volume: number,
                 from: number, to = from, noise = false) {
    let phase = 0, low = 0, bass = 0;
    const offset = Math.round(start * rate);
    for (let i = 0; i < length * rate && i + offset < data.length; i++) {
      const t = i / rate;
      const frequency = from + (to - from) * t / length;
      const step = 2 * Math.PI * frequency / rate;
      phase += step;
      // Band-limited friction, with a moving cutoff for paper, air and rolling wheels.
      low += (Math.random() * 2 - 1 - low) * Math.min(1, step);
      bass += (low - bass) * step * .25;
      const envelope = t < attack ? t / attack : ((length - t) / (length - attack)) ** 3;
      data[offset + i] += volume * envelope * (noise ? low - bass : Math.sin(phase));
    }
  }

  switch (effect) {
    case 'chime':
      layer(0, 1.5, .035, .42, 523.25);
      layer(.11, 1.54, .045, .32, 784);
      layer(.22, 1.2, .05, .18, 1046.5);
      break;
    case 'book':
      layer(0, .5, .09, 1.5, 420, 1600, true);
      layer(.025, .34, .06, .15, 165, 89);
      layer(.21, .34, .13, 1, 1900, 700, true);
      layer(.39, .28, .005, .85, 125, 48);
      layer(.39, .16, .003, 2, 950, 280, true);
      break;
    case 'page':
      layer(0, .26, .08, 1, 1200, 4300, true);
      layer(.07, .18, .025, .24, 330, 110);
      layer(.16, .16, .012, .95, 3200, 800, true);
      break;
    case 'bus':
      layer(0, 1.15, .45, 1.3, 650, 2100, true);
      layer(.1, .98, .32, .16, 215, 810);
      for (let t = 0; t < .9; t += .067 / (1 + 4 * t)) {
        layer(t, .036, .001, .45 * (1 - t), 640 + t * 530, 290);
      }
  }
  for (let i = 0; i < data.length; i++) data[i] = .08 * Math.tanh(data[i]);
  return buffer;
}

type Sound = Effect | 'click' | 'fall' | 'device' | 'return';
const buffers = new Map<Sound, AudioBuffer>();
const loading = new Map<Sound, Promise<void>>();

async function loadClip(sound: Sound, url: string) {
  const response = await fetch(url);
  if (!response.ok) return;
  const decoder = new OfflineAudioContext(1, 1, 44100);
  const clip = await decoder.decodeAudioData(await response.arrayBuffer());
  // Match the quiet synthesized effects.
  for (let i = 0; i < clip.numberOfChannels; i++) {
    const samples = clip.getChannelData(i);
    for (let j = 0; j < samples.length; j++) samples[j] *= .075;
  }
  buffers.set(sound, clip);
  if (sound === 'device') {
    const reverse = decoder.createBuffer(clip.numberOfChannels, clip.length, clip.sampleRate);
    for (let i = 0; i < clip.numberOfChannels; i++) {
      reverse.copyToChannel(clip.getChannelData(i).slice().reverse(), i);
    }
    buffers.set('return', reverse);
  }
}

export function preloadDeskSounds() {
  for (const [sound, url] of [['device', deviceUrl], ['click', clickUrl], ['fall', fallUrl]] as const) {
    if (buffers.has(sound) || loading.has(sound)) continue;
    loading.set(sound, loadClip(sound, url).catch(() => {}).finally(() => loading.delete(sound)));
  }
}

let request = 0;
export function play(effect: Sound) {
  if (muted || typeof AudioContext === 'undefined') return;
  try {
    const ctx = context ??= new AudioContext();
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    const id = ++request;
    let buffer = buffers.get(effect);
    if (!buffer) {
      if (effect === 'click' || effect === 'fall' || effect === 'device' || effect === 'return') {
        const start = performance.now();
        void loading.get(effect === 'return' ? 'device' : effect)?.then(() => {
          if (request === id && buffers.has(effect) && performance.now() - start < 150) play(effect);
        });
        return;
      }
      buffer = synthesize(ctx, effect);
      buffers.set(effect, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (effect === 'page') source.playbackRate.value = .95 + Math.random() * .1;
    source.connect(ctx.destination);
    active?.stop();
    active = source;
    source.start();
  } catch { /* Audio unavailable. Keep the desk interactive. */ }
}
