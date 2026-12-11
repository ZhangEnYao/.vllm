{
  const SX = s => 30 + s * 190, TX = t => 120 + t * 70, TY = s => 252 + s * 36;
  const BC = ['r1', 'r2', 'r3', 'r4', 'warn'];
  const cell = (s, t) => `tl${s}${t}`;
  const stages = [0, 1, 2, 3];
  // batch b enters stage 0 at time t0, then moves one stage per time slot
  function put(S, b, t0, delay = 0) {
    for (const s of stages) S.after(delay + s * 320, () => { S.paint(cell(s, t0 + s), 's', BC[b]); S.label(cell(s, t0 + s), `B${b + 1}`); });
  }
  function clear(S) { for (const s of stages) for (let t = 0; t < 8; t++) { S.v(cell(s, t), 'g'); S.label(cell(s, t), ''); } }
  function slot(S, j, b) { S.paint('q' + j, 's', BC[b]); S.label('q' + j, `B${b + 1}`); S.ping('q' + j); }
  VA.add({
    ch: 'ch-par', id: 'pp', h: 432,
    title: 'Pipeline parallel 與 batch queue',
    lead: '以 PP=4 為例（示意）：層切成 4 段放在 4 張 GPU 上。關鍵在 EngineCore 同時送出好幾個 batch，讓每一段都有事做。',
    alt: '4 個 pipeline stage 排成一列，下方時間軸顯示一次只送一個 batch 時 GPU 輪流閒置，改用 batch queue 後 4 個 batch 同時在不同 stage 上計算',
    ver: [['PP（Ray）', 'v0.5.1'], ['V1 multiproc PP', 'v0.9.0'], ['MRV2 消除 pipeline bubble', 'v0.23.0'], ['copy engine 傳輸預設', 'v0.35.0']],
    build(S) {
      S.zone('zE', 10, 10, 780, 90, 'EngineCore', 'zB');
      S.box('sch', 30, 40, 150, 44, 'Scheduler', { tcls: 't-b' });
      S.text('qL', 196, 62, 'batch queue', { size: 12, cls: 't-mute' });
      for (let j = 0; j < 5; j++) S.box('q' + j, 300 + j * 66, 40, 58, 44, '', { v: 'g', size: 13, tcls: 't-b', op: j < 4 ? 1 : 0 });
      S.text('qN', 640, 62, '上限 = 4（PP）', { size: 13, cls: 't-k' });
      S.arrow('ex', [[95, 84], [95, 126]], { label: 'execute_model（non_block）', at: [103, 106], anchor: 'start' });
      for (const s of stages) {
        S.box('s' + s, SX(s), 128, 130, 56, `Stage ${s}（GPU ${s}）\n層 ${16 * s}–${16 * s + 15}${s === 3 ? '、取樣' : ''}`, { size: 13 });
        if (s < 3) S.arrow('sa' + s, [[SX(s) + 130, 156], [SX(s + 1) - 2, 156]], s === 0 ? { label: 'IntermediateTensors', at: [189, 198] } : {});
      }
      S.arrow('ret', [[690, 127], [690, 103]], { label: 'sampled token', at: [698, 114], anchor: 'start' });
      S.zone('zT', 10, 214, 780, 210, '時間軸（每格 = 一個 stage 的一次 forward，示意）', 'zN');
      for (const s of stages) {
        S.text('rl' + s, 30, TY(s) + 15, `Stage ${s}`, { size: 12, cls: 't-mute' });
        for (let t = 0; t < 8; t++) S.box(cell(s, t), TX(t), TY(s), 62, 30, '', { v: 'g', size: 12, tcls: 't-b' });
      }
      S.arrow('tax', [[120, 404], [676, 404]]);
      S.text('taxL', 684, 404, '時間', { size: 12, cls: 't-mute' });
      S.text('idleT', 690, 306, '每張 GPU\n只忙 1/4', { size: 12, c: 'hot', op: 0 });
      S.text('busyT', 690, 306, '穩定後\n4 張都在算', { size: 12, c: 'ok', op: 0 });
      S.chip('tok', 690, 150, 'token', { op: 0 });
    },
    steps: [
      { t: '層切成 4 段，放在 4 張 GPU', d: '以 PP=4、64 層為例（示意）。每個 stage 只放自己那 16 層的權重，非最後一段只把 <code>IntermediateTensors</code> 傳給下一段。模型必須實作 <code>SupportsPP</code>。' },
      {
        t: '一次只送一個 batch：GPU 輪流閒著', d: '如果等 B1 走完 4 個 stage 才排下一個 batch，任何時刻只有一張 GPU 在算，每張卡約 3/4 的時間在等。',
        ms: 3200,
        do(S) { S.on('ex'); slot(S, 0, 0); put(S, 0, 0); put(S, 1, 4, 1400); S.after(2700, () => S.show('idleT')); }
      },
      {
        t: 'batch queue：先排下一個 batch', d: 'PP > 1 時 EngineCore 改走 <code>step_with_batch_queue</code>：queue 未滿就先排下一個 batch，以 <code>execute_model(non_block=True)</code> 送出。queue 長度 <code>max_concurrent_batches</code> 等於 PP size。',
        ms: 2000,
        do(S) { S.hide('idleT'); [1, 2, 3].forEach((b, k) => S.after(k * 450, () => slot(S, b, b))); }
      },
      {
        t: '4 個 batch 同時在不同 stage', d: 'B1 到 stage 3 時，B2、B3、B4 分別在 stage 2、1、0。Scheduler 不會重排已送出但還沒完成的 token，所以這幾個 batch 能同時在不同 stage 上跑。',
        ms: 3000,
        do(S) {
          clear(S); S.hl(stages.map(s => 's' + s)); S.on(['sa0', 'sa1', 'sa2']);
          [0, 1, 2, 3].forEach(b => put(S, b, b, b * 420));
          S.after(2500, () => S.show('busyT'));
        }
      },
      {
        t: '最後一段取樣，queue 空出一格', d: 'MRV2 的 <code>PPHandler</code> 由最後一個 stage 廣播取樣出的 token。B1 完成、queue 空出一格，立刻排進 B5；v0.23.0 起消除了 pipeline bubble。',
        ms: 2600,
        do(S) {
          S.hl([]); S.on(['sa0', 'sa1', 'sa2'], false);
          S.show('tok'); S.on('ret'); S.move('tok', [[690, 92]], 900);
          S.after(950, () => { S.hide('tok'); slot(S, 0, 4); put(S, 4, 4, 200); });
        }
      },
      {
        t: '開 async scheduling 再多一格', d: '開 async scheduling 時，queue 長度再加 <code>async_scheduling_depth − 1</code>（預設 depth 2），PP=4 就是 5。stage 之間的傳輸由 <code>VLLM_PP_TRANSPORT</code> 決定，NVLink／MNNVL 上預設走 CUDA copy engine（v0.35.0），ROCm 仍用 NCCL。',
        do(S) { S.on('ret', false); S.show('q4'); S.after(500, () => { S.paint('q4', 's', 'cob'); S.label('q4', 'B6'); S.ping('q4'); }); S.label('qN', '上限 = 4 + 2 − 1'); }
      }
    ]
  });
}
