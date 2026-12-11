/* Page runner: builds chapters/scenes, step lists, controls, autoplay, hash routing, test/screenshot modes. */
{
  const { Stage, makeElement, warnings, REDUCED_MOTION } = Animations;
  const chapters = Animations.chapters.filter(chapter => chapter.scenes.length);
  // Old anchor -> current anchor, inlined by build.py from renamed-anchors.json so that old links still work.
  const RENAMED_ANCHORS = /*RENAMED_ANCHORS*/ {};
  const ICON = {
    previous: '<path d="M14.5 5 7.5 12l7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    next: '<path d="m9.5 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    play: '<path d="M7.5 4.8v14.4L19 12z" fill="currentColor"/>',
    pause: '<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/>',
    replay: '<path d="M5 12a7 7 0 1 0 2.05-4.95M5 4.6v4.2h4.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;
  const main = document.getElementById('main'), tableOfContents = document.getElementById('table-of-contents');
  const allScenes = [];
  tableOfContents.innerHTML = chapters.map(chapter => `<a href="#${chapter.id}">${chapter.title}</a>`).join('');
  main.innerHTML = chapters.map(chapter => `
    <section class="chapter" id="${chapter.id}" aria-labelledby="${chapter.id}-heading"><div class="wrap"><h2 id="${chapter.id}-heading">${chapter.title}</h2>${chapter.lead ? `<p>${chapter.lead}</p>` : ''}</div></section>
    ${chapter.scenes.map(scene => `
    <section class="scene" id="${scene.id}" aria-labelledby="${scene.id}-heading"><div class="wrap">
      <h3 id="${scene.id}-heading">${scene.title}</h3>${scene.lead ? `<p class="lead">${scene.lead}</p>` : ''}
      <div class="scene-body">
        <div class="stage-column">
          <div class="stage"><svg class="schematic" viewBox="0 0 ${scene.width || 800} ${scene.height}" role="img" aria-label="${scene.alternativeText || scene.title}"></svg></div>
          <div class="controls">
            <button type="button" data-action="replay" aria-label="從頭播放">${icon('replay')}</button>
            <button type="button" data-action="previous" aria-label="上一步">${icon('previous')}</button>
            <button type="button" data-action="play" class="play-pause" aria-label="播放">${icon('play')}</button>
            <button type="button" data-action="next" aria-label="下一步">${icon('next')}</button>
            <span class="counter" aria-live="polite"></span>
            <span class="dots">${scene.steps.map(() => '<i></i>').join('')}</span>
          </div>
          ${scene.versions && scene.versions.length ? `<ul class="versions" aria-label="相關功能首發版本">${scene.versions.map(version => `<li>${version[0]} <b>${version[1]}</b>${version[2] ? ` ${version[2]}` : ''}</li>`).join('')}</ul>` : ''}
          ${scene.note ? `<p class="note">${scene.note}</p>` : ''}
        </div>
        <ol class="steps">${scene.steps.map((step, index) => `<li><button type="button" data-step-index="${index}"><b>${step.title}</b><span>${step.description}</span></button></li>`).join('')}</ol>
      </div>
    </div></section>`).join('')}`).join('');

  for (const chapter of chapters) for (const scene of chapter.scenes) {
    const section = document.getElementById(scene.id);
    Object.assign(scene, { section, svg: section.querySelector('svg'), listItems: [...section.querySelectorAll('.steps li')], dots: [...section.querySelectorAll('.dots i')], counter: section.querySelector('.counter'), playPauseButton: section.querySelector('.play-pause'), stepIndex: 0, playing: false, touched: false });
    allScenes.push(scene);
    section.querySelector('.controls').addEventListener('click', event => {
      const button = event.target.closest('button'); if (!button) return; scene.touched = true;
      const action = button.dataset.action;
      if (action === 'play') { scene.playing ? pause(scene) : play(scene); }
      else if (action === 'replay') { render(scene, 0, true); play(scene); }
      else if (action === 'previous') { pause(scene); if (scene.stepIndex > 0) render(scene, scene.stepIndex - 1, true); }
      else if (action === 'next') { pause(scene); if (scene.stepIndex < scene.steps.length - 1) render(scene, scene.stepIndex + 1, true); }
    });
    section.querySelector('.steps').addEventListener('click', event => { const button = event.target.closest('button'); if (!button) return; scene.touched = true; pause(scene); render(scene, +button.dataset.stepIndex, true); });
    section.addEventListener('keydown', event => {
      if (event.target.closest('input,textarea')) return;
      if (event.key === 'ArrowRight' && scene.stepIndex < scene.steps.length - 1) { pause(scene); render(scene, scene.stepIndex + 1, true); event.preventDefault(); }
      if (event.key === 'ArrowLeft' && scene.stepIndex > 0) { pause(scene); render(scene, scene.stepIndex - 1, true); event.preventDefault(); }
    });
  }

  function updateControls(scene) {
    scene.listItems.forEach((item, index) => { item.classList.toggle('on', index === scene.stepIndex); item.classList.toggle('done', index < scene.stepIndex); });
    scene.dots.forEach((dot, index) => dot.classList.toggle('on', index <= scene.stepIndex));
    scene.counter.textContent = `${scene.stepIndex + 1} / ${scene.steps.length}`;
    scene.playPauseButton.innerHTML = icon(scene.playing ? 'pause' : 'play');
    scene.playPauseButton.setAttribute('aria-label', scene.playing ? '暫停' : '播放');
  }
  function render(scene, stepIndex, animate) {
    if (scene.stage) scene.stage.kill();
    clearTimeout(scene.timer);
    if (scene.root) scene.root.remove();
    scene.root = makeElement('g', null, scene.svg);
    const stage = new Stage(scene.svg, scene.root, scene.width || 800, scene.height); scene.stage = stage;
    scene.svg.classList.add('instant'); stage.instant = true;
    scene.build(stage);
    for (let index = 0; index < stepIndex; index++) scene.steps[index].do && scene.steps[index].do(stage);
    scene.stepIndex = stepIndex; updateControls(scene);
    if (!animate || REDUCED_MOTION) { scene.steps[stepIndex].do && scene.steps[stepIndex].do(stage); scene.svg.getBoundingClientRect(); scene.svg.classList.remove('instant'); stage.instant = false; return; }
    scene.svg.getBoundingClientRect(); getComputedStyle(scene.root).opacity;
    scene.svg.classList.remove('instant'); stage.instant = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (scene.stage === stage && scene.steps[stepIndex].do) scene.steps[stepIndex].do(stage); }));
  }
  const dwell = step => (step.milliseconds || 1500) + Math.min(9000, Math.max(3000, (step.title + step.description).replace(/<[^>]+>/g, '').length * 62));
  function play(scene) {
    if (scene.stepIndex >= scene.steps.length - 1) render(scene, 0, true);
    scene.playing = true; updateControls(scene); tick(scene);
  }
  function tick(scene) {
    clearTimeout(scene.timer); if (!scene.playing) return;
    scene.timer = setTimeout(() => {
      if (!scene.playing) return;
      if (scene.stepIndex < scene.steps.length - 1) { render(scene, scene.stepIndex + 1, true); tick(scene); } else { scene.playing = false; updateControls(scene); }
    }, dwell(scene.steps[scene.stepIndex]));
  }
  function pause(scene) { scene.playing = false; clearTimeout(scene.timer); updateControls(scene); }

  const query = new URLSearchParams(location.search);
  if (query.get('test')) {
    const report = { errors: [], warnings: [], overflow: [], overlap: [] };
    for (const scene of allScenes) for (let stepIndex = 0; stepIndex < scene.steps.length; stepIndex++) {
      try { render(scene, stepIndex, false); } catch (error) { report.errors.push(`${scene.id}:${stepIndex} ${error.message}`); continue; }
      const box = scene.svg.getBoundingClientRect(), scale = box.width / (scene.width || 800);
      const visible = [...scene.svg.querySelectorAll('text')].filter(text => {
        if (!text.textContent.trim()) return false;
        for (let node = text; node && node !== scene.svg; node = node.parentNode) if (parseFloat(getComputedStyle(node).opacity) < 0.05) return false;
        return true;
      }).map(text => ({ text, rectangle: text.getBoundingClientRect() }));
      for (const { text, rectangle } of visible) if (rectangle.left < box.left - 1 || rectangle.right > box.right + 1 || rectangle.top < box.top - 1 || rectangle.bottom > box.bottom + 1) report.overflow.push(`${scene.id}:${stepIndex} "${text.textContent}"`);
      for (let first = 0; first < visible.length; first++) for (let second = first + 1; second < visible.length; second++) {
        const firstRectangle = visible[first].rectangle, secondRectangle = visible[second].rectangle, overlapWidth = Math.min(firstRectangle.right, secondRectangle.right) - Math.max(firstRectangle.left, secondRectangle.left), overlapHeight = Math.min(firstRectangle.bottom, secondRectangle.bottom) - Math.max(firstRectangle.top, secondRectangle.top);
        if (overlapWidth > 2 * scale && overlapHeight > 3 * scale) report.overlap.push(`${scene.id}:${stepIndex} "${visible[first].text.textContent}" x "${visible[second].text.textContent}"`);
      }
    }
    report.warnings = [...new Set(warnings)];
    const output = document.createElement('pre'); output.id = 'test-output'; output.textContent = JSON.stringify(report, null, 1); document.body.prepend(output);
  } else if (query.get('screenshot')) {
    const [sceneId, stepText] = query.get('screenshot').split(':');
    document.body.classList.add('screenshot');
    for (const scene of allScenes) if (scene.id !== sceneId) scene.section.style.display = 'none'; else render(scene, Math.min(+stepText || 0, scene.steps.length - 1), false);
    document.querySelectorAll('.chapter,.strip,.table-of-contents,footer').forEach(element => element.style.display = 'none');
  } else {
    for (const scene of allScenes) render(scene, 0, false);
    if (!REDUCED_MOTION && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const scene = allScenes.find(candidate => candidate.svg === entry.target); if (!scene) continue;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) { if (!scene.touched && !scene.seen) { scene.seen = true; play(scene); } }
          else if (scene.playing && entry.intersectionRatio < 0.2) pause(scene);
        }
      }, { threshold: [0, 0.2, 0.6] });
      for (const scene of allScenes) observer.observe(scene.svg);
    }
    const scrollToHash = () => {
      let id = location.hash.slice(1); if (!id) return;
      if (Object.hasOwn(RENAMED_ANCHORS, id)) { id = RENAMED_ANCHORS[id]; try { history.replaceState(null, '', '#' + id); } catch (error) { } }
      const element = document.getElementById(id); if (element) element.scrollIntoView();
    };
    addEventListener('hashchange', scrollToHash); scrollToHash();
  }
}
