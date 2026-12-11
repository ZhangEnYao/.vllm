{
  const DECODE_SIZES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, '…'];
  const PREFILL_SIZES = [1, 2, 4, 8, 16, 24, 32, '…', 192, 224, 256, 320, 384, 448, 512];
  const PIECE_X = [30, 180, 290, 440, 550], PIECE_WIDTH = [140, 100, 140, 100, 140];
  const PIECE_LABELS = ['embedding\nQKV proj', 'attention', 'o_proj、MLP\nQKV proj', 'attention', 'o_proj、MLP\n…'];
  const ATTENTION_PIECES = [1, 3], GRAPH_PIECES = [0, 2, 4];
  const SIZE_X = position => 120 + position * 41;
  const pieceIds = pieceIndices => pieceIndices.map(pieceIndex => 'piece' + pieceIndex), pieceLabelIds = pieceIndices => pieceIndices.map(pieceIndex => 'pieceLabel' + pieceIndex);
  const requestSquareIds = Array.from({ length: 14 }, (_, position) => 'requestSquare' + position);
  function mode(stage, modeName) {
    if (modeName === 'full') { stage.paint(pieceIds([0, 1, 2, 3, 4]), 'solid', 'cobalt'); stage.hide(pieceLabelIds([0, 1, 2, 3, 4])); stage.show(['fullGraphBox', 'fullGraphText']); return; }
    stage.hide(['fullGraphBox', 'fullGraphText']); stage.show(pieceLabelIds([0, 1, 2, 3, 4]));
    if (modeName === 'piecewise') { stage.paint(pieceIds(GRAPH_PIECES), 'solid', 'cobalt'); GRAPH_PIECES.forEach(pieceIndex => stage.label('pieceLabel' + pieceIndex, 'graph')); }
    else { stage.paint(pieceIds(GRAPH_PIECES), 'solid', 'warning'); GRAPH_PIECES.forEach(pieceIndex => stage.label('pieceLabel' + pieceIndex, 'eager')); }
    stage.paint(pieceIds(ATTENTION_PIECES), 'solid', 'warning'); ATTENTION_PIECES.forEach(pieceIndex => stage.label('pieceLabel' + pieceIndex, 'eager'));
  }
  Animations.add({
    chapter: 'chapter-execution', id: 'cudagraph', height: 440,
    title: 'torch.compile 與 CUDA graph：每一步挑一張 graph replay',
    lead: '啟動時先把 forward 編譯並切段，再為一組 batch 大小各擷取一張 CUDA graph；執行時依 batch 的形狀挑最小能容納的那張，補齊大小後 replay。預設模式是 <code>FULL_AND_PIECEWISE</code>。',
    alternativeText: 'forward 在 attention 處切成多段；純 decode 批次 replay 一張 FULL graph，含 prefill 的批次 replay piecewise graph、attention 走 eager，超過上限的批次全部走 eager',
    versions: [['torch.compile 開放使用', 'v0.6.5'], ['CUDA graph 與編譯解耦、FULL 模式', 'v0.10.1'], ['預設 FULL_AND_PIECEWISE', 'v0.11.0'], ['-O0～-O3', 'v0.12.0']],
    build(stage) {
      stage.zone('forwardZone', 10, 10, 780, 128, 'forward（torch.compile 在 attention 處切開，示意 2 層）', 'zone-green');
      stage.box('fullGraphBox', 22, 38, 676, 70, '', { variant: 'ghost', opacity: 0 });
      PIECE_X.forEach((x, pieceIndex) => {
        stage.box('piece' + pieceIndex, x, 44, PIECE_WIDTH[pieceIndex], 56, PIECE_LABELS[pieceIndex], { size: 12.5 });
        if (pieceIndex < 4) stage.arrow('pieceArrow' + pieceIndex, [[x + PIECE_WIDTH[pieceIndex], 72], [PIECE_X[pieceIndex + 1] - 2, 72]]);
        stage.text('pieceLabel' + pieceIndex, x + PIECE_WIDTH[pieceIndex] / 2, 120, '', { size: 12, anchor: 'middle', className: 'text-bold', opacity: 0 });
      });
      stage.text('fullGraphText', 360, 120, 'FULL graph：整個 forward 一次 replay', { size: 12.5, anchor: 'middle', className: 'text-bold', color: 'cobalt', opacity: 0 });
      stage.zone('captureSizesZone', 10, 150, 780, 140, '啟動時擷取的 CUDA graph 大小（示意）', 'zone-plain');
      stage.text('decodeLabel', 24, 196, 'decode\n（請求數）', { size: 12, className: 'text-muted text-bold' });
      stage.text('prefillLabel', 24, 252, 'prefill\n（token 數）', { size: 12, className: 'text-muted text-bold' });
      DECODE_SIZES.forEach((captureSize, position) => stage.box('decodeSize' + position, SIZE_X(position), 182, 36, 28, String(captureSize), { size: 12, ...(captureSize === '…' ? { variant: 'ghost' } : {}) }));
      PREFILL_SIZES.forEach((captureSize, position) => stage.box('prefillSize' + position, SIZE_X(position), 238, 36, 28, String(captureSize), { size: 12, ...(captureSize === '…' ? { variant: 'ghost' } : {}) }));
      stage.zone('batchZone', 10, 302, 780, 128, '這一步的 batch', 'zone-plain');
      stage.text('batchDescription', 24, 340, '', { size: 13, className: 'text-bold' });
      requestSquareIds.forEach((id, position) => stage.box(id, 24 + position * 24, 356, 20, 22, '', position < 13 ? { variant: 'solid', color: 'cobalt', rx: 4, opacity: 0 } : { variant: 'ghost', rx: 4, opacity: 0 }));
      stage.bar('mixedPrefillBar', 24, 356, 331, 22, { color: 'series-3', fraction: 1, track: false, opacity: 0 });
      stage.bar('mixedDecodeBar', 355, 356, 14, 22, { color: 'cobalt', fraction: 1, track: false, opacity: 0 });
      stage.box('mixedPadding', 369, 356, 23, 22, '', { variant: 'ghost', rx: 3, opacity: 0 });
      stage.bar('oversizedBatchBar', 24, 356, 600, 22, { color: 'series-3', fraction: 1, track: false, opacity: 0 });
      stage.text('result', 24, 404, '', { size: 13, className: 'text-bold', color: 'cobalt' });
    },
    steps: [
      { title: '啟動時先編譯、切段、擷取', description: 'Dynamo 擷取 forward，在每個 attention 呼叫處切成 piecewise 子圖，交給 Inductor 與 vLLM 的 fusion pass 編譯；接著為一組 batch 大小各擷取一張 CUDA graph，之後每一步 replay，省下逐一 launch kernel 的 CPU 開銷。' },
      {
        title: '純 decode：replay 一張 FULL graph', description: '全是 decode 的批次依請求數挑最小能容納的 FULL graph：13 個請求補到 14，連 attention 都在 graph 裡一次 replay。',
        do(stage) {
          stage.label('batchDescription', '純 decode：13 個請求'); requestSquareIds.forEach((id, position) => stage.after(position * 40, () => stage.show(id)));
          stage.after(700, () => { stage.paint('decodeSize9', 'solid', 'cobalt'); stage.ping('decodeSize9'); mode(stage, 'full'); stage.label('result', '13 → 補到 14，replay 一張 FULL graph'); });
        }
      },
      {
        title: '含 prefill：piecewise graph', description: '含 prefill 的批次依 token 數挑最小能容納的 piecewise graph：300 個 token 補到 320。attention 在各段 graph 之間以 eager 執行，所以任意長度的 prefill 都能混在同一批。',
        do(stage) {
          stage.hide(requestSquareIds); stage.variant('decodeSize9', 'neutral'); stage.label('batchDescription', 'prefill 288 + decode 12 = 300 tokens'); stage.show(['mixedPrefillBar', 'mixedDecodeBar', 'mixedPadding']);
          stage.after(500, () => { stage.paint('prefillSize11', 'solid', 'cobalt'); stage.ping('prefillSize11'); mode(stage, 'piecewise'); stage.label('result', '300 → 補到 320，piecewise graph，attention 走 eager'); });
        }
      },
      {
        title: '超過擷取上限：整個走 eager', description: 'Token 數超過最大擷取大小的批次沒有 graph 可用，整個 forward 走 eager。圖中上限以 512 示意，實際依平台而定（例如 SM100 的 prefill graph 預設可到 8192 tokens）；graph 越多越大，擷取越久、KV cache 也越少。',
        do(stage) {
          stage.hide(['mixedPrefillBar', 'mixedDecodeBar', 'mixedPadding']); stage.variant('prefillSize11', 'neutral'); stage.label('batchDescription', '比最大擷取大小還大的 prefill'); stage.show('oversizedBatchBar');
          stage.after(400, () => { mode(stage, 'eager'); stage.label('result', '沒有可用的 graph → 整個 forward 走 eager'); });
        }
      },
      {
        title: 'FULL_DECODE_ONLY 與最佳化等級', description: 'PD 分離的 decode 節點幾乎只跑 decode，可改用 <code>FULL_DECODE_ONLY</code>：不擷取 piecewise graph，省下記憶體與擷取時間，含 prefill 的批次改走 eager。<code>-O0</code> 不編譯也不用 graph，<code>-O1</code> 只用 piecewise，<code>-O2</code>（預設）是 <code>FULL_AND_PIECEWISE</code>。',
        do(stage) {
          stage.hide('oversizedBatchBar'); stage.dim(PREFILL_SIZES.map((captureSize, position) => 'prefillSize' + position)); stage.label('batchDescription', 'FULL_DECODE_ONLY：同樣 300 tokens 的批次'); stage.show(['mixedPrefillBar', 'mixedDecodeBar', 'mixedPadding']);
          mode(stage, 'eager'); stage.label('result', '不擷取 piecewise graph → 含 prefill 的批次走 eager');
        }
      }
    ]
  });
}
