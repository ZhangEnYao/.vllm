{
  const TIME_SCALE = 1.6, X = time => 130 + time * TIME_SCALE;
  const TIMELINE_1_COMPUTE_Y = 106, TIMELINE_1_COMMUNICATION_Y = 142, TIMELINE_2_COMPUTE_Y = 222, TIMELINE_2_COMMUNICATION_Y = 258, LANE_HEIGHT = 30;
  // [start, end, lane, label, variant, colour]
  const NO_OVERLAP_SCHEDULE = [
    [0, 60, 'compute', 'Attention', 'tint', 'cobalt'], [60, 100, 'communication', 'dispatch', 'tint', 'warning'], [100, 160, 'compute', 'Experts', 'solid', 'cobalt'], [160, 200, 'communication', 'combine', 'solid', 'warning'],
    [200, 260, 'compute', 'Attention', 'tint', 'cobalt'], [260, 300, 'communication', 'dispatch', 'tint', 'warning'], [300, 360, 'compute', 'Experts', 'solid', 'cobalt'], [360, 400, 'communication', 'combine', 'solid', 'warning']
  ];
  const IDLE = [[60, 100], [160, 200], [260, 300], [360, 400]];
  const DUAL_BATCH_SCHEDULE = [
    [0, 30, 'compute', 'A', 'tint', 'series-1'], [30, 60, 'compute', 'B', 'tint', 'series-2'], [30, 50, 'communication', 'A', 'tint', 'series-1'], [60, 90, 'compute', 'A', 'solid', 'series-1'], [60, 80, 'communication', 'B', 'tint', 'series-2'],
    [90, 120, 'compute', 'B', 'solid', 'series-2'], [90, 110, 'communication', 'A', 'solid', 'series-1'], [120, 150, 'compute', 'A', 'tint', 'series-1'], [120, 140, 'communication', 'B', 'solid', 'series-2'], [150, 180, 'compute', 'B', 'tint', 'series-2'],
    [150, 170, 'communication', 'A', 'tint', 'series-1'], [180, 210, 'compute', 'A', 'solid', 'series-1'], [180, 200, 'communication', 'B', 'tint', 'series-2'], [210, 240, 'compute', 'B', 'solid', 'series-2'], [210, 230, 'communication', 'A', 'solid', 'series-1'], [240, 260, 'communication', 'B', 'solid', 'series-2']
  ];
  Animations.add({
    chapter: 'chapter-parallelism', id: 'dual-batch-overlap', height: 336,
    title: 'DBO：兩個 micro-batch 輪流算與傳',
    lead: 'MoE 的 all2all 期間 GPU 的計算單元在等。Dual batch overlap 把 batch 切成兩半輪流執行，讓一半在通訊時另一半在計算（時間為示意）。',
    alternativeText: '上方時間軸是沒有 DBO 的兩層 MoE，計算單元在 dispatch 與 combine 時閒置；下方 DBO 把 batch 切成 A、B 兩半交錯執行，總時間縮短',
    versions: [['DBO', 'v0.11.0'], ['--ubatch-size', 'v0.14.0'], ['MRV2 支援', 'v0.30.0'], ['all-reduce-overlap', 'v0.35.0']],
    build(stage) {
      stage.box('batch', 130, 22, 300, 40, '一個 batch（N 個 token）', { size: 13 });
      stage.box('microBatchA', 130, 22, 146, 40, 'ubatch A（thread 1）', { variant: 'tint', color: 'series-1', size: 12, opacity: 0 });
      stage.box('microBatchB', 130, 22, 146, 40, 'ubatch B（thread 2）', { variant: 'tint', color: 'series-2', size: 12, opacity: 0 });
      stage.chip('requirement1', 500, 30, 'DP > 1 + EP', { color: 'success', opacity: 0 });
      stage.chip('requirement2', 680, 30, 'DeepEP／nixl_ep／mooncake_ep', { color: 'success', opacity: 0 });
      stage.chip('requirement3', 526, 62, '不支援 LoRA、PP、PCP', { color: 'hot', opacity: 0 });
      stage.text('heading1', 20, 92, '無 DBO', { size: 13, className: 'text-bold' });
      stage.text('heading2', 20, 208, 'DBO', { size: 13, className: 'text-bold' });
      [['timeline1Compute', TIMELINE_1_COMPUTE_Y, '計算'], ['timeline1Communication', TIMELINE_1_COMMUNICATION_Y, '通訊'], ['timeline2Compute', TIMELINE_2_COMPUTE_Y, '計算'], ['timeline2Communication', TIMELINE_2_COMMUNICATION_Y, '通訊']].forEach(([id, y, label]) => {
        stage.text(id, 20, y + LANE_HEIGHT / 2, label, { size: 12, className: 'text-muted' });
        stage.zone(id + 'Zone', 128, y - 2, 644, LANE_HEIGHT + 4, '', 'zone-plain', { rx: 4 });
      });
      NO_OVERLAP_SCHEDULE.forEach(([start, end, lane, label, variant, color], index) => stage.box('noOverlapBlock' + index, X(start), lane === 'compute' ? TIMELINE_1_COMPUTE_Y : TIMELINE_1_COMMUNICATION_Y, (end - start) * TIME_SCALE, LANE_HEIGHT, label, { variant, color, size: 12 }));
      IDLE.forEach(([start, end], index) => stage.box('idleBlock' + index, X(start), TIMELINE_1_COMPUTE_Y, (end - start) * TIME_SCALE, LANE_HEIGHT, '等待', { variant: 'ghost', size: 12 }));
      DUAL_BATCH_SCHEDULE.forEach(([start, end, lane, label, variant, color], index) => stage.box('dualBatchBlock' + index, X(start), lane === 'compute' ? TIMELINE_2_COMPUTE_Y : TIMELINE_2_COMMUNICATION_Y, (end - start) * TIME_SCALE, LANE_HEIGHT, label, { variant, color, size: 12, textClass: 'text-bold', opacity: 0 }));
      stage.arrow('endLine1', [[X(400), 98], [X(400), 178]], { head: false, className: 'dashed' });
      stage.arrow('endLine2', [[X(260), 214], [X(260), 294]], { head: false, className: 'dashed', opacity: 0 });
      stage.text('gainText', X(260) + 16, TIMELINE_2_COMPUTE_Y + 33, '同樣的工作提早完成\n約少 35%（示意）', { size: 13, className: 'text-bold', color: 'success', opacity: 0 });
      stage.arrow('timeAxis', [[130, 308], [770, 308]]);
      stage.text('timeAxisLabel', 770, 324, '時間（示意）', { anchor: 'end', size: 12, className: 'text-muted' });
      stage.text('legend', 130, 324, '淺色 = attention／dispatch，深色 = experts／combine', { size: 12, className: 'text-muted' });
    },
    steps: [
      { title: 'MoE 每層要等兩次 all2all', description: '以兩層 MoE 為例（時間為示意）。沒有 DBO 時，dispatch 與 combine 的 all2all 進行期間，GPU 的計算單元只能空等。' },
      {
        title: '計算單元有一段時間在等', description: '小 batch 的 decode 尤其明顯：all2all 的延遲和計算差不多長，計算單元有很大一段時間閒置。',
        do(stage) { const ids = IDLE.map((_, index) => 'idleBlock' + index); stage.paint(ids, 'tint', 'hot'); stage.ping(ids, 'hot'); }
      },
      {
        title: '切成兩個 micro-batch', description: '開 <code>--enable-dbo</code> 後，<code>UBatchRunner</code> 把 batch 切成兩半，各交給一條 CPU thread。只有 decode 的 batch 超過 <code>--dbo-decode-token-threshold</code>（32）、含 prefill 的超過 <code>--dbo-prefill-token-threshold</code>（512）個 token 才會切。',
        do(stage) { stage.hide('batch'); stage.show(['microBatchA', 'microBatchB']); stage.at('microBatchB', 284, 22); }
      },
      {
        title: '輪流：一個算、一個傳', description: 'A 在做 dispatch 時 B 正在算 attention；A 算 experts 時 B 在做 dispatch。兩條 thread 在 dispatch／combine 處交棒，通訊被計算蓋掉。',
        milliseconds: 3200,
        do(stage) { DUAL_BATCH_SCHEDULE.map((block, index) => [block[0], index]).sort((first, second) => first[0] - second[0]).forEach(([start, index]) => stage.after(start * 10, () => { stage.show('dualBatchBlock' + index); stage.ping('dualBatchBlock' + index, 'cobalt'); })); }
      },
      {
        title: '同樣的工作提早完成', description: '計算單元幾乎不再空等，圖中總時間約少 35%（示意）。DBO 可以 capture full CUDA graph；v0.35.0 起純 TP（DP=1、不開 EP）時改在 all-reduce 處重疊（all-reduce-overlap）。',
        do(stage) { stage.show(['endLine2', 'gainText']); stage.on(['endLine1', 'endLine2'], 'success'); }
      },
      {
        title: '使用條件', description: 'dispatch-combine-overlap 需要 DP > 1 且開 EP，all2all 須為 DeepEP LL／HT、<code>nixl_ep</code> 或 <code>mooncake_ep</code>（ROCm 另可用 <code>allgather_reducescatter</code>）；也不支援 hybrid 模型、encoder-decoder 與 PIECEWISE CUDA graph。',
        milliseconds: 1800,
        do(stage) { ['requirement1', 'requirement2', 'requirement3'].forEach((id, index) => stage.after(index * 350, () => stage.show(id))); }
      }
    ]
  });
}
