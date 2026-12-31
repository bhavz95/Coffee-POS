// A chime, then a voice. Uses the browser's own voice, or a built-in one where there is none (most TVs).
// Add ?voice=page to the address to always use the built-in one.
const forced = /[?&]voice=page\b/.test(location.search);
const synth = window.speechSynthesis;
const queue = [];
let on = false, busy = false, audio = null, pageVoice = null;

if (synth) synth.getVoices(); // starts loading the list

export const isOn = () => on;

export function toggle() {
  on = !on;
  if (on) {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    announce('Sound on');
  } else {
    queue.length = 0;
    if (synth) synth.cancel();
  }
  return on;
}

export function announce(words, mark = () => {}) {
  if (!on) return;
  queue.push([words, mark]);
  if (!busy) run();
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  busy = true;
  while (queue.length) {
    const [words, mark] = queue.shift();
    mark(true);
    try {
      if (audio.state === 'suspended') audio.resume();
      chime();
      await wait(900);
      if (on) await speak(words);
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
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(g);
    g.connect(audio.destination);
    o.start(t);
    o.stop(t + 0.85);
  });
}

async function speak(words) {
  if (!forced && synth && synth.getVoices().length && (await browserVoice(words))) return;
  await builtInVoice(words);
}

// Resolves false if the browser never starts talking.
function browserVoice(words) {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(words);
    u.lang = 'en-US';
    u.rate = 0.9;
    const end = (ok) => { clearTimeout(timer); resolve(ok); };
    let timer = setTimeout(() => { synth.cancel(); end(false); }, 3000);
    u.onstart = () => { clearTimeout(timer); timer = setTimeout(() => end(true), 10000); };
    u.onend = () => end(true);
    u.onerror = (e) => end(e.error === 'canceled' && !on);
    synth.cancel();
    synth.speak(u);
    window.lastWords = u; // some browsers drop the end event if this is garbage collected
  });
}

async function builtInVoice(words) {
  if (!pageVoice) pageVoice = (await import('./voice.js')).default;
  const wav = pageVoice(words);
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
