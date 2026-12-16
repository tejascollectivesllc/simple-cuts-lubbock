(() => {
  const PHONE = '8063328542';

  // header gets a hairline + shadow once you scroll
  const hdr = document.querySelector('.hdr');
  const onScroll = () => hdr.classList.toggle('solid', scrollY > 20);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // reveal on scroll, small stagger for siblings
  const io = new IntersectionObserver((ents) => {
    ents.forEach((e) => {
      if (!e.isIntersecting) return;
      const sibs = [...e.target.parentElement.children].filter((c) => c.classList.contains('reveal'));
      e.target.style.transitionDelay = Math.min(sibs.indexOf(e.target), 4) * 90 + 'ms';
      e.target.classList.add('in'); io.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  // the mow strip "gets mowed" the first time it comes into view
  const mow = document.querySelector('.mow');
  new IntersectionObserver((ents, o) => {
    if (ents[0].isIntersecting) { mow.classList.add('cut'); o.disconnect(); }
  }, { threshold: 0.6 }).observe(mow);

  // before/after sliders
  document.querySelectorAll('.ba').forEach((fig) => {
    const r = fig.querySelector('.ba-range');
    const set = () => fig.style.setProperty('--pos', r.value + '%');
    r.addEventListener('input', set); set();
  });

  /* ---------- reviews ----------
     Google: live from /api/google-reviews (rating, count, up to 5 reviews).
     Site: written in the form below, approved on /review-admin.html, from /api/reviews. */
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const starStr = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  const rvTrack = document.querySelector('.rv-track');
  const rvScore = document.querySelector('.rv-score');
  const rvAttr = document.querySelector('.rv-attr');
  const rv = { google: { reviews: [] }, site: [] };

  const avatar = (r) => r.photo
    ? `<img src="${esc(r.photo)}" alt="" width="40" height="40" loading="lazy" referrerpolicy="no-referrer">`
    : `<i>${esc(r.name.charAt(0).toUpperCase())}</i>`;

  const renderReviews = () => {
    const list = [
      ...rv.site.map((r) => ({ ...r, src: 'site', when: new Date(r.created).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) })),
      ...rv.google.reviews.map((r) => ({ ...r, src: 'google' })),
    ];
    rvTrack.innerHTML = list.map((r) => `
      <article class="rv-card">
        <span class="rv-stars" role="img" aria-label="${r.stars} out of 5 stars">${starStr(r.stars)}</span>
        <blockquote>“${esc(r.text)}”</blockquote>
        <div class="rv-who">${avatar(r)}<div>
          <b>${r.src === 'google' && r.uri ? `<a href="${esc(r.uri)}" target="_blank" rel="noopener nofollow">${esc(r.name)}</a>` : esc(r.name)}</b>
          <small>${[r.town, r.when, r.src === 'google' ? 'Google review' : 'Reviewed on our site'].filter(Boolean).map(esc).join(' · ')}</small></div></div>
      </article>`).join('');
    rvTrack.hidden = !list.length;
    rvAttr.hidden = !rv.google.reviews.length;

    const g = rv.google;
    let avg, label;
    if (g.rating) { avg = g.rating; label = `${g.count} Google review${g.count === 1 ? '' : 's'}`; }
    else if (rv.site.length) { avg = rv.site.reduce((s, r) => s + r.stars, 0) / rv.site.length; label = `${rv.site.length} review${rv.site.length === 1 ? '' : 's'}`; }
    rvScore.hidden = !avg;
    if (avg) {
      rvScore.querySelector('.rv-avg').textContent = avg.toFixed(1);
      rvScore.querySelector('.rv-stars').textContent = starStr(Math.round(avg));
      rvScore.querySelector('.rv-count').textContent = label;
    }
  };
  const getJSON = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  getJSON('/api/google-reviews').then((g) => { if (g && Array.isArray(g.reviews)) { rv.google = g; renderReviews(); } });
  getJSON('/api/reviews').then((s) => { if (Array.isArray(s)) { rv.site = s; renderReviews(); } });

  // write-a-review form (stays on the page)
  const rvForm = document.getElementById('rvForm');
  const rvOpen = document.querySelector('.rv-open');
  rvOpen.addEventListener('click', () => {
    const open = rvForm.hidden;
    rvForm.hidden = !open;
    rvOpen.setAttribute('aria-expanded', open);
    rvOpen.textContent = open ? 'Close' : 'Write a Review';
    if (open) rvForm.querySelector('.star-pick input').focus({ preventScroll: true });
  });

  rvForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const m = rvForm.querySelector('.form-msg');
    const d = new FormData(rvForm);
    const payload = { name: d.get('name'), town: d.get('town'), stars: Number(d.get('stars')), text: d.get('review'), website: d.get('website') };
    m.className = 'form-msg';
    const err = !payload.stars ? 'Tap the stars to pick a rating.'
      : String(payload.name || '').trim().length < 2 ? 'Please add your name.'
      : String(payload.text || '').trim().length < 10 ? 'Please write a few words about the job.' : '';
    if (err) { m.className = 'form-msg err'; m.textContent = err; return; }

    const b = rvForm.querySelector('button[type="submit"]');
    b.disabled = true; b.textContent = 'Posting…';
    try {
      const r = await fetch('/api/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.error || 'fail');
      // also lands in Netlify Forms, which emails Conrad that a new review is waiting
      fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(d).toString() }).catch(() => {});
      rvForm.hidden = true;
      rvOpen.hidden = true;
      rvForm.insertAdjacentHTML('afterend', `<p class="rv-done" role="status"><b>Thank you, ${esc(payload.name.split(' ')[0])}!</b> Your review was sent and will show up here once it's approved.</p>`);
    } catch (e) {
      m.className = 'form-msg err';
      m.textContent = e.message && e.message !== 'fail' && !/fetch/i.test(e.message) ? e.message : "Couldn't post your review right now. Please try again in a bit.";
    } finally { b.disabled = false; b.textContent = 'Post My Review'; }
  });

  document.getElementById('yr').textContent = new Date().getFullYear();

  // quote form: Netlify Forms, falls back to a prefilled text message
  const f = document.querySelector('.qform');
  const msg = f.querySelector('.form-msg');
  const btn = f.querySelector('button');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    msg.className = 'form-msg'; msg.textContent = '';
    let ok = true;
    ['name', 'phone'].forEach((n) => {
      const i = f.elements[n];
      const bad = n === 'phone' ? i.value.replace(/\D/g, '').length < 10 : !i.value.trim();
      i.classList.toggle('bad', bad); if (bad) ok = false;
    });
    if (!ok) { msg.className = 'form-msg err'; msg.textContent = 'Please add your name and a 10-digit phone number.'; return; }

    const data = new FormData(f);
    btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
      if (!r.ok) throw new Error(r.status);
      f.reset();
      msg.className = 'form-msg ok';
      msg.textContent = "Got it! We'll reach out soon. In a hurry? Call or text 806-332-8542.";
    } catch (e) {
      const svc = data.getAll('services').join(', ') || 'yard work';
      const body = `Lawn quote: ${data.get('name')}, ${data.get('phone')}. ${svc}, ${data.get('frequency')}. ${data.get('address') || ''} ${data.get('notes') || ''}`.trim();
      if (/Android|iPhone|iPad/i.test(navigator.userAgent)) {
        location.href = `sms:${PHONE}${/iPhone|iPad/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(body)}`;
      } else {
        msg.className = 'form-msg err';
        msg.textContent = "Couldn't send right now. Please call or text 806-332-8542.";
      }
    } finally { btn.disabled = false; btn.textContent = 'Send My Quote Request'; }
  });
})();
