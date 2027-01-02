// Booking flow: choose a package -> pick a date & time -> details -> request sent.
// Config comes from content/site.json (booking + packages) via window.BOOKING_CONFIG.
(function () {
  const cfg = window.BOOKING_CONFIG;
  if (!cfg) return;
  const root = document.getElementById('booking');
  const steps = [...root.querySelectorAll('.booking__step')];
  const progress = [...root.querySelectorAll('.booking__progress li')];
  const state = { step: 1, pkg: null, date: null, time: null, month: null };
  const pkgById = id => cfg.packages.find(p => p.id === id);
  const fmt = d => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // sidebar summary
  const $ = id => document.getElementById(id);
  const money = n => n ? `$${n.toLocaleString('en-US')}` : 'None required';
  function summary() {
    const p = pkgById(state.pkg);
    const body = document.querySelector('.summary__body'), ph = document.querySelector('.summary__placeholder');
    if (!p) { body.hidden = true; ph.hidden = false; return; }
    body.hidden = false; ph.hidden = true;
    $('s-name').textContent = p.name; $('s-price').textContent = p.priceLabel;
    $('s-points').innerHTML = p.points.map(x => `<li>${x.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</li>`).join('');
    $('s-date').textContent = state.date ? fmt(new Date(state.date + 'T12:00:00')) : 'Not chosen yet';
    $('s-time').textContent = state.time || 'Not chosen yet';
    $('s-deposit').textContent = p.consult ? (p.depositNote || 'Agreed after our call') : `${money(p.deposit)} (${(p.depositNote || 'half the session cost').toLowerCase()})`;
    document.querySelector('.summary__meta dt').textContent = p.consult ? 'Call' : 'Date';
  }
  function go(n) {
    state.step = n;
    document.getElementById('summary').toggleAttribute('data-hidden', n === 4);
    summary();
    steps.forEach(s => { s.hidden = +s.dataset.step !== n; });
    progress.forEach(p => { const k = +p.dataset.step; p.classList.toggle('is-current', k === n); p.classList.toggle('is-done', k < n); });
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    snapshot();
  }

  // ----- step 1: package -----
  const radios = [...root.querySelectorAll('input[name="package"]')];
  const next1 = steps[0].querySelector('[data-next]');
  radios.forEach(r => r.addEventListener('change', () => { state.pkg = r.value; next1.disabled = false; summary(); snapshot(); }));
  next1.addEventListener('click', () => {
    const p = pkgById(state.pkg);
    if (cfg.mode === 'calcom' && cfg.calcom.username) return showCal(p);
    // App mode: hand the client to the shared bookings app with the package preselected.
    if (cfg.mode === 'app' && cfg.appUrl) { location.href = cfg.appUrl.replace(/\/$/, '') + '/book#' + encodeURIComponent(p.id); return; }
    document.getElementById('step2-title').textContent = p.consult ? 'Pick a time for our call' : 'Pick a date';
    document.getElementById('step2-help').textContent = p.consult
      ? `${p.name} starts with a short video call to plan the day. Choose a day and time that suits you for the call.`
      : `${p.name} · ${p.duration}. Choose a preferred date, then a time of day. I'll confirm it within one business day.`;
    root.querySelector('.form__row--consult').hidden = !p.consult;
    document.getElementById('agree-detail').textContent = p.consult ? "Nothing is due until we've planned the session together and agreed on the cost." : 'The date is held once Matt confirms and the deposit is paid.';
    const dt = document.getElementById('done-text'); dt.textContent = p.consult ? dt.dataset.consult : dt.dataset.standard;
    renderCal();
    go(2);
  });
  // deep link from the Investment page: /book/#family
  const pickFromHash = () => {
    const hashPkg = location.hash.replace('#', '');
    if (!hashPkg || !pkgById(hashPkg)) return;
    // App mode: the session is already chosen, so hand over at once instead of showing this page's first step.
    if (cfg.mode === 'app' && cfg.appUrl) { location.replace(cfg.appUrl.replace(/\/$/, '') + '/book#' + encodeURIComponent(hashPkg)); return; }
    const r = radios.find(x => x.value === hashPkg);
    if (r) { r.checked = true; r.dispatchEvent(new Event('change')); if (state.step !== 1) { state.date = null; state.time = null; go(1); } }
  };
  pickFromHash();
  addEventListener('hashchange', pickFromHash);

  // ----- step 2: calendar -----
  const av = cfg.availability;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const minDate = new Date(today); minDate.setDate(minDate.getDate() + (av.leadDays || 0));
  const maxDate = new Date(today); maxDate.setDate(maxDate.getDate() + (av.maxDaysAhead || 365));
  const blackout = new Set(av.blackout || []);
  const allowed = d => d >= minDate && d <= maxDate && av.weekdays.includes(d.getDay()) && !blackout.has(iso(d));
  const grid = document.getElementById('cal-grid'), title = document.getElementById('cal-title');
  const next2 = steps[1].querySelector('[data-next]');
  state.month = new Date(minDate.getFullYear(), minDate.getMonth(), 1);

  function renderCal() {
    const m = state.month;
    title.textContent = m.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    grid.innerHTML = '';
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(d => { const e = document.createElement('div'); e.className = 'cal__dow'; e.textContent = d; grid.appendChild(e); });
    for (let i = 0; i < m.getDay(); i++) grid.appendChild(document.createElement('div'));
    const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= days; d++) {
      const date = new Date(m.getFullYear(), m.getMonth(), d);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cal__day'; b.textContent = d;
      b.setAttribute('aria-label', fmt(date));
      if (!allowed(date)) b.disabled = true;
      if (iso(date) === iso(today)) b.classList.add('is-today');
      if (state.date && iso(date) === state.date) b.classList.add('is-selected');
      b.addEventListener('click', () => { state.date = iso(date); state.time = null; renderCal(); renderSlots(); next2.disabled = true; summary(); snapshot(); });
      grid.appendChild(b);
    }
    root.querySelectorAll('.cal__nav').forEach(n => {
      const target = new Date(m.getFullYear(), m.getMonth() + (+n.dataset.month), 1);
      n.disabled = +n.dataset.month < 0 ? target < new Date(minDate.getFullYear(), minDate.getMonth(), 1) : target > maxDate;
    });
  }
  root.querySelectorAll('.cal__nav').forEach(n => n.addEventListener('click', () => { state.month = new Date(state.month.getFullYear(), state.month.getMonth() + (+n.dataset.month), 1); renderCal(); }));

  const slotsBox = document.getElementById('slots'), slotsList = slotsBox.querySelector('.slots__list');
  function renderSlots() {
    slotsBox.hidden = !state.date;
    slotsList.innerHTML = '';
    if (!state.date) return;
    av.slots.forEach((s, i) => {
      const l = document.createElement('label'); l.className = 'slot';
      l.innerHTML = `<input type="radio" name="slot" value="${s.replace(/"/g, '&quot;')}">${s}`;
      const inp = l.querySelector('input');
      if (state.time === s) inp.checked = true;
      inp.addEventListener('change', () => { state.time = s; next2.disabled = false; summary(); snapshot(); });
      slotsList.appendChild(l);
    });
  }
  next2.addEventListener('click', () => {
    document.getElementById('f-package').value = pkgById(state.pkg).name;
    document.getElementById('f-date').value = state.date;
    document.getElementById('f-time').value = state.time;
    go(3);
  });
  root.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => go(state.step - 1)));

  // ----- step 3: details -----
  const form = document.getElementById('booking-form');
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    window.MH.status(form, 'Sending…');
    window.MH.sendForm(form).then(r => {
      const p = pkgById(state.pkg), d = new Date(state.date + 'T12:00:00');
      document.getElementById('done-summary').textContent = `${p.name} · ${fmt(d)} · ${state.time}` + (r && r.preview ? ' (preview: nothing was sent)' : '');
      window.MH.status(form, '');
      document.getElementById('done-senior').hidden = p.id !== 'senior';
      go(4);
    }).catch(err => window.MH.status(form, err.message, 'error'));
  });

  // ----- optional Cal.com mode -----
  function showCal(p) {
    const box = document.getElementById('calcom');
    const ev = cfg.calcom.events[p.id] || '';
    box.innerHTML = `<p class="muted center">Booking ${p.name} through my calendar. Pick a time below and pay the deposit to lock it in.</p>
      <iframe title="Book ${p.name}" src="https://cal.com/${cfg.calcom.username}/${ev}?embed=true&layout=month_view" loading="lazy"></iframe>
      <p class="center"><button class="btn" type="button" id="calcom-back">Choose a different session</button></p>`;
    steps[0].hidden = true; box.hidden = false;
    document.getElementById('calcom-back').addEventListener('click', () => { box.hidden = true; steps[0].hidden = false; });
  }

  // keep progress across a page reload in the preview viewer
  function snapshot() { window.claude?.hot?.snapshot?.(() => ({ pkg: state.pkg, date: state.date, time: state.time, step: state.step })); }
  const restore = d => {
    if (!d || !d.pkg) return;
    const r = radios.find(x => x.value === d.pkg); if (!r) return;
    r.checked = true; state.pkg = d.pkg; next1.disabled = false;
    state.date = d.date; state.time = d.time;
    if (d.step >= 2) { next1.click(); renderSlots(); if (state.time) next2.disabled = false; }
    if (d.step >= 3) next2.click();
  };
  if (window.claude?.hot?.ready) window.claude.hot.ready(restore);
})();
