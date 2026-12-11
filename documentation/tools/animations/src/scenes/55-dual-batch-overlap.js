{
  const U = 1.6, X = t => 130 + t * U;
  const L1C = 106, L1M = 142, L2C = 222, L2M = 258, LH = 30;
  // [start, end, lane, label, variant, colour]
  const NO = [
    [0, 60, 'c', 'Attention', 't', 'cob'], [60, 100, 'm', 'dispatch', 't', 'warn'], [100, 160, 'c', 'Experts', 's', 'cob'], [160, 200, 'm', 'combine', 's', 'warn'],
    [200, 260, 'c', 'Attention', 't', 'cob'], [260, 300, 'm', 'dispatch', 't', 'warn'], [300, 360, 'c', 'Experts', 's', 'cob'], [360, 400, 'm', 'combine', 's', 'warn']
  ];
  const IDLE = [[60, 100], [160, 200], [260, 300], [360, 400]];
  const DB = [
    [0, 30, 'c', 'A', 't', 'r1'], [30, 60, 'c', 'B', 't', 'r2'], [30, 50, 'm', 'A', 't', 'r1'], [60, 90, 'c', 'A', 's', 'r1'], [60, 80, 'm', 'B', 't', 'r2'],
    [90, 120, 'c', 'B', 's', 'r2'], [90, 110, 'm', 'A', 's', 'r1'], [120, 150, 'c', 'A', 't', 'r1'], [120, 140, 'm', 'B', 's', 'r2'], [150, 180, 'c', 'B', 't', 'r2'],
    [150, 170, 'm', 'A', 't', 'r1'], [180, 210, 'c', 'A', 's', 'r1'], [180, 200, 'm', 'B', 't', 'r2'], [210, 240, 'c', 'B', 's', 'r2'], [210, 230, 'm', 'A', 's', 'r1'], [240, 260, 'm', 'B', 's', 'r2']
  ];
  VA.add({
    ch: 'ch-par', id: 'dbo', h: 336,
    title: 'DBO：兩個 micro-batch 輪流算與傳',
    lead: 'MoE 的 all2all 期間 GPU 的計算單元在等。Dual batch overlap 把 batch 切成兩半輪流執行，讓一半在通訊時另一半在計算（時間為示意）。',
    alt: '上方時間軸是沒有 DBO 的兩層 MoE，計算單元在 dispatch 與 combine 時閒置；下方 DBO 把 batch 切成 A、B 兩半交錯執行，總時間縮短',
    ver: [['DBO', 'v0.11.0'], ['--ubatch-size', 'v0.14.0'], ['MRV2 支援', 'v0.30.0'], ['all-reduce-overlap', 'v0.35.0']],
    build(S) {
      S.box('bat', 130, 22, 300, 40, '一個 batch（N 個 token）', { size: 13 });
      S.box('ubA', 130, 22, 146, 40, 'ubatch A（thread 1）', { v: 't', c: 'r1', size: 12, op: 0 });
      S.box('ubB', 130, 22, 146, 40, 'ubatch B（thread 2）', { v: 't', c: 'r2', size: 12, op: 0 });
      S.chip('rq1', 500, 30, 'DP > 1 + EP', { c: 'ok', op: 0 });
      S.chip('rq2', 680, 30, 'DeepEP／nixl_ep／mooncake_ep', { c: 'ok', op: 0 });
      S.chip('rq3', 526, 62, '不支援 LoRA、PP、PCP', { c: 'hot', op: 0 });
      S.text('h1', 20, 92, '無 DBO', { size: 13, cls: 't-b' });
      S.text('h2', 20, 208, 'DBO', { size: 13, cls: 't-b' });
      [['l1c', L1C, '計算'], ['l1m', L1M, '通訊'], ['l2c', L2C, '計算'], ['l2m', L2M, '通訊']].forEach(([id, y, n]) => {
        S.text(id, 20, y + LH / 2, n, { size: 12, cls: 't-mute' });
        S.zone(id + 'z', 128, y - 2, 644, LH + 4, '', 'zN', { rx: 4 });
      });
      NO.forEach(([a, b, ln, n, v, c], k) => S.box('n' + k, X(a), ln === 'c' ? L1C : L1M, (b - a) * U, LH, n, { v, c, size: 12 }));
      IDLE.forEach(([a, b], k) => S.box('id' + k, X(a), L1C, (b - a) * U, LH, '等待', { v: 'g', size: 12 }));
      DB.forEach(([a, b, ln, n, v, c], k) => S.box('d' + k, X(a), ln === 'c' ? L2C : L2M, (b - a) * U, LH, n, { v, c, size: 12, tcls: 't-b', op: 0 }));
      S.arrow('e1', [[X(400), 98], [X(400), 178]], { head: false, cls: 'dash' });
      S.arrow('e2', [[X(260), 214], [X(260), 294]], { head: false, cls: 'dash', op: 0 });
      S.text('gainT', X(260) + 16, L2C + 33, '同樣的工作提早完成\n約少 35%（示意）', { size: 13, cls: 't-b', c: 'ok', op: 0 });
      S.arrow('tax', [[130, 308], [770, 308]]);
      S.text('taxL', 770, 324, '時間（示意）', { anchor: 'end', size: 12, cls: 't-mute' });
      S.text('lg', 130, 324, '淺色 = attention／dispatch，深色 = experts／combine', { size: 12, cls: 't-mute' });
    },
    steps: [
      { t: 'MoE 每層要等兩次 all2all', d: '以兩層 MoE 為例（時間為示意）。沒有 DBO 時，dispatch 與 combine 的 all2all 進行期間，GPU 的計算單元只能空等。' },
      {
        t: '計算單元有一段時間在等', d: '小 batch 的 decode 尤其明顯：all2all 的延遲和計算差不多長，計算單元有很大一段時間閒置。',
        do(S) { const ids = IDLE.map((_, k) => 'id' + k); S.paint(ids, 't', 'hot'); S.ping(ids, 'hot'); }
      },
      {
        t: '切成兩個 micro-batch', d: '開 <code>--enable-dbo</code> 後，<code>UBatchRunner</code> 把 batch 切成兩半，各交給一條 CPU thread。只有 decode 的 batch 超過 <code>--dbo-decode-token-threshold</code>（32）、含 prefill 的超過 <code>--dbo-prefill-token-threshold</code>（512）個 token 才會切。',
        do(S) { S.hide('bat'); S.show(['ubA', 'ubB']); S.at('ubB', 284, 22); }
      },
      {
        t: '輪流：一個算、一個傳', d: 'A 在做 dispatch 時 B 正在算 attention；A 算 experts 時 B 在做 dispatch。兩條 thread 在 dispatch／combine 處交棒，通訊被計算蓋掉。',
        ms: 3200,
        do(S) { DB.map((d, k) => [d[0], k]).sort((p, q) => p[0] - q[0]).forEach(([a, k]) => S.after(a * 10, () => { S.show('d' + k); S.ping('d' + k, 'cob'); })); }
      },
      {
        t: '同樣的工作提早完成', d: '計算單元幾乎不再空等，圖中總時間約少 35%（示意）。DBO 可以 capture full CUDA graph；v0.35.0 起純 TP（DP=1、不開 EP）時改在 all-reduce 處重疊（all-reduce-overlap）。',
        do(S) { S.show(['e2', 'gainT']); S.on(['e1', 'e2'], 'ok'); }
      },
      {
        t: '使用條件', d: 'dispatch-combine-overlap 需要 DP > 1 且開 EP，all2all 須為 DeepEP LL／HT、<code>nixl_ep</code> 或 <code>mooncake_ep</code>（ROCm 另可用 <code>allgather_reducescatter</code>）；也不支援 hybrid 模型、encoder-decoder 與 PIECEWISE CUDA graph。',
        ms: 1800,
        do(S) { ['rq1', 'rq2', 'rq3'].forEach((id, k) => S.after(k * 350, () => S.show(id))); }
      }
    ]
  });
}
