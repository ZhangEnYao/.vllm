{
  const STAGE_X = pipelineStage => 30 + pipelineStage * 190, TIME_X = timeSlot => 120 + timeSlot * 70, TIMELINE_Y = pipelineStage => 252 + pipelineStage * 36;
  const BATCH_COLOR = ['series-1', 'series-2', 'series-3', 'series-4', 'warning'];
  const cell = (pipelineStage, timeSlot) => `timelineCell${pipelineStage}${timeSlot}`;
  const stages = [0, 1, 2, 3];
  // a batch enters stage 0 at startSlot, then moves one stage per time slot
  function put(stage, batch, startSlot, delay = 0) {
    for (const pipelineStage of stages) stage.after(delay + pipelineStage * 320, () => { stage.paint(cell(pipelineStage, startSlot + pipelineStage), 'solid', BATCH_COLOR[batch]); stage.label(cell(pipelineStage, startSlot + pipelineStage), `B${batch + 1}`); });
  }
  function clear(stage) { for (const pipelineStage of stages) for (let timeSlot = 0; timeSlot < 8; timeSlot++) { stage.variant(cell(pipelineStage, timeSlot), 'ghost'); stage.label(cell(pipelineStage, timeSlot), ''); } }
  function slot(stage, position, batch) { stage.paint('queueSlot' + position, 'solid', BATCH_COLOR[batch]); stage.label('queueSlot' + position, `B${batch + 1}`); stage.ping('queueSlot' + position); }
  Animations.add({
    chapter: 'chapter-parallelism', id: 'pipeline-parallelism', height: 432,
    title: 'Pipeline parallel 與 batch queue',
    lead: '以 PP=4 為例（示意）：層切成 4 段放在 4 張 GPU 上。關鍵在 EngineCore 同時送出好幾個 batch，讓每一段都有事做。',
    alternativeText: '4 個 pipeline stage 排成一列，下方時間軸顯示一次只送一個 batch 時 GPU 輪流閒置，改用 batch queue 後 4 個 batch 同時在不同 stage 上計算',
    versions: [['PP（Ray）', 'v0.5.1'], ['V1 multiproc PP', 'v0.9.0'], ['MRV2 消除 pipeline bubble', 'v0.23.0'], ['copy engine 傳輸預設', 'v0.35.0']],
    build(stage) {
      stage.zone('zoneEngineCore', 10, 10, 780, 90, 'EngineCore', 'zone-orange');
      stage.box('scheduler', 30, 40, 150, 44, 'Scheduler', { textClass: 'text-bold' });
      stage.text('queueLabel', 196, 62, 'batch queue', { size: 12, className: 'text-muted' });
      for (let position = 0; position < 5; position++) stage.box('queueSlot' + position, 300 + position * 66, 40, 58, 44, '', { variant: 'ghost', size: 13, textClass: 'text-bold', opacity: position < 4 ? 1 : 0 });
      stage.text('queueLimit', 640, 62, '上限 = 4（PP）', { size: 13, className: 'text-figure' });
      stage.arrow('arrowExecute', [[95, 84], [95, 126]], { label: 'execute_model（non_block）', at: [103, 106], anchor: 'start' });
      for (const pipelineStage of stages) {
        stage.box('pipelineStage' + pipelineStage, STAGE_X(pipelineStage), 128, 130, 56, `Stage ${pipelineStage}（GPU ${pipelineStage}）\n層 ${16 * pipelineStage}–${16 * pipelineStage + 15}${pipelineStage === 3 ? '、取樣' : ''}`, { size: 13 });
        if (pipelineStage < 3) stage.arrow('arrowStage' + pipelineStage, [[STAGE_X(pipelineStage) + 130, 156], [STAGE_X(pipelineStage + 1) - 2, 156]], pipelineStage === 0 ? { label: 'IntermediateTensors', at: [189, 198] } : {});
      }
      stage.arrow('arrowReturn', [[690, 127], [690, 103]], { label: 'sampled token', at: [698, 114], anchor: 'start' });
      stage.zone('zoneTimeline', 10, 214, 780, 210, '時間軸（每格 = 一個 stage 的一次 forward，示意）', 'zone-plain');
      for (const pipelineStage of stages) {
        stage.text('rowLabel' + pipelineStage, 30, TIMELINE_Y(pipelineStage) + 15, `Stage ${pipelineStage}`, { size: 12, className: 'text-muted' });
        for (let timeSlot = 0; timeSlot < 8; timeSlot++) stage.box(cell(pipelineStage, timeSlot), TIME_X(timeSlot), TIMELINE_Y(pipelineStage), 62, 30, '', { variant: 'ghost', size: 12, textClass: 'text-bold' });
      }
      stage.arrow('timeAxis', [[120, 404], [676, 404]]);
      stage.text('timeAxisLabel', 684, 404, '時間', { size: 12, className: 'text-muted' });
      stage.text('idleText', 690, 306, '每張 GPU\n只忙 1/4', { size: 12, color: 'hot', opacity: 0 });
      stage.text('busyText', 690, 306, '穩定後\n4 張都在算', { size: 12, color: 'success', opacity: 0 });
      stage.chip('token', 690, 150, 'token', { opacity: 0 });
    },
    steps: [
      { title: '層切成 4 段，放在 4 張 GPU', description: '以 PP=4、64 層為例（示意）。每個 stage 只放自己那 16 層的權重，非最後一段只把 <code>IntermediateTensors</code> 傳給下一段。模型必須實作 <code>SupportsPP</code>。' },
      {
        title: '一次只送一個 batch：GPU 輪流閒著', description: '如果等 B1 走完 4 個 stage 才排下一個 batch，任何時刻只有一張 GPU 在算，每張卡約 3/4 的時間在等。',
        milliseconds: 3200,
        do(stage) { stage.on('arrowExecute'); slot(stage, 0, 0); put(stage, 0, 0); put(stage, 1, 4, 1400); stage.after(2700, () => stage.show('idleText')); }
      },
      {
        title: 'batch queue：先排下一個 batch', description: 'PP > 1 時 EngineCore 改走 <code>step_with_batch_queue</code>：queue 未滿就先排下一個 batch，以 <code>execute_model(non_block=True)</code> 送出。queue 長度 <code>max_concurrent_batches</code> 等於 PP size。',
        milliseconds: 2000,
        do(stage) { stage.hide('idleText'); [1, 2, 3].forEach((batch, order) => stage.after(order * 450, () => slot(stage, batch, batch))); }
      },
      {
        title: '4 個 batch 同時在不同 stage', description: 'B1 到 stage 3 時，B2、B3、B4 分別在 stage 2、1、0。Scheduler 不會重排已送出但還沒完成的 token，所以這幾個 batch 能同時在不同 stage 上跑。',
        milliseconds: 3000,
        do(stage) {
          clear(stage); stage.highlight(stages.map(pipelineStage => 'pipelineStage' + pipelineStage)); stage.on(['arrowStage0', 'arrowStage1', 'arrowStage2']);
          [0, 1, 2, 3].forEach(batch => put(stage, batch, batch, batch * 420));
          stage.after(2500, () => stage.show('busyText'));
        }
      },
      {
        title: '最後一段取樣，queue 空出一格', description: 'MRV2 的 <code>PPHandler</code> 由最後一個 stage 廣播取樣出的 token。B1 完成、queue 空出一格，立刻排進 B5；v0.23.0 起消除了 pipeline bubble。',
        milliseconds: 2600,
        do(stage) {
          stage.highlight([]); stage.on(['arrowStage0', 'arrowStage1', 'arrowStage2'], false);
          stage.show('token'); stage.on('arrowReturn'); stage.move('token', [[690, 92]], 900);
          stage.after(950, () => { stage.hide('token'); slot(stage, 0, 4); put(stage, 4, 4, 200); });
        }
      },
      {
        title: '開 async scheduling 再多一格', description: '開 async scheduling 時，queue 長度再加 <code>async_scheduling_depth − 1</code>（預設 depth 2），PP=4 就是 5。stage 之間的傳輸由 <code>VLLM_PP_TRANSPORT</code> 決定，NVLink／MNNVL 上預設走 CUDA copy engine（v0.35.0），ROCm 仍用 NCCL。',
        do(stage) { stage.on('arrowReturn', false); stage.show('queueSlot4'); stage.after(500, () => { stage.paint('queueSlot4', 'solid', 'cobalt'); stage.label('queueSlot4', 'B6'); stage.ping('queueSlot4'); }); stage.label('queueLimit', '上限 = 4 + 2 − 1'); }
      }
    ]
  });
}
