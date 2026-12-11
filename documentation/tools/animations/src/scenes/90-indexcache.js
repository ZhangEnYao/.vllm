{
  // index_topk_freq = 4 with the default index_skip_topk_offset = 2 (compute_skip_topk_layers)
  const LAYER_COUNT = 10, FULL = [0, 1, 5, 9], SHARED = [2, 3, 4, 6, 7, 8];
  const TOP_K_FIRST_LAYER = [2, 5, 9, 13], TOP_K_SECOND_LAYER = [2, 5, 10, 13];
  const ROW_Y = layer => 34 + layer * 35, ROW_CENTER_Y = layer => ROW_Y(layer) + 13.5;
  const TOKEN_X = token => 452 + token * 20;
  Animations.add({
    chapter: 'chapter-attention', id: 'indexcache', height: 396,
    title: 'IndexCache：讓相鄰層共用 top-k',
    lead: 'DSA 每一層都要先跑 indexer 挑 top-k，但相鄰層挑出來的結果高度相似。IndexCache 只讓部分層計算 top-k，其餘層直接重用。圖中 10 層與 16 個 token 為示意。',
    alternativeText: '10 層中只有 4 層保留 indexer 並把 top-k 寫進共用 buffer，其餘 6 層略過 indexer、直接讀 buffer，indexer 計算與 indexer K cache 都降到 4／10',
    versions: [['DSA sparse MLA（DeepSeek-V3.2）', 'v0.11.0'], ['IndexCache', 'v0.21.0'], ['MTP draft 重用 top-k', 'v0.23.0'], ['HY-V4 自動套用', 'v0.29.0']],
    build(stage) {
      stage.zone('layerZone', 10, 6, 422, 384, '', 'zone-green');
      stage.zone('contextZone', 442, 6, 348, 384, '', 'zone-plain');
      [['header0', 40, '層'], ['header1', 105, 'indexer K cache'], ['header2', 215, 'indexer'], ['header3', 340, 'sparse MLA']].forEach(([id, x, headerText]) => stage.text(id, x, 20, headerText, { anchor: 'middle', size: 12, className: 'text-bold text-muted' }));
      stage.arrow('bus', [[420, 47], [420, 363]], { head: false, opacity: 0 });
      stage.arrow('busBranch', [[420, 178], [450, 178]], { head: false, opacity: 0 });
      for (let layer = 0; layer < LAYER_COUNT; layer++) {
        stage.text('layerLabel' + layer, 40, ROW_CENTER_Y(layer), 'L' + layer, { anchor: 'middle', size: 13, className: 'text-figure' });
        stage.box('keyCache' + layer, 62, ROW_Y(layer), 86, 27, 'K cache', { size: 12 });
        stage.box('indexerBox' + layer, 160, ROW_Y(layer), 110, 27, 'indexer', { size: 12.5 });
        stage.box('sparseAttention' + layer, 280, ROW_Y(layer), 120, 27, 'sparse MLA', { size: 12.5 });
        if (SHARED.includes(layer)) stage.arrow('sharedArrow' + layer, [[420, ROW_CENTER_Y(layer)], [403, ROW_CENTER_Y(layer)]], { opacity: 0 });
      }
      stage.text('contextTitle', 452, 20, 'context KV（示意 16 個 token）', { size: 12, className: 'text-bold text-muted' });
      for (let token = 0; token < 16; token++) {
        stage.box('firstLayerToken' + token, TOKEN_X(token), 34, 17, 22, '', { rx: 3 });
        stage.box('secondLayerToken' + token, TOKEN_X(token), 84, 17, 22, '', { rx: 3, opacity: 0 });
      }
      stage.text('firstLayerLabel', 452, 70, 'L0 挑出的 top-k', { size: 12, className: 'text-muted' });
      stage.text('secondLayerLabel', 452, 120, 'L1 挑出的 top-k：4 個中 3 個相同', { size: 12, className: 'text-muted', opacity: 0 });
      stage.box('buffer', 452, 150, 324, 56, 'topk_indices_buffer\n最近寫入：—', { size: 12.5 });
      stage.text('computeMeterTitle', 452, 234, 'indexer 計算', { size: 12.5 });
      stage.text('computeMeterValue', 776, 234, '10／10 層', { anchor: 'end', size: 13, className: 'text-figure' });
      stage.bar('computeMeter', 452, 246, 324, 14, { fraction: 1, color: 'cobalt' });
      stage.text('cacheMeterTitle', 452, 280, 'indexer K cache', { size: 12.5 });
      stage.text('cacheMeterValue', 776, 280, '10／10 層', { anchor: 'end', size: 13, className: 'text-figure' });
      stage.bar('cacheMeter', 452, 292, 324, 14, { fraction: 1, color: 'series-2' });
      stage.box('risk', 452, 326, 324, 52, 'CUDA 載入路徑可能 KeyError\n讀程式碼的推論，尚未實測', { variant: 'tint', color: 'hot', size: 12.5, opacity: 0 });
      stage.chip('topKChip', 215, ROW_CENTER_Y(0), 'top-k', { opacity: 0 });
      stage.chip('topKChip2', 215, ROW_CENTER_Y(1), 'top-k', { opacity: 0 });
    },
    steps: [
      { title: 'DSA：每層先挑 top-k', description: 'DeepSeek Sparse Attention 的每一層先由 lightning indexer（<code>SparseAttnIndexer</code>）算出每個 query 的 top-k token，sparse MLA 只 attend 這些 token。' },
      {
        title: 'Indexer 選出 top-k', description: 'Indexer 要做投影、FP8 logits、top-k，還要寫自己的 indexer K cache（DSv3.2 每層每 token 132 B），而且每一層都做一次。',
        do(stage) { stage.highlight(['indexerBox0']); stage.paint(TOP_K_FIRST_LAYER.map(token => 'firstLayerToken' + token), 'solid', 'cobalt'); stage.show('topKChip'); stage.move('topKChip', [[340, ROW_CENTER_Y(0)]], 900); stage.after(950, () => { stage.hide('topKChip'); stage.highlight(['sparseAttention0']); }); }
      },
      {
        title: '相鄰層的 top-k 很像', description: '論文（arXiv 2603.12201）觀察到相鄰層挑出的 top-k 高度相似，每層都重算等於重複做同一件事。',
        do(stage) { stage.highlight(['indexerBox1']); stage.show(['secondLayerLabel', ...Array.from({ length: 16 }, (_, token) => 'secondLayerToken' + token)]); TOP_K_SECOND_LAYER.forEach(token => stage.paint('secondLayerToken' + token, 'solid', TOP_K_FIRST_LAYER.includes(token) ? 'cobalt' : 'warning')); }
      },
      {
        title: '開啟 IndexCache：分成 Full 與 Shared 層', description: '以 <code>--hf-overrides \'{"index_topk_freq":4}\'</code> 開啟後，<code>compute_skip_topk_layers()</code> 依 <code>index_skip_topk_offset</code>（預設 2）把 L0、L1、L5、L9 定為 Full，其餘為 Shared；checkpoint 也可用 <code>indexer_types</code> 或 <code>index_topk_pattern</code> 直接指定。',
        milliseconds: 1800,
        do(stage) {
          stage.highlight([]);
          FULL.forEach(layer => { stage.paint('indexerBox' + layer, 'tint', 'cobalt'); stage.label('indexerBox' + layer, 'Full：indexer'); });
          SHARED.forEach((layer, order) => stage.after(order * 120, () => { stage.variant(['indexerBox' + layer, 'keyCache' + layer], 'ghost'); stage.label('indexerBox' + layer, 'Shared：略過'); stage.label('keyCache' + layer, '不註冊'); }));
        }
      },
      {
        title: 'Shared 層直接讀 buffer', description: 'Full 層把 top-k 寫進共用的 <code>topk_indices_buffer</code>；Shared 層不建立 indexer，sparse MLA 直接讀最近一個 Full 層留下的結果。',
        milliseconds: 2000,
        do(stage) {
          stage.show(['bus', 'busBranch', ...SHARED.map(layer => 'sharedArrow' + layer)]);
          stage.show('topKChip2'); stage.move('topKChip2', [[410, ROW_CENTER_Y(1)], [420, ROW_CENTER_Y(1)], [420, 178], [470, 178]], 1200);
          stage.after(1250, () => {
            stage.hide('topKChip2'); stage.label('buffer', 'topk_indices_buffer\n最近寫入：L1');
            stage.on(['busBranch', 'bus', 'sharedArrow2', 'sharedArrow3', 'sharedArrow4']); stage.flow(['bus']); stage.highlight(['buffer', 'sparseAttention2', 'sparseAttention3', 'sparseAttention4']);
          });
        }
      },
      {
        title: '省下的計算與記憶體', description: 'Indexer 成本約降為 1／freq，Shared 層也不註冊 indexer K cache。這是近似選擇：程式註解提醒要驗證長上下文精度，文件沒有實測數字。',
        do(stage) { stage.on(['busBranch', 'bus', 'sharedArrow2', 'sharedArrow3', 'sharedArrow4'], false); stage.highlight([]); stage.fill(['computeMeter', 'cacheMeter'], 0.4); stage.label(['computeMeterValue', 'cacheMeterValue'], '4／10 層'); }
      },
      {
        title: '導入前先實測', description: '讀程式碼的推論，尚未實測：略過 Shared 層 indexer 權重的處理只在 <code>deepseek_v2.py</code>（XPU／CPU 路徑）；CUDA 用的 <code>vllm/models/deepseek_v32/nvidia/model.py</code> 沒有這段，DSv3.2 官方 checkpoint 每層都有 indexer 權重，開 freq > 1 可能在載入時出現 KeyError。',
        do(stage) { stage.show('risk'); stage.ping('risk', 'hot'); SHARED.forEach(layer => { stage.paint('indexerBox' + layer, 'tint', 'hot'); stage.label('indexerBox' + layer, '權重仍在 ckpt'); }); }
      }
    ]
  });
}
