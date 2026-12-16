// /api/reviews: customer reviews written on the site.
//   GET                      approved reviews (public)
//   POST {name,town,stars,text}           new review, saved as "pending"
//   GET  + x-admin-key       { admin: true, reviews: [...] } every review (for review-admin.html)
//   POST + x-admin-key {action,id}        approve | hide | delete
// Storage: Netlify Blobs store "reviews", one key per review (r/<id>).
// Env: REVIEW_ADMIN_KEY = Conrad's passcode for the approval page.
import { timingSafeEqual, randomUUID } from 'node:crypto';

const MAX_PENDING = 200;
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...extra } });

function isAdmin(req) {
  const want = process.env.REVIEW_ADMIN_KEY || '';
  const got = req.headers.get('x-admin-key') || '';
  if (want.length < 8 || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

async function all(store) {
  const { blobs } = await store.list({ prefix: 'r/' });
  const items = await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })));
  return items.filter(Boolean).sort((a, b) => b.created.localeCompare(a.created));
}
const pub = ({ id, name, town, stars, text, created }) => ({ id, name, town, stars, text, created });

export async function handle(req, store) {
  const admin = isAdmin(req);

  if (req.method === 'GET') {
    const list = await all(store);
    if (admin) return json({ admin: true, reviews: list }, 200, { 'cache-control': 'no-store' });
    return json(list.filter((r) => r.status === 'approved').map(pub), 200, { 'cache-control': 'no-store' });
  }

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }

  if (admin && body.action) {
    const key = `r/${clean(body.id, 80)}`;
    const r = await store.get(key, { type: 'json' });
    if (!r) return json({ error: 'Not found' }, 404);
    if (body.action === 'delete') { await store.delete(key); return json({ ok: true }); }
    if (body.action === 'approve' || body.action === 'hide') {
      r.status = body.action === 'approve' ? 'approved' : 'pending';
      await store.setJSON(key, r);
      return json({ ok: true, review: r });
    }
    return json({ error: 'Unknown action' }, 400);
  }

  // public submission
  if (clean(body.website, 200)) return json({ ok: true }); // honeypot: pretend success
  const name = clean(body.name, 60);
  const town = clean(body.town, 60);
  const text = clean(body.text, 1500);
  const stars = Number(body.stars);
  if (name.length < 2) return json({ error: 'Please add your name.' }, 400);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return json({ error: 'Please pick a star rating.' }, 400);
  if (text.length < 10) return json({ error: 'Please write a few words about the job.' }, 400);

  const pending = (await all(store)).filter((r) => r.status === 'pending').length;
  if (pending >= MAX_PENDING) return json({ error: 'Reviews are paused right now. Please call or text us.' }, 503);

  const created = new Date().toISOString();
  const id = `${created.replace(/[-:.TZ]/g, '')}-${randomUUID().slice(0, 8)}`;
  await store.setJSON(`r/${id}`, { id, name, town, stars, text, created, status: 'pending' });
  return json({ ok: true }, 201);
}

export default async (req) => {
  const { getStore } = await import('@netlify/blobs');
  return handle(req, getStore({ name: 'reviews', consistency: 'strong' }));
};

export const config = { path: '/api/reviews' };
