{
  const ranks = [0, 1, 2, 3], RANK_COLOR = rank => 'series-' + (rank + 1), TOKEN_COUNT = 12;
  const DECODE_ROW_Y = rank => 54 + rank * 56, KEY_VALUE_CELL_X = token => 100 + token * 36;               // DCP rows / KV cells
  const PREFILL_ROW_Y = rank => 118 + rank * 48, CHUNK_X = chunk => 100 + chunk * 76;              // PCP rows / prompt chunks
  const keyValueCell = (rank, column) => `keyValueCell${rank}_${column}`, fullKeyValueCell = (rank, column) => `fullKeyValueCell${rank}_${column}`;
  const CHUNK_OWNER = chunk => (chunk < 4 ? chunk : 7 - chunk);                               // PCP rank that owns the chunk
  const MERGE_Y = 155;
  Animations.add({
    chapter: 'chapter-parallelism', id: 'context-parallelism', height: 330,
    title: 'Context parallel：DCP 與 PCP',
    lead: '長 context 的兩種切法：DCP 在 decode 時把 KV cache 依 token 分散到各 rank，PCP 把一段長 prompt 的 prefill 切給多組 GPU。',
    alternativeText: 'DCP：4 張卡原本各存一份完整 KV，改成依 token 交錯各存 1/4，decode 時各算 partial attention 再以 LSE 合併；PCP：長 prompt 切成 8 塊，每個 rank 拿頭尾各一塊，KV 再以 all-gather 收齊',
    versions: [['DCP', 'v0.10.2'], ['DCP a2a 合併', 'v0.18.0'], ['PCP', 'v0.12.0', '，仍在開發中'], ['DCP ShardQ', 'v0.35.0']],
    build(stage) {
      // DCP
      const DECODE_GROUP = stage.group('decodeGroup');
      stage.text('decodeHeading', 100, 32, 'KV cache（每格一個 token，示意 12 個）', { size: 12, className: 'text-muted', parent: DECODE_GROUP });
      for (const rank of ranks) {
        stage.box('decodeGpu' + rank, 16, DECODE_ROW_Y(rank), 70, 34, `GPU ${rank}`, { size: 13, textClass: 'text-bold', parent: DECODE_GROUP });
        for (let token = 0; token < TOKEN_COUNT; token++) stage.box(keyValueCell(rank, token), KEY_VALUE_CELL_X(token), DECODE_ROW_Y(rank) + 2, 30, 30, `t${token}`, { variant: 'tint', color: 'cobalt', size: 12, rx: 4, parent: DECODE_GROUP });
        stage.box('partialAttention' + rank, 560, DECODE_ROW_Y(rank), 120, 34, `O${rank}、LSE${rank}`, { variant: 'ghost', size: 12, parent: DECODE_GROUP });
        stage.arrow('mergeArrow' + rank, [[680, DECODE_ROW_Y(rank) + 17], [698, MERGE_Y]], { parent: DECODE_GROUP });
        stage.chip('query' + rank, 93, DECODE_ROW_Y(rank) + 17, 'q', { opacity: 0, parent: DECODE_GROUP });
        stage.chip('output' + rank, 620, DECODE_ROW_Y(rank) + 17, `O${rank}`, { color: RANK_COLOR(rank), opacity: 0, parent: DECODE_GROUP });
      }
      stage.box('merge', 700, MERGE_Y - 40, 84, 80, 'LSE 加權\n合併', { variant: 'ghost', size: 12, parent: DECODE_GROUP });
      stage.text('duplicateText', 100, 284, '4 張卡各存一份完整 KV：同一份資料重複 4 次', { size: 13, color: 'hot', className: 'text-bold', parent: DECODE_GROUP });
      stage.text('shardedText', 100, 284, '每個 token 只存在一個 rank：KV 容量 × 4，不多用 GPU', { size: 13, color: 'success', className: 'text-bold', opacity: 0, parent: DECODE_GROUP });
      // PCP
      const PREFILL_GROUP = stage.group('prefillGroup', 0, 0, { opacity: 0 });
      stage.text('prefillHeading', 100, 32, '一段長 prompt 切成 8 塊（PCP=4，示意）', { size: 12, className: 'text-muted', parent: PREFILL_GROUP });
      for (let chunk = 0; chunk < 8; chunk++) stage.box('promptChunk' + chunk, CHUNK_X(chunk), 46, 70, 34, `C${chunk}`, { variant: 'tint', color: 'cobalt', size: 13, textClass: 'text-figure', parent: PREFILL_GROUP });
      stage.text('queryHeading', 100, 103, '自己的 Q', { size: 12, className: 'text-muted', parent: PREFILL_GROUP });
      stage.text('keyValueHeading', 290, 103, 'KV（all-gather 後）', { size: 12, className: 'text-muted', parent: PREFILL_GROUP });
      for (const rank of ranks) {
        stage.box('prefillGpu' + rank, 16, PREFILL_ROW_Y(rank), 76, 34, `PCP rank ${rank}`, { size: 12, textClass: 'text-bold', parent: PREFILL_GROUP });
        for (let chunk = 0; chunk < 8; chunk++) stage.box(fullKeyValueCell(rank, chunk), 290 + chunk * 30, PREFILL_ROW_Y(rank) + 5, 26, 24, '', { variant: 'ghost', rx: 4, parent: PREFILL_GROUP });
      }
      stage.text('gpuText', 560, 205, 'GPU 數 = PCP × TP\n（DCP 不增加 GPU）', { size: 13, className: 'text-bold', opacity: 0, parent: PREFILL_GROUP });
    },
    steps: [
      { title: 'MLA 只有 1 個 KV head：每張卡一份完整 KV', description: 'TP 切不開只有 1 個 head 的 KV：TP=4 時每張卡都存同一份完整的 KV cache，等於 4 份重複（圖中以 12 個 token 示意）。' },
      {
        title: 'DCP：KV 依 token 交錯切分', description: '<code>-dcp 4</code> 重用同一組 TP rank，不多用 GPU。每個 token 的 KV 只存在一個 rank（交錯粒度 <code>--cp-kv-cache-interleave-size</code>，預設 1）；DCP 必須 ≤ TP ÷ KV head 數，例如 DeepSeek-R1 用 <code>-tp 8 -dcp 8</code>。',
        do(stage) {
          for (const rank of ranks) for (let token = 0; token < TOKEN_COUNT; token++) {
            if (token % 4 === rank) stage.paint(keyValueCell(rank, token), 'tint', RANK_COLOR(rank)); else stage.hide(keyValueCell(rank, token));
          }
          stage.hide('duplicateText'); stage.show('shardedText');
        }
      },
      {
        title: 'Decode：各 rank 算 partial attention', description: '新 token 的 query 送到每個 rank（<code>--dcp-q-replicate</code> 可省掉 query 的 all-gather），各 rank 只對本地那 1/4 的 KV 算 attention，得到 partial 輸出與 LSE（log-sum-exp）。',
        milliseconds: 2000,
        do(stage) {
          for (const rank of ranks) { stage.show('query' + rank); stage.move('query' + rank, [[553, DECODE_ROW_Y(rank) + 17]], 1300); }
          stage.after(1350, () => { for (const rank of ranks) { stage.hide('query' + rank); stage.paint('partialAttention' + rank, 'tint', RANK_COLOR(rank)); } });
        }
      },
      {
        title: '以 LSE 加權合併', description: '各 rank 的 partial 結果依 LSE 重新加權後相加，等同對完整 KV 算 attention。合併走 all-gather + reduce-scatter（<code>ag_rs</code>）或 all-to-all（<code>a2a</code>，v0.18.0）；attention backend 必須能回傳 LSE。',
        milliseconds: 1800,
        do(stage) {
          stage.on(ranks.map(rank => 'mergeArrow' + rank));
          for (const rank of ranks) { stage.show('output' + rank); stage.move('output' + rank, [[742, MERGE_Y]], 1000); }
          stage.after(1050, () => { for (const rank of ranks) stage.hide('output' + rank); stage.paint('merge', 'solid', 'cobalt'); stage.label('merge', 'attention\n輸出'); stage.ping('merge'); });
        }
      },
      {
        title: 'PCP：prefill 切成頭尾配對', description: '<code>-pcp 4</code>（v0.12.0，仍在開發中）把一段 prefill 切成 8 塊，rank i 拿第 i 塊和第 7−i 塊（DualChunkSwap），讓 causal attention 的計算量平均；decode 則不切。',
        milliseconds: 2000,
        do(stage) {
          stage.hide('decodeGroup'); stage.show('prefillGroup');
          for (let chunk = 0; chunk < 8; chunk++) stage.paint('promptChunk' + chunk, 'tint', RANK_COLOR(CHUNK_OWNER(chunk)));
          stage.after(400, () => ranks.forEach(rank => {
            stage.move('promptChunk' + rank, [[CHUNK_X(rank), 90], [100, PREFILL_ROW_Y(rank)]], 1100, rank * 120);
            stage.move('promptChunk' + (7 - rank), [[CHUNK_X(7 - rank), 90], [180, PREFILL_ROW_Y(rank)]], 1100, rank * 120);
          }));
        }
      },
      {
        title: 'partial Q、full KV', description: '各 rank 只算自己那兩塊的 Q；新 token 的 KV 以 all-gather 收齊，每個 rank 都看得到完整的 KV（實心格是自己算的，其餘依顏色來自對應的 rank）。PCP 會讓 GPU 數再乘上 PCP（DCP 不會）；MRV2 的 PCP 只支援 MLA。',
        milliseconds: 1800,
        do(stage) {
          for (const rank of ranks) for (let chunk = 0; chunk < 8; chunk++) stage.after(chunk * 90, () => stage.paint(fullKeyValueCell(rank, chunk), CHUNK_OWNER(chunk) === rank ? 'solid' : 'tint', RANK_COLOR(CHUNK_OWNER(chunk))));
          stage.after(800, () => stage.show('gpuText'));
        }
      }
    ]
  });
}
