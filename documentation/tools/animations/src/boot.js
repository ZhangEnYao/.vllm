/* Page runner: builds chapters/scenes, step lists, controls, autoplay, hash routing, test/shot modes. */
{
  const { Stage, mk, warns, RM } = VA;
  const chapters = VA.chapters.filter(c => c.scenes.length);
  const ICON = {
    prev: '<path d="M14.5 5 7.5 12l7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    next: '<path d="m9.5 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    play: '<path d="M7.5 4.8v14.4L19 12z" fill="currentColor"/>',
    pause: '<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/>',
    replay: '<path d="M5 12a7 7 0 1 0 2.05-4.95M5 4.6v4.2h4.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  const ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
  const main = document.getElementById('main'), toc = document.getElementById('toc');
  const all = [];
  toc.innerHTML = chapters.map(c => `<a href="#${c.id}">${c.title}</a>`).join('');
  main.innerHTML = chapters.map(c => `
    <section class="chap" id="${c.id}" aria-labelledby="${c.id}-h"><div class="wrap"><h2 id="${c.id}-h">${c.title}</h2>${c.lead ? `<p>${c.lead}</p>` : ''}</div></section>
    ${c.scenes.map(s => `
    <section class="scene" id="${s.id}" aria-labelledby="${s.id}-h"><div class="wrap">
      <h3 id="${s.id}-h">${s.title}</h3>${s.lead ? `<p class="lead">${s.lead}</p>` : ''}
      <div class="sb">
        <div class="stagecol">
          <div class="stage"><svg class="vx" viewBox="0 0 ${s.w || 800} ${s.h}" role="img" aria-label="${s.alt || s.title}"></svg></div>
          <div class="ctrl">
            <button type="button" data-a="replay" aria-label="從頭播放">${ico('replay')}</button>
            <button type="button" data-a="prev" aria-label="上一步">${ico('prev')}</button>
            <button type="button" data-a="play" class="pp" aria-label="播放">${ico('play')}</button>
            <button type="button" data-a="next" aria-label="下一步">${ico('next')}</button>
            <span class="cnt" aria-live="polite"></span>
            <span class="dots">${s.steps.map(() => '<i></i>').join('')}</span>
          </div>
          ${s.ver && s.ver.length ? `<ul class="vers" aria-label="相關功能首發版本">${s.ver.map(v => `<li>${v[0]} <b>${v[1]}</b>${v[2] ? ` ${v[2]}` : ''}</li>`).join('')}</ul>` : ''}
          ${s.note ? `<p class="note">${s.note}</p>` : ''}
        </div>
        <ol class="steps">${s.steps.map((st, i) => `<li><button type="button" data-k="${i}"><b>${st.t}</b><span>${st.d}</span></button></li>`).join('')}</ol>
      </div>
    </div></section>`).join('')}`).join('');

  for (const c of chapters) for (const s of c.scenes) {
    const sec = document.getElementById(s.id);
    Object.assign(s, { sec, svg: sec.querySelector('svg'), lis: [...sec.querySelectorAll('.steps li')], dots: [...sec.querySelectorAll('.dots i')], cnt: sec.querySelector('.cnt'), pp: sec.querySelector('.pp'), k: 0, playing: false, touched: false });
    all.push(s);
    sec.querySelector('.ctrl').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; s.touched = true;
      const a = b.dataset.a;
      if (a === 'play') { s.playing ? pause(s) : play(s); }
      else if (a === 'replay') { render(s, 0, true); play(s); }
      else if (a === 'prev') { pause(s); if (s.k > 0) render(s, s.k - 1, true); }
      else if (a === 'next') { pause(s); if (s.k < s.steps.length - 1) render(s, s.k + 1, true); }
    });
    sec.querySelector('.steps').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; s.touched = true; pause(s); render(s, +b.dataset.k, true); });
    sec.addEventListener('keydown', e => {
      if (e.target.closest('input,textarea')) return;
      if (e.key === 'ArrowRight' && s.k < s.steps.length - 1) { pause(s); render(s, s.k + 1, true); e.preventDefault(); }
      if (e.key === 'ArrowLeft' && s.k > 0) { pause(s); render(s, s.k - 1, true); e.preventDefault(); }
    });
  }

  function ui(s) {
    s.lis.forEach((li, i) => { li.classList.toggle('on', i === s.k); li.classList.toggle('done', i < s.k); });
    s.dots.forEach((d, i) => d.classList.toggle('on', i <= s.k));
    s.cnt.textContent = `${s.k + 1} / ${s.steps.length}`;
    s.pp.innerHTML = ico(s.playing ? 'pause' : 'play');
    s.pp.setAttribute('aria-label', s.playing ? '暫停' : '播放');
  }
  function render(s, k, animate) {
    if (s.S) s.S.kill();
    clearTimeout(s.timer);
    if (s.root) s.root.remove();
    s.root = mk('g', null, s.svg);
    const S = new Stage(s.svg, s.root, s.w || 800, s.h); s.S = S;
    s.svg.classList.add('instant'); S.instant = true;
    s.build(S);
    for (let i = 0; i < k; i++) s.steps[i].do && s.steps[i].do(S);
    s.k = k; ui(s);
    if (!animate || RM) { s.steps[k].do && s.steps[k].do(S); s.svg.getBoundingClientRect(); s.svg.classList.remove('instant'); S.instant = false; return; }
    s.svg.getBoundingClientRect(); getComputedStyle(s.root).opacity;
    s.svg.classList.remove('instant'); S.instant = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (s.S === S && s.steps[k].do) s.steps[k].do(S); }));
  }
  const dwell = st => (st.ms || 1500) + Math.min(9000, Math.max(3000, (st.t + st.d).replace(/<[^>]+>/g, '').length * 62));
  function play(s) {
    if (s.k >= s.steps.length - 1) render(s, 0, true);
    s.playing = true; ui(s); tick(s);
  }
  function tick(s) {
    clearTimeout(s.timer); if (!s.playing) return;
    s.timer = setTimeout(() => {
      if (!s.playing) return;
      if (s.k < s.steps.length - 1) { render(s, s.k + 1, true); tick(s); } else { s.playing = false; ui(s); }
    }, dwell(s.steps[s.k]));
  }
  function pause(s) { s.playing = false; clearTimeout(s.timer); ui(s); }

  const qs = new URLSearchParams(location.search);
  if (qs.get('test')) {
    const out = { errors: [], warns: [], overflow: [], overlap: [] };
    for (const s of all) for (let k = 0; k < s.steps.length; k++) {
      try { render(s, k, false); } catch (e) { out.errors.push(`${s.id}:${k} ${e.message}`); continue; }
      const box = s.svg.getBoundingClientRect(), sx = box.width / (s.w || 800);
      const vis = [...s.svg.querySelectorAll('text')].filter(t => {
        if (!t.textContent.trim()) return false;
        for (let p = t; p && p !== s.svg; p = p.parentNode) if (parseFloat(getComputedStyle(p).opacity) < 0.05) return false;
        return true;
      }).map(t => ({ t, r: t.getBoundingClientRect() }));
      for (const { t, r } of vis) if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1) out.overflow.push(`${s.id}:${k} "${t.textContent}"`);
      for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
        const a = vis[i].r, b = vis[j].r, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 2 * sx && h > 3 * sx) out.overlap.push(`${s.id}:${k} "${vis[i].t.textContent}" x "${vis[j].t.textContent}"`);
      }
    }
    out.warns = [...new Set(warns)];
    const pre = document.createElement('pre'); pre.id = 'testout'; pre.textContent = JSON.stringify(out, null, 1); document.body.prepend(pre);
  } else if (qs.get('shot')) {
    const [id, k] = qs.get('shot').split(':');
    document.body.classList.add('shot');
    for (const s of all) if (s.id !== id) s.sec.style.display = 'none'; else render(s, Math.min(+k || 0, s.steps.length - 1), false);
    document.querySelectorAll('.chap,.strip,.toc,footer').forEach(e => e.style.display = 'none');
  } else {
    for (const s of all) render(s, 0, false);
    if (!RM && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => {
        for (const en of es) {
          const s = all.find(x => x.svg === en.target); if (!s) continue;
          if (en.isIntersecting && en.intersectionRatio >= 0.6) { if (!s.touched && !s.seen) { s.seen = true; play(s); } }
          else if (s.playing && en.intersectionRatio < 0.2) pause(s);
        }
      }, { threshold: [0, 0.2, 0.6] });
      for (const s of all) io.observe(s.svg);
    }
    const go = () => { const id = location.hash.slice(1); if (!id) return; const el = document.getElementById(id); if (el) el.scrollIntoView(); };
    addEventListener('hashchange', go); go();
  }
}
