/* Scene engine: chapters -> scenes -> cumulative steps rendered into an SVG schematic. */
const VA = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const chapters = [];
  const warns = [];
  function chapter(id, title, lead) { chapters.push({ id, title, lead, scenes: [] }); }
  function add(def) { const ch = chapters.find(c => c.id === def.ch) || chapters[chapters.length - 1]; def.chObj = ch; ch.scenes.push(def); }
  function mk(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) { const v = attrs[k]; if (v != null && v !== false) e.setAttribute(k, v); }
    if (parent) parent.appendChild(e);
    return e;
  }
  function measure(s, size) {
    let w = 0;
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      w += c > 0x2e80 ? 1 : /[A-Z0-9_]/.test(ch) ? 0.64 : ch === ' ' ? 0.3 : 0.56;
    }
    return w * size;
  }
  function setText(t, str, lh) {
    t.textContent = '';
    const lines = String(str).split('\n');
    if (lines.length === 1) { t.textContent = lines[0]; return; }
    const x = t.getAttribute('x') || 0;
    lines.forEach((ln, i) => { const s = mk('tspan', { x, dy: i === 0 ? -(lines.length - 1) / 2 * lh : lh }, t); s.textContent = ln; });
  }
  const mid = pts => {
    let best = 0, bi = 0;
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (d > best) { best = d; bi = i; } }
    return [(pts[bi][0] + pts[bi - 1][0]) / 2, (pts[bi][1] + pts[bi - 1][1]) / 2];
  };
  const HEAD = { '': 'url(#vxah)', on: 'url(#vxahOn)', hot: 'url(#vxahHot)', ok: 'url(#vxahOk)' };

  class Stage {
    constructor(svg, root, W, H) { this.svg = svg; this.root = root; this.W = W; this.H = H; this.el = {}; this.instant = true; this.timers = []; this.anims = []; this.hls = new Set(); }
    $(x) { return typeof x === 'string' ? this.el[x] : x; }
    _p(o) { return o && o.parent ? this.$(o.parent) : this.root; }
    _reg(id, e) { if (id) { if (this.el[id]) warns.push('duplicate id ' + id); this.el[id] = e; } return e; }
    _xy(e, x, y) { e._x = x; e._y = y; e.style.transform = `translate(${x}px,${y}px)`; }
    group(id, x = 0, y = 0, o = {}) { const g = mk('g', { class: 'tw' }, this._p(o)); this._xy(g, x, y); if (o.op != null) g.style.opacity = o.op; return this._reg(id, g); }
    zone(id, x, y, w, h, label, cls = 'zA', o = {}) {
      const g = mk('g', { class: 'zone tw ' + cls }, this._p(o)); this._xy(g, x, y);
      mk('rect', { width: w, height: h, rx: o.rx ?? 10 }, g);
      if (label) {
        const t = mk('text', { x: o.lx ?? 12, y: o.ly ?? 16, 'text-anchor': o.anchor || 'start', class: 't-b ' + (o.lcls || 't-mute') }, g);
        t.style.fontSize = (o.size || 13) + 'px'; setText(t, label, 16); g.txt = t;
      }
      if (o.op != null) g.style.opacity = o.op;
      return this._reg(id, g);
    }
    box(id, x, y, w, h, label, o = {}) {
      const g = mk('g', { class: 'b tw ' + (o.v || 'n') + (o.cls ? ' ' + o.cls : '') }, this._p(o));
      this._xy(g, x, y); g._w = w; g._h = h;
      if (o.c) g.style.setProperty('--c', `var(--${o.c})`);
      if (o.circle) mk('circle', { cx: w / 2, cy: h / 2, r: Math.min(w, h) / 2 }, g);
      else mk('rect', { width: w, height: h, rx: o.rx ?? 6 }, g);
      const t = mk('text', { x: o.tx ?? w / 2, y: o.ty ?? h / 2, 'text-anchor': o.anchor || 'middle', class: o.tcls || '' }, g);
      if (o.size) t.style.fontSize = o.size + 'px';
      setText(t, label ?? '', o.lh || (o.size || 14) * 1.25);
      g.txt = t;
      if (o.op != null) g.style.opacity = o.op;
      return this._reg(id, g);
    }
    chip(id, x, y, label, o = {}) {
      const size = o.size || 12.5, w = o.w || Math.max(26, measure(label, size) + 18), h = o.h || 24;
      const g = this.box(id, 0, 0, w, h, label, { v: o.v || 's', c: o.c || 'cob', size, rx: o.rx ?? h / 2, parent: o.parent, tcls: 't-b', op: o.op });
      g._cx = true; g._ox = w / 2; g._oy = h / 2; g._fixw = !!o.w; this._xy(g, x - w / 2, y - h / 2);
      return g;
    }
    text(id, x, y, str, o = {}) {
      const g = mk('g', { class: 'tw' }, this._p(o)); this._xy(g, x, y);
      const t = mk('text', { x: 0, y: 0, 'text-anchor': o.anchor || 'start', class: (o.cls || '') + (o.halo ? ' lbl' : '') }, g);
      if (o.size) t.style.fontSize = o.size + 'px';
      if (o.c) t.style.fill = `var(--${o.c})`;
      setText(t, str, o.lh || (o.size || 14) * 1.3); g.txt = t;
      if (o.op != null) g.style.opacity = o.op;
      return this._reg(id, g);
    }
    arrow(id, pts, o = {}) {
      const d = 'M' + pts.map(p => p.join(',')).join(' L');
      const p = mk('path', { d, class: 'ar' + (o.cls ? ' ' + o.cls : ''), 'marker-end': o.head === false ? null : HEAD[''] }, this._p(o));
      p._head = o.head !== false;
      if (o.op != null) p.style.opacity = o.op;
      this._reg(id, p);
      if (o.label) {
        const [lx, ly] = o.at || mid(pts);
        this.text(id + '_l', lx, ly, o.label, { anchor: o.anchor || 'middle', size: o.size || 12, cls: 't-mute', halo: true, op: o.op, parent: o.parent });
        p._lbl = id + '_l';
      }
      return p;
    }
    bar(id, x, y, w, h, o = {}) {
      const g = mk('g', { class: 'bar tw' }, this._p(o)); this._xy(g, x, y);
      if (o.track !== false) mk('rect', { class: 'tr', width: w, height: h, rx: o.rx ?? 3 }, g);
      const f = mk('rect', { class: 'fl', width: w, height: h, rx: o.rx ?? 3 }, g);
      f.style.fill = `var(--${o.c || 'cob'})`; f.style.transform = `scaleX(${o.f ?? 0})`; g.fl = f;
      if (o.op != null) g.style.opacity = o.op;
      return this._reg(id, g);
    }
    // ---- state setters (instant while replaying earlier steps, animated for the current step) ----
    each(x, fn) { (Array.isArray(x) ? x : [x]).forEach(i => { const e = this.$(i); if (e) fn(e); else warns.push('missing ' + i); }); }
    show(x, on = true) { this.each(x, e => { const v = on === true ? 1 : on === false ? 0 : on; e.style.opacity = v; if (e._lbl) this.el[e._lbl].style.opacity = v; }); }
    hide(x) { this.show(x, false); }
    dim(x, on = true) { this.show(x, on ? 0.25 : 1); }
    at(x, px, py) { this.each(x, e => this._xy(e, e._cx ? px - e._ox : px, e._cx ? py - e._oy : py)); }
    shift(x, dx, dy) { this.each(x, e => this._xy(e, e._x + dx, e._y + dy)); }
    color(x, c) { this.each(x, e => e.style.setProperty('--c', `var(--${c})`)); }
    v(x, variant) { this.each(x, e => { e.classList.remove('n', 't', 's', 'g'); e.classList.add(variant); }); }
    paint(x, variant, c) { this.v(x, variant); if (c) this.color(x, c); }
    on(x, state = true) {
      this.each(x, e => {
        if (e.tagName === 'path') {
          const s = state === true ? 'on' : state || '';
          e.classList.remove('on', 'hot', 'ok'); if (s) e.classList.add(s);
          if (e._head) e.setAttribute('marker-end', HEAD[s] || HEAD['']);
        } else e.classList.toggle('hl', !!state);
      });
    }
    hl(list) { for (const e of this.hls) e.classList.remove('hl'); this.hls.clear(); this.each(list || [], e => { e.classList.add('hl'); this.hls.add(e); }); }
    label(x, str) {
      this.each(x, e => {
        const t = e.txt || e; const fs = parseFloat(t.style.fontSize) || 14; setText(t, str, fs * 1.25);
        if (e._cx && !e._fixw) {
          const r = e.querySelector('rect'), w = Math.max(26, measure(str, fs) + 18), cx = e._x + e._ox;
          r.setAttribute('width', w); t.setAttribute('x', w / 2); e._ox = w / 2; this._xy(e, cx - w / 2, e._y);
        }
      });
    }
    fill(x, f) { this.each(x, e => { e.fl.style.transform = `scaleX(${f})`; }); }
    barc(x, c) { this.each(x, e => { e.fl.style.fill = `var(--${c})`; }); }
    move(x, pts, dur = 1000, delay = 0) {
      this.each(x, e => {
        const P = pts.map(p => e._cx ? [p[0] - e._ox, p[1] - e._oy] : p), last = P[P.length - 1];
        if (this.instant || RM) { this._xy(e, last[0], last[1]); return; }
        const all = [[e._x, e._y], ...P]; let tot = 0; const ds = [0];
        for (let i = 1; i < all.length; i++) { tot += Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]); ds.push(tot); }
        const frames = all.map((p, i) => ({ transform: `translate(${p[0]}px,${p[1]}px)`, offset: tot ? ds[i] / tot : i / (all.length - 1) }));
        e.style.transition = 'opacity .5s ease'; this._xy(e, last[0], last[1]);
        const an = e.animate(frames, { duration: dur, delay, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'backwards' });
        this.anims.push(an); an.onfinish = () => { e.style.transition = ''; };
      });
    }
    ping(x, c = 'cob', delay = 0) {
      if (this.instant || RM) return;
      this.each(x, e => {
        if (e._w == null) return;
        const r = mk('rect', { x: e._x, y: e._y, width: e._w, height: e._h, rx: 8, class: 'pz' }, this.root);
        r.style.fill = 'none'; r.style.stroke = `var(--${c})`; r.style.strokeWidth = 3; r.style.opacity = 0;
        const an = r.animate([{ transform: 'scale(1)', opacity: 0.9 }, { transform: 'scale(1.16)', opacity: 0 }], { duration: 900, delay, easing: 'ease-out' });
        this.anims.push(an); an.onfinish = () => r.remove();
      });
    }
    flow(x, ms = 2600) { if (this.instant || RM) return; this.each(x, e => { e.classList.add('flow'); this.after(ms, () => e.classList.remove('flow')); }); }
    after(ms, fn) { if (this.instant || RM) { fn(); return; } this.timers.push(setTimeout(() => { try { fn(); } catch (err) { console.error(err); } }, ms)); }
    kill() { this.timers.forEach(clearTimeout); this.timers = []; this.anims.forEach(a => { try { a.cancel(); } catch (e) { } }); this.anims = []; }
  }
  return { chapter, add, chapters, Stage, mk, warns, RM, measure };
})();
