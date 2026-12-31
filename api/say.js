import { speak } from '../lib/voice.js';

// Send a name to get "Order for Maya, ready!" as sound. Without one it says "Sound on."
export async function POST(req) {
  const body = await req.json().catch(() => null);
  return say(String((body && body.name) || '').replace(/\s+/g, ' ').trim().slice(0, 24));
}

// Open /api/say in a browser to check the voice.
export const GET = () => say('');

async function say(name) {
  try {
    const wav = await speak(name ? `Order for ${name}, ready!` : 'Sound on.');
    return new Response(wav, { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: 'No voice', why: String(e.message).slice(0, 300) }, { status: 500 });
  }
}
