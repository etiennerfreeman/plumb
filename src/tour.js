// Onboarding building blocks: a guided tour (a spotlight on one control at a time, with a card that explains it
// and, for hands-on steps, moves on by itself once you've done the thing), a slide deck, and a name prompt.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
const stopKeys = (node) => node.addEventListener('keydown', (e) => { if (!/^(Tab)$/.test(e.key)) e.stopPropagation(); });

// steps: [{ target: css selector | () => Element | null, title, body (html), place: 'below'|'above'|'left'|'right'|'center',
//           start(): called when the step opens, done(): true once the person has done it (the tour then moves on),
//           hint: shown under a hands-on step, pad: spotlight padding }]
export class Tour {
  constructor(steps, { onEnd, label = 'Tour' } = {}) {
    this.steps = steps; this.onEnd = onEnd; this.label = label; this.i = -1;
  }
  start(at = 0) {
    this.spot = el('<div class="tour-spot" aria-hidden="true"></div>');
    this.card = el('<div class="tour-card" role="dialog" aria-live="polite"></div>');
    document.body.append(this.spot, this.card); document.body.classList.add('touring');
    this.timer = setInterval(() => this.tick(), 200);
    this.onResize = () => this.place(); addEventListener('resize', this.onResize);
    window.plumbTour = this; this.go(at); return this;
  }
  get step() { return this.steps[this.i]; }
  target() { const t = this.step?.target; if (!t) return null; const n = typeof t === 'function' ? t() : document.querySelector(t); return n && n.getClientRects().length ? n : null; }
  go(i) {
    if (i < 0) i = 0; if (i >= this.steps.length) { this.end(true); return; }
    this.i = i; this.passed = false; clearTimeout(this.advanceT);
    const s = this.step; try { s.start?.(); } catch (e) { /* the step still shows */ }
    const n = this.steps.length; const task = !!s.done;
    this.card.className = 'tour-card' + (task ? ' task' : '');
    this.card.innerHTML = `<div class="tour-top"><span class="tour-count">${esc(this.label)} · ${i + 1} of ${n}</span><button class="tour-x" data-skip title="End the tour" aria-label="End the tour">×</button></div>
      <h3>${esc(s.title)}</h3><div class="tour-body">${s.body || ''}</div>
      ${task ? `<div class="tour-task"><span class="tour-dot"></span><span>${esc(s.hint || 'Try it now; the tour moves on when you’re done.')}</span></div>` : ''}
      <div class="tour-nav"><button class="btn" data-back ${i === 0 ? 'hidden' : ''}>Back</button><span class="tour-dots">${this.steps.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'past' : ''}"></i>`).join('')}</span>
      <button class="btn ${task ? '' : 'primary'}" data-next>${i === n - 1 ? 'Finish' : task ? 'Skip step' : 'Next'}</button></div>`;
    this.card.querySelector('[data-skip]').onclick = () => this.end(false);
    this.card.querySelector('[data-back]').onclick = () => this.go(this.i - 1);
    this.card.querySelector('[data-next]').onclick = () => this.go(this.i + 1);
    stopKeys(this.card); this.place(); setTimeout(() => this.card?.querySelector(task ? '[data-next]' : '.btn.primary')?.focus({ preventScroll: true }), 30);
  }
  tick() {
    if (!this.card) return; this.place();
    const s = this.step; if (!s?.done || this.passed) return;
    let ok = false; try { ok = s.done(); } catch (e) { ok = false; }
    if (ok) { this.passed = true; this.card.classList.add('passed'); const t = this.card.querySelector('.tour-task span:last-child'); if (t) t.textContent = s.praise || 'Nice — that’s it.'; this.advanceT = setTimeout(() => this.go(this.i + 1), 1100); }
  }
  place() {
    if (!this.card) return; const s = this.step; const t = this.target(); const pad = s.pad ?? 6;
    const W = innerWidth, H = innerHeight; const cw = Math.min(330, W - 24); const ch = this.card.offsetHeight || 180;
    if (!t || s.place === 'center') {
      Object.assign(this.spot.style, { left: `${W / 2}px`, top: `${H / 2}px`, width: '0px', height: '0px' }); this.spot.classList.toggle('none', true);
      Object.assign(this.card.style, { left: `${(W - cw) / 2}px`, top: `${Math.max(12, (H - ch) / 2)}px`, width: `${cw}px` }); this.card.dataset.place = 'center'; return;
    }
    this.spot.classList.toggle('none', false);
    const r = t.getBoundingClientRect(); const R = { l: r.left - pad, t: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
    Object.assign(this.spot.style, { left: `${R.l}px`, top: `${R.t}px`, width: `${R.w}px`, height: `${R.h}px` });
    // the card goes on the side with room, preferring what the step asks for
    const big = R.w * R.h > W * H * 0.3; // a large target (the viewport): put the card inside it, in a corner
    let x, y, side = s.place || 'below';
    if (big) { x = R.l + R.w - cw - 16; y = R.t + 16; side = 'inside'; } else {
      const fits = { below: R.t + R.h + ch + 14 < H, above: R.t - ch - 14 > 0, right: R.l + R.w + cw + 14 < W, left: R.l - cw - 14 > 0 };
      if (!fits[side]) side = ['below', 'above', 'right', 'left'].find((k) => fits[k]) || 'below';
      if (side === 'below') { x = R.l + R.w / 2 - cw / 2; y = R.t + R.h + 12; } else if (side === 'above') { x = R.l + R.w / 2 - cw / 2; y = R.t - ch - 12; } else if (side === 'right') { x = R.l + R.w + 12; y = R.t + R.h / 2 - ch / 2; } else { x = R.l - cw - 12; y = R.t + R.h / 2 - ch / 2; }
    }
    x = Math.max(12, Math.min(W - cw - 12, x)); y = Math.max(12, Math.min(H - ch - 12, y));
    Object.assign(this.card.style, { left: `${x}px`, top: `${y}px`, width: `${cw}px` }); this.card.dataset.place = side;
  }
  end(finished) {
    clearInterval(this.timer); clearTimeout(this.advanceT); removeEventListener('resize', this.onResize);
    this.spot?.remove(); this.card?.remove(); this.spot = this.card = null; document.body.classList.remove('touring');
    if (window.plumbTour === this) window.plumbTour = null;
    this.onEnd?.(finished);
  }
}

// a short deck in a window: [{ art: svg/html, title, body }]; resolves 'tour' (asked for the tour) or 'skip'
export function slides(list, { finish = 'Take the tour', skip = 'Skip' } = {}) {
  return new Promise((resolve) => {
    const back = el(`<div class="modal-back slides-back"><div class="modal slides" role="dialog" aria-modal="true" aria-label="Welcome"></div></div>`);
    const m = back.querySelector('.slides'); let i = 0;
    const done = (how) => { back.remove(); resolve(how); };
    const draw = () => {
      const s = list[i]; const last = i === list.length - 1;
      m.innerHTML = `<div class="slide-art">${s.art || ''}</div><div class="slide-text"><h2>${esc(s.title)}</h2><p>${s.body}</p></div>
        <div class="slide-nav"><button class="btn" data-skip>${esc(skip)}</button><span class="tour-dots">${list.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'past' : ''}"></i>`).join('')}</span>
        <span><button class="btn" data-back ${i ? '' : 'hidden'}>Back</button> <button class="btn primary" data-next>${last ? esc(finish) : 'Next'}</button></span></div>`;
      m.querySelector('[data-skip]').onclick = () => done('skip');
      m.querySelector('[data-back]').onclick = () => { i--; draw(); };
      m.querySelector('[data-next]').onclick = () => { if (last) done('tour'); else { i++; draw(); } };
      setTimeout(() => m.querySelector('[data-next]').focus(), 20);
    };
    back.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'ArrowRight' && i < list.length - 1) { i++; draw(); } if (e.key === 'ArrowLeft' && i > 0) { i--; draw(); } if (e.key === 'Escape') done('skip'); });
    document.body.appendChild(back); draw();
  });
}

// a name, asked once before going in (it can't be dismissed without one); resolves the name
export function askName({ title = 'What’s your name?', body = '', value = '', button = 'Continue' } = {}) {
  return new Promise((resolve) => {
    const back = el(`<div class="modal-back name-back"><div class="modal name-ask" role="dialog" aria-modal="true">
      <h2>${esc(title)}</h2>${body ? `<p>${body}</p>` : ''}
      <form class="name-form"><input type="text" id="ask-name" maxlength="80" autocomplete="name" placeholder="Your name" value="${esc(value)}" required>
      <button class="btn primary" type="submit">${esc(button)}</button></form></div></div>`);
    const i = back.querySelector('#ask-name'); stopKeys(back);
    back.querySelector('form').onsubmit = (e) => { e.preventDefault(); const v = i.value.trim(); if (!v) { i.focus(); return; } back.remove(); resolve(v.slice(0, 80)); };
    document.body.appendChild(back); setTimeout(() => { i.focus(); i.select(); }, 30);
  });
}

// the tour moves on when the camera has moved from where it was when the step opened
export function cameraMoved(view, min = 0.02) {
  let p0 = null;
  return {
    start: () => { p0 = JSON.stringify(view.getPose()); },
    done: () => { const p = view.getPose(); if (!p0) return false; const a = JSON.parse(p0); const d = Math.hypot(...p.pos.map((v, k) => v - a.pos[k])) + Math.hypot(...p.q.map((v, k) => v - a.q[k])) * 100 + Math.abs((p.half || 0) - (a.half || 0)); return d > min * Math.max(1, Math.hypot(...a.pos)); },
  };
}
