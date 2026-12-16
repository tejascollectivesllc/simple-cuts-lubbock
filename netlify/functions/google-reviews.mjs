// /api/google-reviews: live Google rating, review count and up to 5 reviews
// for Simple Cuts Lawn Care, from the Places API (New), like Elfsight does.
// Env: GOOGLE_PLACES_KEY (Google Cloud API key restricted to "Places API (New)").
// Nothing is stored: the CDN keeps the answer for an hour, so Google is asked
// at most ~24 times a day no matter how many people visit.
const PLACE_ID = 'ChIJ1fCXgsUN_oYRTub8cUds4uU';
const FIELDS = 'rating,userRatingCount,googleMapsUri,reviews';

const reply = (body, cdnSeconds) =>
  new Response(JSON.stringify(body), {
    headers: {
      'content-type': 'application/json',
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': `public, s-maxage=${cdnSeconds}, stale-while-revalidate=600`,
    },
  });

export async function handle(fetchImpl = fetch, key = process.env.GOOGLE_PLACES_KEY) {
  if (!key) return reply({ reviews: [] }, 60);
  try {
    const res = await fetchImpl(`https://places.googleapis.com/v1/places/${PLACE_ID}?languageCode=en`, {
      headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
    });
    if (!res.ok) throw new Error(`Places ${res.status}`);
    const p = await res.json();
    const reviews = (p.reviews || [])
      .filter((r) => (r.text?.text || r.originalText?.text || '').trim())
      .map((r) => ({
        name: r.authorAttribution?.displayName || 'Google user',
        uri: r.authorAttribution?.uri || '',
        photo: r.authorAttribution?.photoUri || '',
        stars: Math.round(r.rating || 0),
        when: r.relativePublishTimeDescription || '',
        text: (r.text?.text || r.originalText?.text).trim(),
      }));
    return reply({ rating: p.rating ?? null, count: p.userRatingCount ?? 0, mapsUri: p.googleMapsUri || '', reviews }, 3600);
  } catch (e) {
    console.error('google-reviews', e.message);
    return reply({ reviews: [] }, 300); // site keeps working; try again in 5 minutes
  }
}

export default () => handle();
export const config = { path: '/api/google-reviews' };
