// Shared page behaviour: theme, menu, live rates, and the form-to-slip loop.
(function () {
  'use strict';
  const ET = window.ET;
  const root = document.documentElement;
  const $ = (s, el) => (el || document).querySelector(s);

  /* Formatting */
  const nf = (n, d) => Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  // Decide the sign after rounding, so tiny negatives never print as "−0".
  const sign = (n, d) => (Number(n.toFixed(d)) < 0 ? '\u2212' : '');
  ET.kes = (n, d = 0) => `${sign(n, d)}KES\u00a0${nf(n, d)}`;
  ET.usd = (n, d = 2) => `${sign(n, d)}$${nf(n, d)}`;
  ET.count = (n, d = 0) => sign(n, d) + nf(n, d);
  ET.pct = (n) => `${Number(n.toFixed(1))}%`;

  ET.el = function (tag, props, ...kids) {
    const e = Object.assign(document.createElement(tag), props || {});
    e.append(...kids.filter((k) => k !== null && k !== undefined));
    return e;
  };
  const el = ET.el;

  /* Theme */
  const themeBtn = $('#theme-btn');
  function labelTheme() {
    themeBtn.replaceChildren(root.classList.contains('dark') ? 'Light' : 'Dark', ET.el('span', { className: 'mode-word', textContent: '\u00a0mode' }));
  }
  if (themeBtn) {
    labelTheme();
    themeBtn.addEventListener('click', () => {
      const dark = root.classList.toggle('dark');
      try { localStorage.setItem('et-theme', dark ? 'dark' : 'light'); } catch (e) { /* storage blocked */ }
      labelTheme();
    });
  }

  /* Menu */
  const menuBtn = $('#menu-btn'), nav = $('#site-nav');
  if (menuBtn) {
    const setMenu = (open) => { nav.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', open); };
    menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menuBtn.focus(); }
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.site-header')) setMenu(false); });
  }

  ET.options = function (select, entries, selected) {
    for (const [value, [label]] of Object.entries(entries))
      select.append(el('option', { value, textContent: label, selected: value === selected, defaultSelected: value === selected }));
  };

  /* Slip */
  function drawSlip(host, s) {
    $('.rows', host).replaceChildren(...s.rows.map((r) =>
      el('div', { className: r.kind || '' },
        el('dt', {}, r.label, r.note ? el('small', { textContent: r.note }) : null),
        el('dd', { textContent: r.value }))));
    $('.net', host).replaceChildren(
      el('span', { textContent: s.total.label }),
      el('strong', { textContent: s.total.value }),
      ...(s.total.sub ? [el('small', { textContent: s.total.sub })] : []));
    const note = $('.slip-note', host);
    note.replaceChildren(...[].concat(s.note || []));
    note.hidden = !s.note;
  }

  // compute(values, form) returns { errors } or { slip, after }.
  // Values are numbers (NaN when blank), strings for selects and radios, booleans for checkboxes.
  ET.mount = function (compute) {
    const form = $('#calc'), host = $('#slip'), live = $('#slip-live'), bar = $('#netbar');
    let last = null, timer;

    function values() {
      const v = {};
      for (const f of form.elements) {
        if (!f.name) continue;
        if (f.type === 'checkbox') v[f.name] = f.checked;
        else if (f.type === 'radio') { if (f.checked) v[f.name] = f.value; }
        else if (f.type === 'number') v[f.name] = f.value === '' ? NaN : Number(f.value);
        else v[f.name] = f.value;
      }
      return v;
    }
    function showErrors(errors) {
      for (const box of form.querySelectorAll('.field-error')) {
        const name = box.dataset.for, input = form.elements[name], msg = errors[name];
        box.textContent = msg || '';
        box.hidden = !msg;
        if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      }
    }
    // Limits come from each input's own min and max, so they are written once, in the HTML.
    function rangeErrors() {
      const errors = {};
      for (const f of form.elements) {
        if (f.type !== 'number' || f.closest('[hidden]')) continue;
        const name = f.dataset.name;
        if (f.validity.badInput) errors[f.name] = 'Enter a number.';
        else if (f.value === '') { if (f.required) errors[f.name] = `Enter ${name}.`; }
        else if (f.min !== '' && Number(f.value) < Number(f.min)) errors[f.name] = `Enter ${name} of ${Number(f.min).toLocaleString('en-US')} or more.`;
        else if (f.max !== '' && Number(f.value) > Number(f.max)) errors[f.name] = `Enter ${name} of ${Number(f.max).toLocaleString('en-US')} or less.`;
      }
      return errors;
    }
    function update() {
      const v = values();
      if (ET.beforeCompute) ET.beforeCompute(v, form);
      let errors = rangeErrors(), result = {};
      if (!Object.keys(errors).length) { result = compute(v, form); errors = result.errors || {}; }
      showErrors(errors);
      const bad = Object.keys(errors).length > 0;
      host.classList.toggle('stale', bad);
      if (bar) bar.classList.toggle('stale', bad);
      clearTimeout(timer);
      if (bad) { if (bar) $('b', bar).textContent = 'Check inputs'; return; }
      last = result.slip;
      drawSlip(host, last);
      if (bar) { $('span', bar).textContent = last.total.label; $('b', bar).textContent = last.total.value; }
      timer = setTimeout(() => { live.textContent = `${last.total.label}: ${last.total.value}`; }, 900);
    }

    // A copied link carries its inputs after the #, which browsers do not send to the server.
    const fromLink = new Set();
    for (const [k, val] of new URLSearchParams(location.hash.slice(1))) {
      const f = form.elements[k];
      if (!f) continue;
      if (f.type === 'checkbox') f.checked = val === '1';
      else if (f.tagName === 'SELECT') { if ([...f.options].some((o) => o.value === val)) f.value = val; }
      else f.value = val;
      fromLink.add(k);
    }
    // Radio groups must always have a choice, even after a damaged link.
    for (const r of form.querySelectorAll('input[type=radio]')) {
      const group = [...form.querySelectorAll(`input[name="${r.name}"]`)];
      if (!group.some((g) => g.checked)) group[0].checked = true;
    }

    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('input', (e) => { e.target.dataset.touched = '1'; update(); });
    form.addEventListener('change', update);
    ET.refresh = update;
    ET.canFill = (name) => !fromLink.has(name) && !form.elements[name].dataset.touched;
    update();

    const actions = $('.slip-actions', host);
    if (actions) {
      const copy = async (btn, text) => {
        const label = btn.dataset.label || (btn.dataset.label = btn.textContent);
        try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; }
        catch (e) { btn.textContent = 'Copy blocked by browser'; }
        setTimeout(() => { btn.textContent = label; }, 1800);
      };
      const text = () => [$('.slip-head h2', host).textContent, ...last.rows.map((r) => `${r.label}: ${r.value}`),
        `${last.total.label}: ${last.total.value}`, 'Estimate from earnertools.co.ke'].join('\n').replace(/\u00a0/g, ' ');
      const link = () => {
        const q = new URLSearchParams();
        for (const [k, v] of Object.entries(values()))
          if (!Number.isNaN(v)) q.set(k, v === true ? '1' : v === false ? '0' : v);
        return `${location.href.split('#')[0]}#${q}`;
      };
      $('[data-act=copy]', actions).addEventListener('click', (e) => copy(e.currentTarget, text()));
      $('[data-act=link]', actions).addEventListener('click', (e) => copy(e.currentTarget, link()));
      $('[data-act=print]', actions).addEventListener('click', () => window.print());
    }
    if (bar && 'IntersectionObserver' in window) {
      document.body.classList.add('has-netbar');
      new IntersectionObserver(([e]) => bar.classList.toggle('show', !e.isIntersecting && e.boundingClientRect.top > 0))
        .observe($('.net', host));
    }
  };

  /* Live rates. Fills the named field unless the visitor has already set it. */
  const SOURCES = {
    usd: { url: 'https://open.er-api.com/v6/latest/USD', read: (j) => j.rates.KES, unit: '$1',
      name: 'Exchange Rate API', href: 'https://www.exchangerate-api.com', when: 'today\u2019s' },
    usdt: { url: 'https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=kes', read: (j) => j.tether.kes,
      unit: '1 USDT', name: 'CoinGecko', href: 'https://www.coingecko.com', when: 'the live' },
  };
  ET.liveRate = async function (kind, field) {
    const src = SOURCES[kind], input = $('#calc').elements[field], hint = $(`#${field}-hint`);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch(src.url, { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error(String(res.status));
      const rate = Number(src.read(await res.json()));
      if (!(rate > 0)) throw new Error('no rate');
      const shown = rate.toFixed(2);
      if (ET.canFill(field)) { input.value = shown; ET.refresh(); }
      if (hint) hint.replaceChildren(`${src.unit} is KES ${shown} at ${src.when} market rate, from `,
        el('a', { href: src.href, textContent: src.name, rel: 'noopener' }), '. Your bank or app will usually pay less.');
    } catch (e) {
      if (hint) hint.textContent = 'The live rate did not load. Type the rate your bank or app gives you.';
    }
  };
})();
