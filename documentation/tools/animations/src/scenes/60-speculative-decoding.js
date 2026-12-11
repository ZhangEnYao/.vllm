{
  const X = i => 24 + i * 76;
  // token boxes on the GPU-side sequence: id, position, text, variant, colour, start visible
  const SEQ = [
    ['t0', 0, 'The', 's', 'r1', 1], ['t1', 1, 'cat', 's', 'r1', 1], ['t2', 2, 'sat', 't', 'r1', 1],
    ['d3', 3, 'on', 't', 'warn', 1], ['d4', 4, 'the', 't', 'warn', 1], ['d5', 5, 'mat', 't', 'warn', 1],
    ['n5', 5, 'rug', 't', 'r1', 0], ['e6', 6, 'and', 't', 'warn', 0], ['e7', 7, 'slept', 't', 'warn', 0], ['e8', 8, '.', 't', 'warn', 0]
  ];
  const PRED = [[3, 'on'], [4, 'the'], [5, 'rug'], [6, '.']];
  const VERD = [[3, '接受'], [4, '接受'], [5, '補正'], [6, '未用']];
  const P = ['p3', 'p4', 'p5', 'p6'], V = ['v3', 'v4', 'v5', 'v6'];
  VA.add({
    ch: 'ch-spec', id: 'specdec', h: 420,
    title: '一步投機解碼：propose → verify → accept／reject',
    lead: 'Drafter 先猜 K 個 draft token，target 模型一次 forward 驗證 K+1 個位置，被接受的 token 一次輸出。圖中 K=3，句子只是示意；省下的是 decode latency，batch 越小、越 memory-bound 收益越大。',
    alt: 'Drafter 猜出 on、the、mat 三個 draft，target 一次 forward 驗證後接受 on、the，拒絕 mat 並補正為 rug，scheduler 再扣回被拒的 token',
    ver: [['EAGLE／EAGLE-3', 'v0.8.3／v0.8.5'], ['MTP', 'v0.9.0'], ['n-gram', 'v0.7.3', '，GPU 版 v0.18.0'], ['suffix', 'v0.11.1'], ['draft model', 'v0.15.0'], ['DFlash', 'v0.20.0'], ['DSpark', 'v0.25.0'], ['Dynamic SD', 'v0.24.0'], ['adaptive verification', 'v0.30.0', '（所有 model-based 方法）']],
    build(S) {
      S.zone('zB', 10, 10, 780, 120, 'EngineCore', 'zB');
      S.zone('zC', 10, 150, 780, 260, 'GPU worker（MRV2）', 'zC');
      S.text('nctL', 24, 48, 'num_computed_tokens', { size: 12, cls: 't-mute t-b' });
      S.text('nctV', 24, 84, '2', { size: 26, cls: 't-k' });
      S.text('svL', 200, 48, 'Scheduler 看到的 draft', { size: 12, cls: 't-mute t-b' });
      for (let i = 0; i < 3; i++) S.box('sv' + i, 200 + i * 58, 64, 50, 30, '-1', { size: 13, v: 't', c: 'grey' });
      S.text('stat', 390, 79, 'drafted +3、accepted +2', { size: 13, cls: 't-b', op: 0 });
      S.box('sched', 610, 36, 166, 62, 'Scheduler');
      S.arrow('a_down', [[730, 98], [730, 262], [472, 262]], { label: 'SchedulerOutput（1+K）', at: [600, 282] });
      S.arrow('a_up', [[548, 317], [770, 317], [770, 100]], { label: 'ModelRunnerOutput', at: [650, 336] });
      for (const [id, i, w, v, c, vis] of SEQ) S.box(id, X(i), 180, 66, 34, w, { v, c, op: vis, size: 14 });
      S.text('kNote', 480, 166, 'batch 大時 K=1（示意）', { size: 12, cls: 't-b', c: 'warn', op: 0 });
      S.box('drafter', 24, 240, 136, 44, 'Drafter\nEAGLE／MTP…', { size: 12.5 });
      S.box('target', 176, 240, 294, 44, 'Target model（一次 forward）', { size: 13 });
      S.box('rs', 24, 298, 136, 44, 'Rejection\nSampler', { size: 13 });
      PRED.forEach(([i, w]) => S.box('p' + i, X(i), 300, 66, 34, w, { op: 0, size: 14 }));
      VERD.forEach(([i, w]) => S.text('v' + i, X(i) + 33, 352, w, { anchor: 'middle', size: 12, cls: 't-b', op: 0 }));
      S.text('res', 176, 386, '本步產出 3 個 token：on、the、rug', { size: 13, cls: 't-b', op: 0 });
      S.chip('soc', 730, 110, 'SchedulerOutput', { op: 0 });
      S.chip('moc', 560, 317, 'accepted 2', { op: 0, c: 'ok' });
    },
    steps: [
      { t: '上一步留下 3 個 draft', d: '序列已有 The、cat，上一步取樣出 sat，drafter 也猜好了 on、the、mat。真正的 draft id 留在 GPU 的 <code>req_states.draft_tokens</code>；在 async scheduling 下，scheduler 只看到 <code>[-1]*K</code> 的 placeholder。' },
      {
        t: '排程 1+K 個 token', d: 'Running 請求本步排 sat 加 3 個 draft，共 4 個位置（<code>scheduled_spec_decode_tokens</code>）；<code>allocate_slots</code> 另外保留 lookahead slot 給 drafter 寫自己的 KV。Scheduler 先把 <code>num_computed_tokens</code> 往前推 4（2 → 6）。',
        ms: 1600,
        do(S) { S.hl(['sched', 't2', 'd3', 'd4', 'd5']); S.label('nctV', '6'); S.on('a_down'); S.show('soc'); S.move('soc', [[730, 262], [540, 262]], 1100); S.after(1150, () => S.hide('soc')); }
      },
      {
        t: 'Target 一次 forward 驗 4 個位置', d: '<code>combine_sampled_and_draft_tokens</code> 在 GPU 上把 sat 與 3 個 draft 組成輸入，target 一次 forward 就得到每個位置的下一個 token：on、the、rug，以及最後的 bonus 位置。',
        do(S) { S.on('a_down', false); S.hl(['target', 't2', 'd3', 'd4', 'd5']); S.show(P); S.ping(P); }
      },
      {
        t: 'RejectionSampler 逐位置比對', d: 'on、the 與 target 一致，被接受；mat 被拒絕，改用 target 在該位置的 rug。拒絕發生後，bonus 位置就用不到。本步一次產出 3 個 token。',
        do(S) { S.hl(['rs']); S.paint(['p3', 'p4', 'd3', 'd4'], 't', 'ok'); S.paint('d5', 't', 'hot'); S.paint('p5', 's', 'cob'); S.dim('p6'); S.show([...V, 'res']); }
      },
      {
        t: '在 GPU 上直接回退', d: '<code>post_update</code> 直接在 GPU 上回退 <code>num_computed_tokens</code>，不需要 CPU 同步；mat 寫進 KV cache 的 slot 下一步直接覆寫。序列變成 The cat sat on the rug。',
        do(S) { S.hl([]); S.paint(['t2', 'd3', 'd4'], 's', 'r1'); S.hide(['d5', ...P, ...V, 'res']); S.show('n5'); S.ping('n5'); }
      },
      {
        t: 'Drafter 提出下一步的 draft', d: '接著呼叫 <code>speculator.propose()</code>，在 rug 後面猜出 and、slept、. 三個 draft，同樣留在 GPU。只有 batch 裡有結構化輸出時，draft id 才會非同步拷回 CPU 給 grammar 驗證。',
        do(S) { S.hl(['drafter']); S.show(['e6', 'e7', 'e8']); S.ping(['e6', 'e7', 'e8']); }
      },
      {
        t: 'Scheduler 扣回被拒的 token', d: '<code>update_from_output</code> 執行 <code>num_computed_tokens -= num_rejected</code>（6 → 5），並累計 drafted／accepted 給 <code>vllm:spec_decode_*</code> 指標。下一步再排 rug 加 3 個 draft。',
        ms: 1600,
        do(S) { S.hl(['sched']); S.on('a_up'); S.show('moc'); S.move('moc', [[770, 317], [770, 110]], 1100); S.after(1150, () => { S.hide('moc'); S.label('nctV', '5'); S.show('stat'); }); }
      },
      {
        t: 'Batch 變大就少猜幾個', d: 'Batch 變大後，驗證多出來的計算會吃掉收益。Dynamic SD（v0.24.0）用 <code>num_speculative_tokens_per_batch_size</code> 依 batch size 查表決定 K；adaptive verification（v0.30.0）再依每個 draft slot 的存活機率裁掉不值得驗證的位置。',
        do(S) { S.on('a_up', false); S.hl([]); S.dim(['e7', 'e8']); S.show('kNote'); }
      }
    ]
  });
}
