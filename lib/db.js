// Talks to Upstash Redis over REST. Commands sent together run as one transaction.
export async function db(...commands) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('No database connected');
  const res = await fetch(`${url}/multi-exec`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(commands),
  });
  const out = await res.json();
  if (!res.ok || !Array.isArray(out)) throw new Error(`Database: ${out.error || res.status}`);
  const bad = out.find((r) => r.error);
  if (bad) throw new Error(`Database: ${bad.error}`);
  return out.map((r) => r.result);
}
