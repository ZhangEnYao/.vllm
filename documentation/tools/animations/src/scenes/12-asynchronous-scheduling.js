{
  const timeX = time => 150 + time * 40;
  // [id, lane, start time, end time, label, kind]
  const SYNCHRONOUS = [
    ['synchronousSchedule1', 'cpu', 0, 1, '排1', 'cpu'], ['synchronousUpdate1', 'cpu', 4, 5, '更新1', 'cpu'], ['synchronousSchedule2', 'cpu', 5, 6, '排2', 'cpu'],
    ['synchronousUpdate2', 'cpu', 9, 10, '更新2', 'cpu'], ['synchronousSchedule3', 'cpu', 10, 11, '排3', 'cpu'], ['synchronousUpdate3', 'cpu', 14, 15, '更新3', 'cpu'],
    ['synchronousIdle0', 'gpu', 0, 1, '閒置', 'idle'], ['synchronousForward1', 'gpu', 1, 4, 'forward 1', 'gpu'], ['synchronousIdle1', 'gpu', 4, 6, '閒置', 'idle'],
    ['synchronousForward2', 'gpu', 6, 9, 'forward 2', 'gpu'], ['synchronousIdle2', 'gpu', 9, 11, '閒置', 'idle'], ['synchronousForward3', 'gpu', 11, 14, 'forward 3', 'gpu'],
    ['synchronousIdle3', 'gpu', 14, 15, '閒置', 'idle']
  ];
  const ASYNCHRONOUS = [
    ['asynchronousSchedule1', 'cpu', 0, 1, '排1', 'cpu'], ['asynchronousSchedule2', 'cpu', 1, 2, '排2', 'cpu'], ['asynchronousUpdate1', 'cpu', 4, 5, '更新1', 'cpu'], ['asynchronousSchedule3', 'cpu', 5, 6, '排3', 'cpu'],
    ['asynchronousUpdate2', 'cpu', 7, 8, '更新2', 'cpu'], ['asynchronousSchedule4', 'cpu', 8, 9, '排4', 'cpu'], ['asynchronousUpdate3', 'cpu', 10, 11, '更新3', 'cpu'], ['asynchronousSchedule5', 'cpu', 11, 12, '排5', 'cpu'],
    ['asynchronousUpdate4', 'cpu', 13, 14, '更新4', 'cpu'], ['asynchronousSchedule6', 'cpu', 14, 15, '排6', 'cpu'],
    ['asynchronousIdle0', 'gpu', 0, 1, '閒置', 'idle'], ['asynchronousForward1', 'gpu', 1, 4, 'forward 1', 'gpu'], ['asynchronousForward2', 'gpu', 4, 7, 'forward 2', 'gpu'],
    ['asynchronousForward3', 'gpu', 7, 10, 'forward 3', 'gpu'], ['asynchronousForward4', 'gpu', 10, 13, 'forward 4', 'gpu'], ['asynchronousForward5', 'gpu', 13, 15, 'forward 5', 'gpu']
  ];
  const LANE = { synchronous: { cpu: 70, gpu: 114 }, asynchronous: { cpu: 250, gpu: 294 } };
  function blocks(stage, list, panel) {
    for (const [id, lane, startTime, endTime, label, kind] of list) {
      const options = kind === 'cpu' ? { variant: 'tint', color: 'series-2', size: 12 } : kind === 'gpu' ? { variant: 'solid', color: 'cobalt', size: 12.5 } : { variant: 'ghost', size: 12 };
      const box = stage.box(id, timeX(startTime) + 1, LANE[panel][lane], (endTime - startTime) * 40 - 2, 30, label, options);
      if (kind === 'idle') box.textElement.style.fill = 'var(--hot)';
    }
  }
  function playhead(stage, id, y0, y1) {
    const group = stage.group(id, 150, 0, { opacity: 0 });
    const line = Animations.makeElement('line', { x1: 0, y1: y0, x2: 0, y2: y1 }, group);
    line.style.stroke = 'var(--cobalt)'; line.style.strokeWidth = 2.5;
  }
  function sweep(stage, id, pings) {
    stage.show(id); stage.move(id, [[750, 0]], 3000);
    for (const [time, target, how] of pings) stage.after(time * 200, () => how(target));
    stage.after(3100, () => stage.hide(id));
  }
  Animations.add({
    chapter: 'chapter-architecture', id: 'asynchronous-scheduling', height: 396,
    title: 'Async scheduling：CPU 排下一步、GPU 跑這一步',
    lead: '同樣 15 格時間（示意），比較關閉與開啟 async scheduling 時 EngineCore（CPU）與 worker（GPU）的時間線。橘色是 CPU 排程與處理輸出，藍色是 GPU 跑 forward 與 sampling。',
    alternativeText: '上下兩條時間線：同步模式的 GPU 每步之間都有閒置空檔，async scheduling 讓 CPU 在 GPU 跑第 N 步時先排第 N+1 步，GPU 連續忙碌',
    versions: [['Async scheduling', 'v0.10.0', '，v0.14.0 起預設'], ['async_scheduling_depth 可調', 'v0.35.0'], ['MRV2 成為唯一 GPU runner', 'v0.34.0']],
    build(stage) {
      stage.zone('panel1', 10, 10, 780, 165, '關閉 async scheduling（同步）', 'zone-plain', { labelY: 20, labelClass: 'text-bold' });
      stage.zone('panel2', 10, 190, 780, 165, 'Async scheduling（v0.14.0 起預設）', 'zone-plain', { labelY: 20, labelClass: 'text-bold' });
      for (const [panel, y] of [['synchronous', 0], ['asynchronous', 180]]) {
        stage.text(panel + 'CpuLabel', 24, 85 + y, 'CPU：EngineCore', { size: 12, className: 'text-muted' });
        stage.text(panel + 'GpuLabel', 24, 129 + y, 'GPU：worker', { size: 12, className: 'text-muted' });
      }
      blocks(stage, SYNCHRONOUS, 'synchronous'); blocks(stage, ASYNCHRONOUS, 'asynchronous');
      stage.text('panel1Result', 776, 30, '15 格完成 3 步', { anchor: 'end', size: 13, className: 'text-figure', opacity: 0 });
      stage.text('panel2Result', 776, 210, '15 格完成 4 步多', { anchor: 'end', size: 13, className: 'text-figure', color: 'cobalt', opacity: 0 });
      stage.arrow('timeAxis', [[150, 380], [772, 380]], { label: '時間（示意，每格等長）', at: [460, 367] });
      playhead(stage, 'playhead1', 62, 152); playhead(stage, 'playhead2', 242, 332);
      stage.text('overlap', 210, 341, '同時進行', { anchor: 'middle', size: 12, color: 'cobalt', className: 'text-bold', opacity: 0 });
      stage.chip('placeholder', 212, 232, 'token 1 = placeholder', { color: 'series-2', size: 12, opacity: 0 });
      stage.text('keep', 330, 341, '真正的 token id 留在 GPU，直接接進第 2 步', { anchor: 'start', size: 12, color: 'cobalt', opacity: 0 });
      const inFlight = stage.group('inFlight', 0, 0, { opacity: 0 });
      const line = Animations.makeElement('line', { x1: timeX(5.5), y1: 244, x2: timeX(5.5), y2: 330, class: 'arrow dashed' }, inFlight);
      line.style.stroke = 'var(--cobalt)'; line.style.strokeWidth = 2;
      stage.text('inFlightLabel', timeX(5.5) + 8, 232, '此刻在途 2 步：GPU 上的第 2 步 + 排進佇列的第 3 步', { size: 12, color: 'cobalt', className: 'text-bold', parent: inFlight });
    },
    steps: [
      { title: '兩種排程節奏', description: '上面是關閉 async scheduling 的同步模式，下面是 v0.14.0 起的預設。兩條時間線用同樣的時間刻度，長度只是示意。' },
      {
        title: '同步模式：GPU 等 CPU', description: '每一步都要等 CPU 用 <code>update_from_output</code> 處理完上一步的輸出、排好下一步，GPU 才有事做，中間的空檔就是閒置。', milliseconds: 3400,
        do(stage) { sweep(stage, 'playhead1', [[0, 'synchronousIdle0', target => stage.paint(target, 'tint', 'hot')], [4, 'synchronousIdle1', target => stage.paint(target, 'tint', 'hot')], [9, 'synchronousIdle2', target => stage.paint(target, 'tint', 'hot')], [14, 'synchronousIdle3', target => stage.paint(target, 'tint', 'hot')]]); }
      },
      {
        title: 'Async：GPU 跑第 N 步時，CPU 先排第 N+1 步', description: 'EngineCore 改走 <code>step_with_batch_queue</code>：第 1 步一送出，CPU 立刻排第 2 步放進佇列，GPU 跑完第 1 步就直接接第 2 步。', milliseconds: 3400,
        do(stage) { sweep(stage, 'playhead2', [[1, null, () => { stage.highlight(['asynchronousSchedule2', 'asynchronousForward1']); stage.show('overlap'); }]]); }
      },
      {
        title: '還沒回來的 token 先記成 placeholder', description: '排第 2 步時，第 1 步的 token 還在 GPU 上算。Scheduler 只把它記成 placeholder（<code>num_output_placeholders</code>），真正的 token id 留在 GPU，由 worker 直接接進下一步的輸入。',
        do(stage) { stage.hide('overlap'); stage.show(['placeholder', 'keep']); stage.ping('asynchronousSchedule2', 'series-2'); }
      },
      {
        title: 'GPU 不再閒置', description: 'CPU 處理第 N 步輸出、排第 N+2 步的時間，都藏在 GPU 跑第 N+1 步的時間裡。MRV2 全程不做 CPU↔GPU 同步，這個重疊才成立。',
        do(stage) { stage.highlight([]); stage.hide(['placeholder', 'keep']); stage.show(['panel1Result', 'panel2Result']); ['asynchronousForward1', 'asynchronousForward2', 'asynchronousForward3', 'asynchronousForward4', 'asynchronousForward5'].forEach((id, index) => stage.ping(id, 'cobalt', index * 220)); }
      },
      {
        title: '同時在途的步數', description: '佇列深度 = PP size + <code>async_scheduling_depth</code> − 1；預設 depth 是 2，沒有 PP 時就是一步在 GPU 上、一步已排好。Host 來回比 GPU 一步還久時（例如跨節點的小 batch decode 搭配 spec decode），可以調大 depth。',
        do(stage) { stage.show('inFlight'); stage.highlight(['asynchronousForward2', 'asynchronousSchedule3']); }
      }
    ]
  });
}
