{
  const ranks = [0, 1, 2, 3], RC = i => 'r' + (i + 1), NT = 12;
  const DY = i => 54 + i * 56, KX = j => 100 + j * 36;               // DCP rows / KV cells
  const PY = i => 118 + i * 48, CX = j => 100 + j * 76;              // PCP rows / prompt chunks
  const kv = (i, j) => `kv${i}_${j}`, fk = (i, j) => `fk${i}_${j}`;
  const OWN = j => (j < 4 ? j : 7 - j);                               // PCP rank that owns chunk j
  const MERGE_Y = 155;
  VA.add({
    ch: 'ch-par', id: 'cp', h: 330,
    title: 'Context parallel：DCP 與 PCP',
    lead: '長 context 的兩種切法：DCP 在 decode 時把 KV cache 依 token 分散到各 rank，PCP 把一段長 prompt 的 prefill 切給多組 GPU。',
    alt: 'DCP：4 張卡原本各存一份完整 KV，改成依 token 交錯各存 1/4，decode 時各算 partial attention 再以 LSE 合併；PCP：長 prompt 切成 8 塊，每個 rank 拿頭尾各一塊，KV 再以 all-gather 收齊',
    ver: [['DCP', 'v0.10.2'], ['DCP a2a 合併', 'v0.18.0'], ['PCP', 'v0.12.0', '，仍在開發中'], ['DCP ShardQ', 'v0.35.0']],
    build(S) {
      // DCP
      const D = S.group('D');
      S.text('dh', 100, 32, 'KV cache（每格一個 token，示意 12 個）', { size: 12, cls: 't-mute', parent: D });
      for (const i of ranks) {
        S.box('dg' + i, 16, DY(i), 70, 34, `GPU ${i}`, { size: 13, tcls: 't-b', parent: D });
        for (let j = 0; j < NT; j++) S.box(kv(i, j), KX(j), DY(i) + 2, 30, 30, `t${j}`, { v: 't', c: 'cob', size: 12, rx: 4, parent: D });
        S.box('pa' + i, 560, DY(i), 120, 34, `O${i}、LSE${i}`, { v: 'g', size: 12, parent: D });
        S.arrow('pm' + i, [[680, DY(i) + 17], [698, MERGE_Y]], { parent: D });
        S.chip('q' + i, 93, DY(i) + 17, 'q', { op: 0, parent: D });
        S.chip('o' + i, 620, DY(i) + 17, `O${i}`, { c: RC(i), op: 0, parent: D });
      }
      S.box('mg', 700, MERGE_Y - 40, 84, 80, 'LSE 加權\n合併', { v: 'g', size: 12, parent: D });
      S.text('dupT', 100, 284, '4 張卡各存一份完整 KV：同一份資料重複 4 次', { size: 13, c: 'hot', cls: 't-b', parent: D });
      S.text('okT', 100, 284, '每個 token 只存在一個 rank：KV 容量 × 4，不多用 GPU', { size: 13, c: 'ok', cls: 't-b', op: 0, parent: D });
      // PCP
      const P = S.group('P', 0, 0, { op: 0 });
      S.text('ph', 100, 32, '一段長 prompt 切成 8 塊（PCP=4，示意）', { size: 12, cls: 't-mute', parent: P });
      for (let j = 0; j < 8; j++) S.box('pc' + j, CX(j), 46, 70, 34, `C${j}`, { v: 't', c: 'cob', size: 13, tcls: 't-k', parent: P });
      S.text('qh', 100, 103, '自己的 Q', { size: 12, cls: 't-mute', parent: P });
      S.text('kh', 290, 103, 'KV（all-gather 後）', { size: 12, cls: 't-mute', parent: P });
      for (const i of ranks) {
        S.box('pg' + i, 16, PY(i), 76, 34, `PCP rank ${i}`, { size: 12, tcls: 't-b', parent: P });
        for (let j = 0; j < 8; j++) S.box(fk(i, j), 290 + j * 30, PY(i) + 5, 26, 24, '', { v: 'g', rx: 4, parent: P });
      }
      S.text('gpuT', 560, 205, 'GPU 數 = PCP × TP\n（DCP 不增加 GPU）', { size: 13, cls: 't-b', op: 0, parent: P });
    },
    steps: [
      { t: 'MLA 只有 1 個 KV head：每張卡一份完整 KV', d: 'TP 切不開只有 1 個 head 的 KV：TP=4 時每張卡都存同一份完整的 KV cache，等於 4 份重複（圖中以 12 個 token 示意）。' },
      {
        t: 'DCP：KV 依 token 交錯切分', d: '<code>-dcp 4</code> 重用同一組 TP rank，不多用 GPU。每個 token 的 KV 只存在一個 rank（交錯粒度 <code>--cp-kv-cache-interleave-size</code>，預設 1）；DCP 必須 ≤ TP ÷ KV head 數，例如 DeepSeek-R1 用 <code>-tp 8 -dcp 8</code>。',
        do(S) {
          for (const i of ranks) for (let j = 0; j < NT; j++) {
            if (j % 4 === i) S.paint(kv(i, j), 't', RC(i)); else S.hide(kv(i, j));
          }
          S.hide('dupT'); S.show('okT');
        }
      },
      {
        t: 'Decode：各 rank 算 partial attention', d: '新 token 的 query 送到每個 rank（<code>--dcp-q-replicate</code> 可省掉 query 的 all-gather），各 rank 只對本地那 1/4 的 KV 算 attention，得到 partial 輸出與 LSE（log-sum-exp）。',
        ms: 2000,
        do(S) {
          for (const i of ranks) { S.show('q' + i); S.move('q' + i, [[553, DY(i) + 17]], 1300); }
          S.after(1350, () => { for (const i of ranks) { S.hide('q' + i); S.paint('pa' + i, 't', RC(i)); } });
        }
      },
      {
        t: '以 LSE 加權合併', d: '各 rank 的 partial 結果依 LSE 重新加權後相加，等同對完整 KV 算 attention。合併走 all-gather + reduce-scatter（<code>ag_rs</code>）或 all-to-all（<code>a2a</code>，v0.18.0）；attention backend 必須能回傳 LSE。',
        ms: 1800,
        do(S) {
          S.on(ranks.map(i => 'pm' + i));
          for (const i of ranks) { S.show('o' + i); S.move('o' + i, [[742, MERGE_Y]], 1000); }
          S.after(1050, () => { for (const i of ranks) S.hide('o' + i); S.paint('mg', 's', 'cob'); S.label('mg', 'attention\n輸出'); S.ping('mg'); });
        }
      },
      {
        t: 'PCP：prefill 切成頭尾配對', d: '<code>-pcp 4</code>（v0.12.0，仍在開發中）把一段 prefill 切成 8 塊，rank i 拿第 i 塊和第 7−i 塊（DualChunkSwap），讓 causal attention 的計算量平均；decode 則不切。',
        ms: 2000,
        do(S) {
          S.hide('D'); S.show('P');
          for (let j = 0; j < 8; j++) S.paint('pc' + j, 't', RC(OWN(j)));
          S.after(400, () => ranks.forEach(i => {
            S.move('pc' + i, [[CX(i), 90], [100, PY(i)]], 1100, i * 120);
            S.move('pc' + (7 - i), [[CX(7 - i), 90], [180, PY(i)]], 1100, i * 120);
          }));
        }
      },
      {
        t: 'partial Q、full KV', d: '各 rank 只算自己那兩塊的 Q；新 token 的 KV 以 all-gather 收齊，每個 rank 都看得到完整的 KV（實心格是自己算的，其餘依顏色來自對應的 rank）。PCP 會讓 GPU 數再乘上 PCP（DCP 不會）；MRV2 的 PCP 只支援 MLA。',
        ms: 1800,
        do(S) {
          for (const i of ranks) for (let j = 0; j < 8; j++) S.after(j * 90, () => S.paint(fk(i, j), OWN(j) === i ? 's' : 't', RC(OWN(j))));
          S.after(800, () => S.show('gpuT'));
        }
      }
    ]
  });
}
