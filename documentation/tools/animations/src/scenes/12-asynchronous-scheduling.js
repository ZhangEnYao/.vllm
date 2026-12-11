{
  const tx = t => 150 + t * 40;
  // [id, lane, t0, t1, label, kind]
  const SYNC = [
    ['sS1', 'c', 0, 1, '排1', 'cpu'], ['sU1', 'c', 4, 5, '更新1', 'cpu'], ['sS2', 'c', 5, 6, '排2', 'cpu'],
    ['sU2', 'c', 9, 10, '更新2', 'cpu'], ['sS3', 'c', 10, 11, '排3', 'cpu'], ['sU3', 'c', 14, 15, '更新3', 'cpu'],
    ['sI0', 'g', 0, 1, '閒置', 'idle'], ['sG1', 'g', 1, 4, 'forward 1', 'gpu'], ['sI1', 'g', 4, 6, '閒置', 'idle'],
    ['sG2', 'g', 6, 9, 'forward 2', 'gpu'], ['sI2', 'g', 9, 11, '閒置', 'idle'], ['sG3', 'g', 11, 14, 'forward 3', 'gpu'],
    ['sI3', 'g', 14, 15, '閒置', 'idle']
  ];
  const ASYNC = [
    ['aS1', 'c', 0, 1, '排1', 'cpu'], ['aS2', 'c', 1, 2, '排2', 'cpu'], ['aU1', 'c', 4, 5, '更新1', 'cpu'], ['aS3', 'c', 5, 6, '排3', 'cpu'],
    ['aU2', 'c', 7, 8, '更新2', 'cpu'], ['aS4', 'c', 8, 9, '排4', 'cpu'], ['aU3', 'c', 10, 11, '更新3', 'cpu'], ['aS5', 'c', 11, 12, '排5', 'cpu'],
    ['aU4', 'c', 13, 14, '更新4', 'cpu'], ['aS6', 'c', 14, 15, '排6', 'cpu'],
    ['aI0', 'g', 0, 1, '閒置', 'idle'], ['aG1', 'g', 1, 4, 'forward 1', 'gpu'], ['aG2', 'g', 4, 7, 'forward 2', 'gpu'],
    ['aG3', 'g', 7, 10, 'forward 3', 'gpu'], ['aG4', 'g', 10, 13, 'forward 4', 'gpu'], ['aG5', 'g', 13, 15, 'forward 5', 'gpu']
  ];
  const LANE = { s: { c: 70, g: 114 }, a: { c: 250, g: 294 } };
  function blocks(S, list, panel) {
    for (const [id, lane, t0, t1, label, kind] of list) {
      const o = kind === 'cpu' ? { v: 't', c: 'r2', size: 12 } : kind === 'gpu' ? { v: 's', c: 'cob', size: 12.5 } : { v: 'g', size: 12 };
      const b = S.box(id, tx(t0) + 1, LANE[panel][lane], (t1 - t0) * 40 - 2, 30, label, o);
      if (kind === 'idle') b.txt.style.fill = 'var(--hot)';
    }
  }
  function playhead(S, id, y0, y1) {
    const g = S.group(id, 150, 0, { op: 0 });
    const l = VA.mk('line', { x1: 0, y1: y0, x2: 0, y2: y1 }, g);
    l.style.stroke = 'var(--cob)'; l.style.strokeWidth = 2.5;
  }
  function sweep(S, id, pings) {
    S.show(id); S.move(id, [[750, 0]], 3000);
    for (const [t, el, how] of pings) S.after(t * 200, () => how(el));
    S.after(3100, () => S.hide(id));
  }
  VA.add({
    ch: 'ch-arch', id: 'async', h: 396,
    title: 'Async scheduling：CPU 排下一步、GPU 跑這一步',
    lead: '同樣 15 格時間（示意），比較關閉與開啟 async scheduling 時 EngineCore（CPU）與 worker（GPU）的時間線。橘色是 CPU 排程與處理輸出，藍色是 GPU 跑 forward 與 sampling。',
    alt: '上下兩條時間線：同步模式的 GPU 每步之間都有閒置空檔，async scheduling 讓 CPU 在 GPU 跑第 N 步時先排第 N+1 步，GPU 連續忙碌',
    ver: [['Async scheduling', 'v0.10.0', '，v0.14.0 起預設'], ['async_scheduling_depth 可調', 'v0.35.0'], ['MRV2 成為唯一 GPU runner', 'v0.34.0']],
    build(S) {
      S.zone('p1', 10, 10, 780, 165, '關閉 async scheduling（同步）', 'zN', { ly: 20, lcls: 't-b' });
      S.zone('p2', 10, 190, 780, 165, 'Async scheduling（v0.14.0 起預設）', 'zN', { ly: 20, lcls: 't-b' });
      for (const [p, y] of [['s', 0], ['a', 180]]) {
        S.text(p + 'lc', 24, 85 + y, 'CPU：EngineCore', { size: 12, cls: 't-mute' });
        S.text(p + 'lg', 24, 129 + y, 'GPU：worker', { size: 12, cls: 't-mute' });
      }
      blocks(S, SYNC, 's'); blocks(S, ASYNC, 'a');
      S.text('p1r', 776, 30, '15 格完成 3 步', { anchor: 'end', size: 13, cls: 't-k', op: 0 });
      S.text('p2r', 776, 210, '15 格完成 4 步多', { anchor: 'end', size: 13, cls: 't-k', c: 'cob', op: 0 });
      S.arrow('ax', [[150, 380], [772, 380]], { label: '時間（示意，每格等長）', at: [460, 367] });
      playhead(S, 'ph1', 62, 152); playhead(S, 'ph2', 242, 332);
      S.text('ovl', 210, 341, '同時進行', { anchor: 'middle', size: 12, c: 'cob', cls: 't-b', op: 0 });
      S.chip('ph', 212, 232, 'token 1 = placeholder', { c: 'r2', size: 12, op: 0 });
      S.text('keep', 330, 341, '真正的 token id 留在 GPU，直接接進第 2 步', { anchor: 'start', size: 12, c: 'cob', op: 0 });
      const inf = S.group('inf', 0, 0, { op: 0 });
      const l = VA.mk('line', { x1: tx(5.5), y1: 244, x2: tx(5.5), y2: 330, class: 'ar dash' }, inf);
      l.style.stroke = 'var(--cob)'; l.style.strokeWidth = 2;
      S.text('infl', tx(5.5) + 8, 232, '此刻在途 2 步：GPU 上的第 2 步 + 排進佇列的第 3 步', { size: 12, c: 'cob', cls: 't-b', parent: inf });
    },
    steps: [
      { t: '兩種排程節奏', d: '上面是關閉 async scheduling 的同步模式，下面是 v0.14.0 起的預設。兩條時間線用同樣的時間刻度，長度只是示意。' },
      {
        t: '同步模式：GPU 等 CPU', d: '每一步都要等 CPU 用 <code>update_from_output</code> 處理完上一步的輸出、排好下一步，GPU 才有事做，中間的空檔就是閒置。', ms: 3400,
        do(S) { sweep(S, 'ph1', [[0, 'sI0', e => S.paint(e, 't', 'hot')], [4, 'sI1', e => S.paint(e, 't', 'hot')], [9, 'sI2', e => S.paint(e, 't', 'hot')], [14, 'sI3', e => S.paint(e, 't', 'hot')]]); }
      },
      {
        t: 'Async：GPU 跑第 N 步時，CPU 先排第 N+1 步', d: 'EngineCore 改走 <code>step_with_batch_queue</code>：第 1 步一送出，CPU 立刻排第 2 步放進佇列，GPU 跑完第 1 步就直接接第 2 步。', ms: 3400,
        do(S) { sweep(S, 'ph2', [[1, null, () => { S.hl(['aS2', 'aG1']); S.show('ovl'); }]]); }
      },
      {
        t: '還沒回來的 token 先記成 placeholder', d: '排第 2 步時，第 1 步的 token 還在 GPU 上算。Scheduler 只把它記成 placeholder（<code>num_output_placeholders</code>），真正的 token id 留在 GPU，由 worker 直接接進下一步的輸入。',
        do(S) { S.hide('ovl'); S.show(['ph', 'keep']); S.ping('aS2', 'r2'); }
      },
      {
        t: 'GPU 不再閒置', d: 'CPU 處理第 N 步輸出、排第 N+2 步的時間，都藏在 GPU 跑第 N+1 步的時間裡。MRV2 全程不做 CPU↔GPU 同步，這個重疊才成立。',
        do(S) { S.hl([]); S.hide(['ph', 'keep']); S.show(['p1r', 'p2r']); ['aG1', 'aG2', 'aG3', 'aG4', 'aG5'].forEach((g, i) => S.ping(g, 'cob', i * 220)); }
      },
      {
        t: '同時在途的步數', d: '佇列深度 = PP size + <code>async_scheduling_depth</code> − 1；預設 depth 是 2，沒有 PP 時就是一步在 GPU 上、一步已排好。Host 來回比 GPU 一步還久時（例如跨節點的小 batch decode 搭配 spec decode），可以調大 depth。',
        do(S) { S.show('inf'); S.hl(['aG2', 'aS3']); }
      }
    ]
  });
}
