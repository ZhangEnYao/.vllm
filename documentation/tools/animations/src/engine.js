/* Scene engine: chapters -> scenes -> cumulative steps rendered into an SVG schematic. */
const Animations = (() => {
  const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
  const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const chapters = [];
  const warnings = [];
  function chapter(id, title, lead) { chapters.push({ id, title, lead, scenes: [] }); }
  function add(definition) { const owner = chapters.find(candidate => candidate.id === definition.chapter) || chapters[chapters.length - 1]; definition.chapterObject = owner; owner.scenes.push(definition); }
  function makeElement(tag, attributes, parent) {
    const element = document.createElementNS(SVG_NAMESPACE, tag);
    if (attributes) for (const name in attributes) { const value = attributes[name]; if (value != null && value !== false) element.setAttribute(name, value); }
    if (parent) parent.appendChild(element);
    return element;
  }
  function measure(text, size) {
    let width = 0;
    for (const character of String(text)) {
      const codePoint = character.codePointAt(0);
      width += codePoint > 0x2e80 ? 1 : /[A-Z0-9_]/.test(character) ? 0.64 : character === ' ' ? 0.3 : 0.56;
    }
    return width * size;
  }
  function setText(textElement, text, lineHeight) {
    textElement.textContent = '';
    const lines = String(text).split('\n');
    if (lines.length === 1) { textElement.textContent = lines[0]; return; }
    const x = textElement.getAttribute('x') || 0;
    lines.forEach((line, index) => { const span = makeElement('tspan', { x, dy: index === 0 ? -(lines.length - 1) / 2 * lineHeight : lineHeight }, textElement); span.textContent = line; });
  }
  const longestSegmentMiddle = points => {
    let bestLength = 0, bestIndex = 0;
    for (let index = 1; index < points.length; index++) { const length = Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]); if (length > bestLength) { bestLength = length; bestIndex = index; } }
    return [(points[bestIndex][0] + points[bestIndex - 1][0]) / 2, (points[bestIndex][1] + points[bestIndex - 1][1]) / 2];
  };
  const ARROWHEAD = { '': 'url(#arrowhead)', on: 'url(#arrowhead-on)', hot: 'url(#arrowhead-hot)', success: 'url(#arrowhead-success)' };

  class Stage {
    constructor(svg, root, width, height) { this.svg = svg; this.root = root; this.width = width; this.height = height; this.elements = {}; this.instant = true; this.timers = []; this.animations = []; this.highlighted = new Set(); }
    resolve(target) { return typeof target === 'string' ? this.elements[target] : target; }
    _parentOf(options) { return options && options.parent ? this.resolve(options.parent) : this.root; }
    _register(id, element) { if (id) { if (this.elements[id]) warnings.push('duplicate id ' + id); this.elements[id] = element; } return element; }
    _place(element, x, y) { element._x = x; element._y = y; element.style.transform = `translate(${x}px,${y}px)`; }
    group(id, x = 0, y = 0, options = {}) { const group = makeElement('g', { class: 'animated' }, this._parentOf(options)); this._place(group, x, y); if (options.opacity != null) group.style.opacity = options.opacity; return this._register(id, group); }
    zone(id, x, y, width, height, label, className = 'zone-blue', options = {}) {
      const group = makeElement('g', { class: 'zone animated ' + className }, this._parentOf(options)); this._place(group, x, y);
      makeElement('rect', { width: width, height: height, rx: options.rx ?? 10 }, group);
      if (label) {
        const textElement = makeElement('text', { x: options.labelX ?? 12, y: options.labelY ?? 16, 'text-anchor': options.anchor || 'start', class: 'text-bold ' + (options.labelClass || 'text-muted') }, group);
        textElement.style.fontSize = (options.size || 13) + 'px'; setText(textElement, label, 16); group.textElement = textElement;
      }
      if (options.opacity != null) group.style.opacity = options.opacity;
      return this._register(id, group);
    }
    box(id, x, y, width, height, label, options = {}) {
      const group = makeElement('g', { class: 'box animated ' + (options.variant || 'neutral') + (options.className ? ' ' + options.className : '') }, this._parentOf(options));
      this._place(group, x, y); group._width = width; group._height = height;
      if (options.color) group.style.setProperty('--color', `var(--${options.color})`);
      if (options.circle) makeElement('circle', { cx: width / 2, cy: height / 2, r: Math.min(width, height) / 2 }, group);
      else makeElement('rect', { width: width, height: height, rx: options.rx ?? 6 }, group);
      const textElement = makeElement('text', { x: options.textX ?? width / 2, y: options.textY ?? height / 2, 'text-anchor': options.anchor || 'middle', class: options.textClass || '' }, group);
      if (options.size) textElement.style.fontSize = options.size + 'px';
      setText(textElement, label ?? '', options.lineHeight || (options.size || 14) * 1.25);
      group.textElement = textElement;
      if (options.opacity != null) group.style.opacity = options.opacity;
      return this._register(id, group);
    }
    chip(id, x, y, label, options = {}) {
      const size = options.size || 12.5, width = options.width || Math.max(26, measure(label, size) + 18), height = options.height || 24;
      const group = this.box(id, 0, 0, width, height, label, { variant: options.variant || 'solid', color: options.color || 'cobalt', size, rx: options.rx ?? height / 2, parent: options.parent, textClass: 'text-bold', opacity: options.opacity });
      group._centered = true; group._offsetX = width / 2; group._offsetY = height / 2; group._fixedWidth = !!options.width; this._place(group, x - width / 2, y - height / 2);
      return group;
    }
    text(id, x, y, content, options = {}) {
      const group = makeElement('g', { class: 'animated' }, this._parentOf(options)); this._place(group, x, y);
      const textElement = makeElement('text', { x: 0, y: 0, 'text-anchor': options.anchor || 'start', class: (options.className || '') + (options.halo ? ' halo' : '') }, group);
      if (options.size) textElement.style.fontSize = options.size + 'px';
      if (options.color) textElement.style.fill = `var(--${options.color})`;
      setText(textElement, content, options.lineHeight || (options.size || 14) * 1.3); group.textElement = textElement;
      if (options.opacity != null) group.style.opacity = options.opacity;
      return this._register(id, group);
    }
    arrow(id, points, options = {}) {
      const pathData = 'M' + points.map(point => point.join(',')).join(' L');
      const path = makeElement('path', { d: pathData, class: 'arrow' + (options.className ? ' ' + options.className : ''), 'marker-end': options.head === false ? null : ARROWHEAD[''] }, this._parentOf(options));
      path._hasHead = options.head !== false;
      if (options.opacity != null) path.style.opacity = options.opacity;
      this._register(id, path);
      if (options.label) {
        const [labelX, labelY] = options.at || longestSegmentMiddle(points);
        this.text(id + 'Label', labelX, labelY, options.label, { anchor: options.anchor || 'middle', size: options.size || 12, className: 'text-muted', halo: true, opacity: options.opacity, parent: options.parent });
        path._labelId = id + 'Label';
      }
      return path;
    }
    bar(id, x, y, width, height, options = {}) {
      const group = makeElement('g', { class: 'bar animated' }, this._parentOf(options)); this._place(group, x, y);
      if (options.track !== false) makeElement('rect', { class: 'track', width: width, height: height, rx: options.rx ?? 3 }, group);
      const fillRectangle = makeElement('rect', { class: 'fill', width: width, height: height, rx: options.rx ?? 3 }, group);
      fillRectangle.style.fill = `var(--${options.color || 'cobalt'})`; fillRectangle.style.transform = `scaleX(${options.fraction ?? 0})`; group.fillRectangle = fillRectangle;
      if (options.opacity != null) group.style.opacity = options.opacity;
      return this._register(id, group);
    }
    // ---- state setters (instant while replaying earlier steps, animated for the current step) ----
    each(target, callback) { (Array.isArray(target) ? target : [target]).forEach(item => { const element = this.resolve(item); if (element) callback(element); else warnings.push('missing ' + item); }); }
    show(target, visible = true) { this.each(target, element => { const opacity = visible === true ? 1 : visible === false ? 0 : visible; element.style.opacity = opacity; if (element._labelId) this.elements[element._labelId].style.opacity = opacity; }); }
    hide(target) { this.show(target, false); }
    dim(target, dimmed = true) { this.show(target, dimmed ? 0.25 : 1); }
    at(target, x, y) { this.each(target, element => this._place(element, element._centered ? x - element._offsetX : x, element._centered ? y - element._offsetY : y)); }
    shift(target, deltaX, deltaY) { this.each(target, element => this._place(element, element._x + deltaX, element._y + deltaY)); }
    color(target, color) { this.each(target, element => element.style.setProperty('--color', `var(--${color})`)); }
    variant(target, variant) { this.each(target, element => { element.classList.remove('neutral', 'tint', 'solid', 'ghost'); element.classList.add(variant); }); }
    paint(target, variant, color) { this.variant(target, variant); if (color) this.color(target, color); }
    on(target, state = true) {
      this.each(target, element => {
        if (element.tagName === 'path') {
          const className = state === true ? 'on' : state || '';
          element.classList.remove('on', 'hot', 'success'); if (className) element.classList.add(className);
          if (element._hasHead) element.setAttribute('marker-end', ARROWHEAD[className] || ARROWHEAD['']);
        } else element.classList.toggle('highlighted', !!state);
      });
    }
    highlight(list) { for (const element of this.highlighted) element.classList.remove('highlighted'); this.highlighted.clear(); this.each(list || [], element => { element.classList.add('highlighted'); this.highlighted.add(element); }); }
    label(target, text) {
      this.each(target, element => {
        const textElement = element.textElement || element; const fontSize = parseFloat(textElement.style.fontSize) || 14; setText(textElement, text, fontSize * 1.25);
        if (element._centered && !element._fixedWidth) {
          const rectangle = element.querySelector('rect'), width = Math.max(26, measure(text, fontSize) + 18), centerX = element._x + element._offsetX;
          rectangle.setAttribute('width', width); textElement.setAttribute('x', width / 2); element._offsetX = width / 2; this._place(element, centerX - width / 2, element._y);
        }
      });
    }
    fill(target, fraction) { this.each(target, element => { element.fillRectangle.style.transform = `scaleX(${fraction})`; }); }
    barColor(target, color) { this.each(target, element => { element.fillRectangle.style.fill = `var(--${color})`; }); }
    move(target, points, duration = 1000, delay = 0) {
      this.each(target, element => {
        const offsetPoints = points.map(point => element._centered ? [point[0] - element._offsetX, point[1] - element._offsetY] : point), last = offsetPoints[offsetPoints.length - 1];
        if (this.instant || REDUCED_MOTION) { this._place(element, last[0], last[1]); return; }
        const path = [[element._x, element._y], ...offsetPoints]; let total = 0; const distances = [0];
        for (let index = 1; index < path.length; index++) { total += Math.hypot(path[index][0] - path[index - 1][0], path[index][1] - path[index - 1][1]); distances.push(total); }
        const frames = path.map((point, index) => ({ transform: `translate(${point[0]}px,${point[1]}px)`, offset: total ? distances[index] / total : index / (path.length - 1) }));
        element.style.transition = 'opacity .5s ease'; this._place(element, last[0], last[1]);
        const animation = element.animate(frames, { duration: duration, delay, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'backwards' });
        this.animations.push(animation); animation.onfinish = () => { element.style.transition = ''; };
      });
    }
    ping(target, color = 'cobalt', delay = 0) {
      if (this.instant || REDUCED_MOTION) return;
      this.each(target, element => {
        if (element._width == null) return;
        const ring = makeElement('rect', { x: element._x, y: element._y, width: element._width, height: element._height, rx: 8, class: 'ping' }, this.root);
        ring.style.fill = 'none'; ring.style.stroke = `var(--${color})`; ring.style.strokeWidth = 3; ring.style.opacity = 0;
        const animation = ring.animate([{ transform: 'scale(1)', opacity: 0.9 }, { transform: 'scale(1.16)', opacity: 0 }], { duration: 900, delay, easing: 'ease-out' });
        this.animations.push(animation); animation.onfinish = () => ring.remove();
      });
    }
    flow(target, milliseconds = 2600) { if (this.instant || REDUCED_MOTION) return; this.each(target, element => { element.classList.add('flow'); this.after(milliseconds, () => element.classList.remove('flow')); }); }
    after(milliseconds, callback) { if (this.instant || REDUCED_MOTION) { callback(); return; } this.timers.push(setTimeout(() => { try { callback(); } catch (error) { console.error(error); } }, milliseconds)); }
    kill() { this.timers.forEach(clearTimeout); this.timers = []; this.animations.forEach(animation => { try { animation.cancel(); } catch (error) { } }); this.animations = []; }
  }
  return { chapter, add, chapters, Stage, makeElement, warnings, REDUCED_MOTION, measure };
})();
