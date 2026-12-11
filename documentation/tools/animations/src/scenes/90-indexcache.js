{
  // index_topk_freq = 4 with the default index_skip_topk_offset = 2 (compute_skip_topk_layers)
  const N = 10, FULL = [0, 1, 5, 9], SHARED = [2, 3, 4, 6, 7, 8];
  const TOPA = [2, 5, 9, 13], TOPB = [2, 5, 10, 13];
  const RY = i => 34 + i * 35, CY = i => RY(i) + 13.5;
  const KX = j => 452 + j * 20;
  VA.add({
    ch: 'ch-attn', id: 'indexcache', h: 396,
    title: 'IndexCache：讓相鄰層共用 top-k',
    lead: 'DSA 每一層都要先跑 indexer 挑 top-k，但相鄰層挑出來的結果高度相似。IndexCache 只讓部分層計算 top-k，其餘層直接重用。圖中 10 層與 16 個 token 為示意。',
    alt: '10 層中只有 4 層保留 indexer 並把 top-k 寫進共用 buffer，其餘 6 層略過 indexer、直接讀 buffer，indexer 計算與 indexer K cache 都降到 4／10',
    ver: [['DSA sparse MLA（DeepSeek-V3.2）', 'v0.11.0'], ['IndexCache', 'v0.21.0'], ['MTP draft 重用 top-k', 'v0.23.0'], ['HY-V4 自動套用', 'v0.29.0']],
    build(S) {
      S.zone('zl', 10, 6, 422, 384, '', 'zC');
      S.zone('zr', 442, 6, 348, 384, '', 'zN');
      [['h0', 40, '層'], ['h1', 105, 'indexer K cache'], ['h2', 215, 'indexer'], ['h3', 340, 'sparse MLA']].forEach(([id, x, s]) => S.text(id, x, 20, s, { anchor: 'middle', size: 12, cls: 't-b t-mute' }));
      S.arrow('bus', [[420, 47], [420, 363]], { head: false, op: 0 });
      S.arrow('busb', [[420, 178], [450, 178]], { head: false, op: 0 });
      for (let i = 0; i < N; i++) {
        S.text('ln' + i, 40, CY(i), 'L' + i, { anchor: 'middle', size: 13, cls: 't-k' });
        S.box('kc' + i, 62, RY(i), 86, 27, 'K cache', { size: 12 });
        S.box('ix' + i, 160, RY(i), 110, 27, 'indexer', { size: 12.5 });
        S.box('mla' + i, 280, RY(i), 120, 27, 'sparse MLA', { size: 12.5 });
        if (SHARED.includes(i)) S.arrow('sh' + i, [[420, CY(i)], [403, CY(i)]], { op: 0 });
      }
      S.text('kvt', 452, 20, 'context KV（示意 16 個 token）', { size: 12, cls: 't-b t-mute' });
      for (let j = 0; j < 16; j++) {
        S.box('ka' + j, KX(j), 34, 17, 22, '', { rx: 3 });
        S.box('kb' + j, KX(j), 84, 17, 22, '', { rx: 3, op: 0 });
      }
      S.text('kaL', 452, 70, 'L0 挑出的 top-k', { size: 12, cls: 't-mute' });
      S.text('kbL', 452, 120, 'L1 挑出的 top-k：4 個中 3 個相同', { size: 12, cls: 't-mute', op: 0 });
      S.box('buf', 452, 150, 324, 56, 'topk_indices_buffer\n最近寫入：—', { size: 12.5 });
      S.text('m1t', 452, 234, 'indexer 計算', { size: 12.5 });
      S.text('m1v', 776, 234, '10／10 層', { anchor: 'end', size: 13, cls: 't-k' });
      S.bar('m1', 452, 246, 324, 14, { f: 1, c: 'cob' });
      S.text('m2t', 452, 280, 'indexer K cache', { size: 12.5 });
      S.text('m2v', 776, 280, '10／10 層', { anchor: 'end', size: 13, cls: 't-k' });
      S.bar('m2', 452, 292, 324, 14, { f: 1, c: 'r2' });
      S.box('risk', 452, 326, 324, 52, 'CUDA 載入路徑可能 KeyError\n讀程式碼的推論，尚未實測', { v: 't', c: 'hot', size: 12.5, op: 0 });
      S.chip('tk', 215, CY(0), 'top-k', { op: 0 });
      S.chip('tk2', 215, CY(1), 'top-k', { op: 0 });
    },
    steps: [
      { t: 'DSA：每層先挑 top-k', d: 'DeepSeek Sparse Attention 的每一層先由 lightning indexer（<code>SparseAttnIndexer</code>）算出每個 query 的 top-k token，sparse MLA 只 attend 這些 token。' },
      {
        t: 'Indexer 選出 top-k', d: 'Indexer 要做投影、FP8 logits、top-k，還要寫自己的 indexer K cache（DSv3.2 每層每 token 132 B），而且每一層都做一次。',
        do(S) { S.hl(['ix0']); S.paint(TOPA.map(j => 'ka' + j), 's', 'cob'); S.show('tk'); S.move('tk', [[340, CY(0)]], 900); S.after(950, () => { S.hide('tk'); S.hl(['mla0']); }); }
      },
      {
        t: '相鄰層的 top-k 很像', d: '論文（arXiv 2603.12201）觀察到相鄰層挑出的 top-k 高度相似，每層都重算等於重複做同一件事。',
        do(S) { S.hl(['ix1']); S.show(['kbL', ...Array.from({ length: 16 }, (_, j) => 'kb' + j)]); TOPB.forEach(j => S.paint('kb' + j, 's', TOPA.includes(j) ? 'cob' : 'warn')); }
      },
      {
        t: '開啟 IndexCache：分成 Full 與 Shared 層', d: '以 <code>--hf-overrides \'{"index_topk_freq":4}\'</code> 開啟後，<code>compute_skip_topk_layers()</code> 依 <code>index_skip_topk_offset</code>（預設 2）把 L0、L1、L5、L9 定為 Full，其餘為 Shared；checkpoint 也可用 <code>indexer_types</code> 或 <code>index_topk_pattern</code> 直接指定。',
        ms: 1800,
        do(S) {
          S.hl([]);
          FULL.forEach(i => { S.paint('ix' + i, 't', 'cob'); S.label('ix' + i, 'Full：indexer'); });
          SHARED.forEach((i, k) => S.after(k * 120, () => { S.v(['ix' + i, 'kc' + i], 'g'); S.label('ix' + i, 'Shared：略過'); S.label('kc' + i, '不註冊'); }));
        }
      },
      {
        t: 'Shared 層直接讀 buffer', d: 'Full 層把 top-k 寫進共用的 <code>topk_indices_buffer</code>；Shared 層不建立 indexer，sparse MLA 直接讀最近一個 Full 層留下的結果。',
        ms: 2000,
        do(S) {
          S.show(['bus', 'busb', ...SHARED.map(i => 'sh' + i)]);
          S.show('tk2'); S.move('tk2', [[410, CY(1)], [420, CY(1)], [420, 178], [470, 178]], 1200);
          S.after(1250, () => {
            S.hide('tk2'); S.label('buf', 'topk_indices_buffer\n最近寫入：L1');
            S.on(['busb', 'bus', 'sh2', 'sh3', 'sh4']); S.flow(['bus']); S.hl(['buf', 'mla2', 'mla3', 'mla4']);
          });
        }
      },
      {
        t: '省下的計算與記憶體', d: 'Indexer 成本約降為 1／freq，Shared 層也不註冊 indexer K cache。這是近似選擇：程式註解提醒要驗證長上下文精度，文件沒有實測數字。',
        do(S) { S.on(['busb', 'bus', 'sh2', 'sh3', 'sh4'], false); S.hl([]); S.fill(['m1', 'm2'], 0.4); S.label(['m1v', 'm2v'], '4／10 層'); }
      },
      {
        t: '導入前先實測', d: '讀程式碼的推論，尚未實測：略過 Shared 層 indexer 權重的處理只在 <code>deepseek_v2.py</code>（XPU／CPU 路徑）；CUDA 用的 <code>vllm/models/deepseek_v32/nvidia/model.py</code> 沒有這段，DSv3.2 官方 checkpoint 每層都有 indexer 權重，開 freq > 1 可能在載入時出現 KeyError。',
        do(S) { S.show('risk'); S.ping('risk', 'hot'); SHARED.forEach(i => { S.paint('ix' + i, 't', 'hot'); S.label('ix' + i, '權重仍在 ckpt'); }); }
      }
    ]
  });
}
