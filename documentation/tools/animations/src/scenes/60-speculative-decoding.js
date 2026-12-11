{
  const X = position => 24 + position * 76;
  // token boxes on the GPU-side sequence: id, position, text, variant, colour, start visible
  const SEQUENCE = [
    ['token0', 0, 'The', 'solid', 'series-1', 1], ['token1', 1, 'cat', 'solid', 'series-1', 1], ['token2', 2, 'sat', 'tint', 'series-1', 1],
    ['draft3', 3, 'on', 'tint', 'warning', 1], ['draft4', 4, 'the', 'tint', 'warning', 1], ['draft5', 5, 'mat', 'tint', 'warning', 1],
    ['corrected5', 5, 'rug', 'tint', 'series-1', 0], ['nextDraft6', 6, 'and', 'tint', 'warning', 0], ['nextDraft7', 7, 'slept', 'tint', 'warning', 0], ['nextDraft8', 8, '.', 'tint', 'warning', 0]
  ];
  const PREDICTIONS = [[3, 'on'], [4, 'the'], [5, 'rug'], [6, '.']];
  const VERDICTS = [[3, '接受'], [4, '接受'], [5, '補正'], [6, '未用']];
  const PREDICTION_BOXES = ['prediction3', 'prediction4', 'prediction5', 'prediction6'], VERDICT_LABELS = ['verdict3', 'verdict4', 'verdict5', 'verdict6'];
  Animations.add({
    chapter: 'chapter-speculative-decoding', id: 'speculative-decoding', height: 420,
    title: '一步投機解碼：propose → verify → accept／reject',
    lead: 'Drafter 先猜 K 個 draft token，target 模型一次 forward 驗證 K+1 個位置，被接受的 token 一次輸出。圖中 K=3，句子只是示意；省下的是 decode latency，batch 越小、越 memory-bound 收益越大。',
    alternativeText: 'Drafter 猜出 on、the、mat 三個 draft，target 一次 forward 驗證後接受 on、the，拒絕 mat 並補正為 rug，scheduler 再扣回被拒的 token',
    versions: [['EAGLE／EAGLE-3', 'v0.8.3／v0.8.5'], ['MTP', 'v0.9.0'], ['n-gram', 'v0.7.3', '，GPU 版 v0.18.0'], ['suffix', 'v0.11.1'], ['draft model', 'v0.15.0'], ['DFlash', 'v0.20.0'], ['DSpark', 'v0.25.0'], ['Dynamic SD', 'v0.24.0'], ['adaptive verification', 'v0.30.0', '（所有 model-based 方法）']],
    build(stage) {
      stage.zone('engineCoreZone', 10, 10, 780, 120, 'EngineCore', 'zone-orange');
      stage.zone('workerZone', 10, 150, 780, 260, 'GPU worker（MRV2）', 'zone-green');
      stage.text('computedTokenCountLabel', 24, 48, 'num_computed_tokens', { size: 12, className: 'text-muted text-bold' });
      stage.text('computedTokenCountValue', 24, 84, '2', { size: 26, className: 'text-figure' });
      stage.text('schedulerViewLabel', 200, 48, 'Scheduler 看到的 draft', { size: 12, className: 'text-muted text-bold' });
      for (let draft = 0; draft < 3; draft++) stage.box('schedulerView' + draft, 200 + draft * 58, 64, 50, 30, '-1', { size: 13, variant: 'tint', color: 'grey' });
      stage.text('statistics', 390, 79, 'drafted +3、accepted +2', { size: 13, className: 'text-bold', opacity: 0 });
      stage.box('scheduler', 610, 36, 166, 62, 'Scheduler');
      stage.arrow('arrowDown', [[730, 98], [730, 262], [472, 262]], { label: 'SchedulerOutput（1+K）', at: [600, 282] });
      stage.arrow('arrowUp', [[548, 317], [770, 317], [770, 100]], { label: 'ModelRunnerOutput', at: [650, 336] });
      for (const [id, position, word, variant, color, visible] of SEQUENCE) stage.box(id, X(position), 180, 66, 34, word, { variant, color, opacity: visible, size: 14 });
      stage.text('draftCountNote', 480, 166, 'batch 大時 K=1（示意）', { size: 12, className: 'text-bold', color: 'warning', opacity: 0 });
      stage.box('drafter', 24, 240, 136, 44, 'Drafter\nEAGLE／MTP…', { size: 12.5 });
      stage.box('target', 176, 240, 294, 44, 'Target model（一次 forward）', { size: 13 });
      stage.box('rejectionSampler', 24, 298, 136, 44, 'Rejection\nSampler', { size: 13 });
      PREDICTIONS.forEach(([position, word]) => stage.box('prediction' + position, X(position), 300, 66, 34, word, { opacity: 0, size: 14 }));
      VERDICTS.forEach(([position, verdict]) => stage.text('verdict' + position, X(position) + 33, 352, verdict, { anchor: 'middle', size: 12, className: 'text-bold', opacity: 0 }));
      stage.text('result', 176, 386, '本步產出 3 個 token：on、the、rug', { size: 13, className: 'text-bold', opacity: 0 });
      stage.chip('schedulerOutputChip', 730, 110, 'SchedulerOutput', { opacity: 0 });
      stage.chip('modelRunnerOutputChip', 560, 317, 'accepted 2', { opacity: 0, color: 'success' });
    },
    steps: [
      { title: '上一步留下 3 個 draft', description: '序列已有 The、cat，上一步取樣出 sat，drafter 也猜好了 on、the、mat。真正的 draft id 留在 GPU 的 <code>req_states.draft_tokens</code>；在 async scheduling 下，scheduler 只看到 <code>[-1]*K</code> 的 placeholder。' },
      {
        title: '排程 1+K 個 token', description: 'Running 請求本步排 sat 加 3 個 draft，共 4 個位置（<code>scheduled_spec_decode_tokens</code>）；<code>allocate_slots</code> 另外保留 lookahead slot 給 drafter 寫自己的 KV。Scheduler 先把 <code>num_computed_tokens</code> 往前推 4（2 → 6）。',
        milliseconds: 1600,
        do(stage) { stage.highlight(['scheduler', 'token2', 'draft3', 'draft4', 'draft5']); stage.label('computedTokenCountValue', '6'); stage.on('arrowDown'); stage.show('schedulerOutputChip'); stage.move('schedulerOutputChip', [[730, 262], [540, 262]], 1100); stage.after(1150, () => stage.hide('schedulerOutputChip')); }
      },
      {
        title: 'Target 一次 forward 驗 4 個位置', description: '<code>combine_sampled_and_draft_tokens</code> 在 GPU 上把 sat 與 3 個 draft 組成輸入，target 一次 forward 就得到每個位置的下一個 token：on、the、rug，以及最後的 bonus 位置。',
        do(stage) { stage.on('arrowDown', false); stage.highlight(['target', 'token2', 'draft3', 'draft4', 'draft5']); stage.show(PREDICTION_BOXES); stage.ping(PREDICTION_BOXES); }
      },
      {
        title: 'RejectionSampler 逐位置比對', description: 'on、the 與 target 一致，被接受；mat 被拒絕，改用 target 在該位置的 rug。拒絕發生後，bonus 位置就用不到。本步一次產出 3 個 token。',
        do(stage) { stage.highlight(['rejectionSampler']); stage.paint(['prediction3', 'prediction4', 'draft3', 'draft4'], 'tint', 'success'); stage.paint('draft5', 'tint', 'hot'); stage.paint('prediction5', 'solid', 'cobalt'); stage.dim('prediction6'); stage.show([...VERDICT_LABELS, 'result']); }
      },
      {
        title: '在 GPU 上直接回退', description: '<code>post_update</code> 直接在 GPU 上回退 <code>num_computed_tokens</code>，不需要 CPU 同步；mat 寫進 KV cache 的 slot 下一步直接覆寫。序列變成 The cat sat on the rug。',
        do(stage) { stage.highlight([]); stage.paint(['token2', 'draft3', 'draft4'], 'solid', 'series-1'); stage.hide(['draft5', ...PREDICTION_BOXES, ...VERDICT_LABELS, 'result']); stage.show('corrected5'); stage.ping('corrected5'); }
      },
      {
        title: 'Drafter 提出下一步的 draft', description: '接著呼叫 <code>speculator.propose()</code>，在 rug 後面猜出 and、slept、. 三個 draft，同樣留在 GPU。只有 batch 裡有結構化輸出時，draft id 才會非同步拷回 CPU 給 grammar 驗證。',
        do(stage) { stage.highlight(['drafter']); stage.show(['nextDraft6', 'nextDraft7', 'nextDraft8']); stage.ping(['nextDraft6', 'nextDraft7', 'nextDraft8']); }
      },
      {
        title: 'Scheduler 扣回被拒的 token', description: '<code>update_from_output</code> 執行 <code>num_computed_tokens -= num_rejected</code>（6 → 5），並累計 drafted／accepted 給 <code>vllm:spec_decode_*</code> 指標。下一步再排 rug 加 3 個 draft。',
        milliseconds: 1600,
        do(stage) { stage.highlight(['scheduler']); stage.on('arrowUp'); stage.show('modelRunnerOutputChip'); stage.move('modelRunnerOutputChip', [[770, 317], [770, 110]], 1100); stage.after(1150, () => { stage.hide('modelRunnerOutputChip'); stage.label('computedTokenCountValue', '5'); stage.show('statistics'); }); }
      },
      {
        title: 'Batch 變大就少猜幾個', description: 'Batch 變大後，驗證多出來的計算會吃掉收益。Dynamic SD（v0.24.0）用 <code>num_speculative_tokens_per_batch_size</code> 依 batch size 查表決定 K；adaptive verification（v0.30.0）再依每個 draft slot 的存活機率裁掉不值得驗證的位置。',
        do(stage) { stage.on('arrowUp', false); stage.highlight([]); stage.dim(['nextDraft7', 'nextDraft8']); stage.show('draftCountNote'); }
      }
    ]
  });
}
