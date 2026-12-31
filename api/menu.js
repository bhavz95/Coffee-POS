import { getMenu, saveMenu } from '../lib/menu.js';

const json = (body, status = 200, cache = 'no-store') =>
  Response.json(body, { status, headers: { 'Cache-Control': cache } });

export async function GET() {
  try {
    return json(await getMenu(), 200, 'public, max-age=0, s-maxage=1');
  } catch (e) {
    console.error(e);
    return json({ error: 'Try again' }, 500);
  }
}

export async function PUT(req) {
  try {
    const body = await req.json().catch(() => null);
    const menu = await saveMenu(body, new URL(req.url).searchParams.has('restore'));
    return menu ? json(menu) : json({ error: 'Bad menu' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'Try again' }, 500);
  }
}
