import { createWriteStream, createReadStream, existsSync, readdirSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createRequire } from 'node:module';

// Kokoro, a natural voice model that runs right here (Apache 2.0, see voice/LICENSE).
// Change VOICE to any of these.
const VOICES = ['mix', 'bella', 'nicole', 'sarah', 'sky', 'adam', 'michael', 'emma', 'isabella', 'george', 'lewis'];
const VOICE = 'bella';

const dir = join(process.cwd(), 'voice');
let engine;

// GitHub caps files at 100 MB, so the model is stored in parts.
async function load() {
  const model = join(tmpdir(), 'coffee-voice.onnx');
  if (!existsSync(model)) {
    const half = `${model}.${process.pid}`;
    const parts = readdirSync(dir).filter((f) => f.startsWith('model.part')).sort();
    const out = createWriteStream(half);
    for (const p of parts) await pipeline(createReadStream(join(dir, p)), out, { end: false });
    await new Promise((ok, no) => { out.on('error', no); out.end(ok); });
    renameSync(half, model);
  }
  const { OfflineTts } = createRequire(import.meta.url)('sherpa-onnx-node');
  return new OfflineTts({
    model: {
      kokoro: { model, voices: join(dir, 'voices.bin'), tokens: join(dir, 'tokens.txt'), dataDir: join(dir, 'espeak-ng-data') },
      numThreads: 2,
      provider: 'cpu',
    },
    maxNumSentences: 1,
  });
}

/** Returns a WAV file. */
export async function speak(text, voice = VOICE) {
  engine = engine || load();
  let tts;
  try {
    tts = await engine;
  } catch (e) {
    engine = null;
    throw e;
  }
  const { samples, sampleRate } = tts.generate({ text, sid: VOICES.indexOf(voice), speed: 0.95 });
  if (!samples.length) throw new Error('Nothing to say');

  let peak = 0.01;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => wav.writeInt16LE(Math.round((s / peak) * 31000), 44 + i * 2));
  return wav;
}
