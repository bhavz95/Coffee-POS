// A chime, then a natural voice made by /api/say. The board asks for each name while the drink is
// being made, so it is ready to play. If that fails, the browser's own voice steps in.
const synth = window.speechSynthesis;
const queue = [];
const clips = new Map(); // name -> promise of a WAV
let on = false, busy = false, audio = null, fetching = Promise.resolve();

if (synth) synth.getVoices(); // starts loading the list

export const isOn = () => on;

export function toggle() {
  on = !on;
  if (on) {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    announce('');
  } else {
    queue.length = 0;
    if (synth) synth.cancel();
  }
  return on;
}

/** Gets a name ready to be said. */
export function prepare(name) {
  if (!on) return null;
  if (!clips.has(name)) {
    const clip = fetching.then(() => get(name));
    clips.set(name, clip);
    fetching = clip.catch(() => clips.delete(name)); // one at a time, and try again later if it failed
  }
  return clips.get(name);
}

async function get(name) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 30000);
  try {
    const res = await fetch('/api/say', { method: 'POST', body: JSON.stringify({ name }), signal: stop.signal });
    if (!res.ok) throw new Error(`Voice ${res.status}`);
    return await res.arrayBuffer();
  } finally {
    clearTimeout(timer);
  }
}

export function announce(name, mark = () => {}) {
  if (!on) return;
  prepare(name);
  queue.push([name, mark]);
  if (!busy) run();
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  busy = true;
  while (queue.length) {
    const [name, mark] = queue.shift();
    mark(true);
    try {
      if (audio.state === 'suspended') audio.resume();
      chime();
      await wait(900);
      if (on) await say(name);
    } catch (e) {
      console.warn('Could not speak', e);
    }
    await wait(700);
    mark(false);
  }
  busy = false;
}

function chime() {
  [784, 1047].forEach((f, i) => {
    const t = audio.currentTime + 0.05 + i * 0.2;
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(g);
    g.connect(audio.destination);
    o.start(t);
    o.stop(t + 0.85);
  });
}

async function say(name) {
  try {
    const wav = await Promise.race([prepare(name), wait(15000).then(() => { throw new Error('Voice is slow'); })]);
    if (on) await play(wav.slice(0)); // decoding empties the buffer, so keep the original
  } catch (e) {
    console.warn(e);
    await browserVoice(name ? `Order for ${name} ready` : 'Sound on');
  }
}

async function play(wav) {
  const sound = await new Promise((ok, no) => audio.decodeAudioData(wav, ok, no));
  await new Promise((resolve) => {
    const s = audio.createBufferSource();
    s.buffer = sound;
    s.connect(audio.destination);
    s.onended = resolve;
    setTimeout(resolve, sound.duration * 1000 + 1000);
    s.start();
  });
}

function browserVoice(words) {
  if (!synth || !synth.getVoices().length) return null;
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(words);
    u.lang = 'en-US';
    u.rate = 0.9;
    u.onend = u.onerror = resolve;
    setTimeout(resolve, 8000);
    synth.cancel();
    synth.speak(u);
    window.lastWords = u; // some browsers drop the end event if this is garbage collected
  });
}
