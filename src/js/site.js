// Navigation, hero slideshow, lightbox, contact form.
(function () {
  // mobile nav
  const burger = document.querySelector('.nav-burger');
  const nav = document.getElementById('nav');
  burger?.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    document.body.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
  });
  document.querySelectorAll('.nav__toggle').forEach(t => t.addEventListener('click', e => {
    e.preventDefault();
    const li = t.closest('.has-children');
    const open = li.classList.toggle('is-open');
    t.setAttribute('aria-expanded', String(open));
  }));

  // lightbox
  const lb = document.getElementById('lightbox');
  if (lb) {
    const imgEl = document.getElementById('lightbox-img'), cap = document.getElementById('lightbox-cap');
    let items = [], idx = 0;
    const open = (list, n) => {
      items = list; idx = n;
      render();
      lb.hidden = false;
      document.body.style.overflow = 'hidden';
      lb.querySelector('.lightbox__close').focus();
    };
    const render = () => {
      const a = items[idx];
      imgEl.src = a.getAttribute('href');
      imgEl.alt = a.querySelector('img')?.alt || '';
      cap.textContent = `${idx + 1} / ${items.length}`;
      // preload neighbours
      [idx + 1, idx - 1].forEach(k => { const n = items[(k + items.length) % items.length]; if (n) new Image().src = n.getAttribute('href'); });
    };
    const close = () => { lb.hidden = true; document.body.style.overflow = ''; };
    const step = d => { idx = (idx + d + items.length) % items.length; render(); };
    document.querySelectorAll('[data-lightbox]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const group = [...a.parentElement.querySelectorAll('[data-lightbox]')];
      open(group, group.indexOf(a));
    }));
    lb.querySelector('.lightbox__close').addEventListener('click', close);
    lb.querySelector('.lightbox__prev').addEventListener('click', () => step(-1));
    lb.querySelector('.lightbox__next').addEventListener('click', () => step(1));
    lb.addEventListener('click', e => { if (e.target === lb) close(); });
    document.addEventListener('keydown', e => {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    });
    let tx = null;
    lb.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', e => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); tx = null; });
  }

  // rotating hero photos (text stays put)
  const slides = [...document.querySelectorAll('.hero__slide')];
  if (slides.length > 1) {
    const dots = [...document.querySelectorAll('.hero__dots button')];
    let i = 0, timer;
    const show = n => {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => s.classList.toggle('is-active', k === i));
      dots.forEach((d, k) => d.setAttribute('aria-selected', String(k === i)));
    };
    const start = () => { clearInterval(timer); timer = setInterval(() => show(i + 1), 5500); };
    dots.forEach(d => d.addEventListener('click', () => { show(+d.dataset.goto); start(); }));
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) start();
  }

  // simple forms (contact, concert photo pass)
  document.querySelectorAll('#contact-form, #concert-form, #gift-form, #senior-form, #gallery-form').forEach(form => form.addEventListener('submit', e => {
    e.preventDefault();
    window.MH.sendForm(form).then(r => {
      form.reset();
      window.MH.status(form, "Thanks! Your message is in. I'll get back to you within one business day." + (r && r.preview ? ' (Preview: nothing was sent.)' : ''), 'ok');
    }).catch(err => window.MH.status(form, err.message, 'error'));
  }));
})();

// Shared form sender. Netlify Forms by default; set booking.formEndpoint in content/site.json to use Formspree or similar.
window.MH = {
  status(form, msg, kind) {
    const s = form.querySelector('.form__status');
    s.textContent = msg; s.className = 'form__status' + (kind ? ` is-${kind}` : '');
  },
  async sendForm(form) {
    const cfg = window.BOOKING_CONFIG || {};
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      if (cfg.preview || document.documentElement.dataset.preview === 'true') {
        await new Promise(r => setTimeout(r, 600));
        return { preview: true };
      }
      const data = new FormData(form);
      const endpoint = cfg.formEndpoint;
      const res = endpoint
        ? await fetch(endpoint, { method: 'POST', headers: { Accept: 'application/json' }, body: data })
        : await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() });
      if (!res.ok) throw new Error("Something went wrong sending that. Please try again, or message me on Instagram.");
      return res;
    } finally { btn.disabled = false; }
  }
};
