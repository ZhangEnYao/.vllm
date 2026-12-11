{
  const DEC = [1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, '…'];
  const PRE = [1, 2, 4, 8, 16, 24, 32, '…', 192, 224, 256, 320, 384, 448, 512];
  const PX = [30, 180, 290, 440, 550], PW = [140, 100, 140, 100, 140];
  const PL = ['embedding\nQKV proj', 'attention', 'o_proj、MLP\nQKV proj', 'attention', 'o_proj、MLP\n…'];
  const ATT = [1, 3], GR = [0, 2, 4];
  const LX = k => 120 + k * 41;
  const pcs = a => a.map(i => 'pc' + i), pls = a => a.map(i => 'pl' + i);
  const sq = Array.from({ length: 14 }, (_, k) => 'q' + k);
  function mode(S, m) {
    if (m === 'full') { S.paint(pcs([0, 1, 2, 3, 4]), 's', 'cob'); S.hide(pls([0, 1, 2, 3, 4])); S.show(['fb', 'fbt']); return; }
    S.hide(['fb', 'fbt']); S.show(pls([0, 1, 2, 3, 4]));
    if (m === 'pw') { S.paint(pcs(GR), 's', 'cob'); GR.forEach(i => S.label('pl' + i, 'graph')); }
    else { S.paint(pcs(GR), 's', 'warn'); GR.forEach(i => S.label('pl' + i, 'eager')); }
    S.paint(pcs(ATT), 's', 'warn'); ATT.forEach(i => S.label('pl' + i, 'eager'));
  }
  VA.add({
    ch: 'ch-exec', id: 'cudagraph', h: 440,
    title: 'torch.compile 與 CUDA graph：每一步挑一張 graph replay',
    lead: '啟動時先把 forward 編譯並切段，再為一組 batch 大小各擷取一張 CUDA graph；執行時依 batch 的形狀挑最小能容納的那張，補齊大小後 replay。預設模式是 <code>FULL_AND_PIECEWISE</code>。',
    alt: 'forward 在 attention 處切成多段；純 decode 批次 replay 一張 FULL graph，含 prefill 的批次 replay piecewise graph、attention 走 eager，超過上限的批次全部走 eager',
    ver: [['torch.compile 開放使用', 'v0.6.5'], ['CUDA graph 與編譯解耦、FULL 模式', 'v0.10.1'], ['預設 FULL_AND_PIECEWISE', 'v0.11.0'], ['-O0～-O3', 'v0.12.0']],
    build(S) {
      S.zone('zf', 10, 10, 780, 128, 'forward（torch.compile 在 attention 處切開，示意 2 層）', 'zC');
      S.box('fb', 22, 38, 676, 70, '', { v: 'g', op: 0 });
      PX.forEach((x, i) => {
        S.box('pc' + i, x, 44, PW[i], 56, PL[i], { size: 12.5 });
        if (i < 4) S.arrow('pa' + i, [[x + PW[i], 72], [PX[i + 1] - 2, 72]]);
        S.text('pl' + i, x + PW[i] / 2, 120, '', { size: 12, anchor: 'middle', cls: 't-b', op: 0 });
      });
      S.text('fbt', 360, 120, 'FULL graph：整個 forward 一次 replay', { size: 12.5, anchor: 'middle', cls: 't-b', c: 'cob', op: 0 });
      S.zone('zl', 10, 150, 780, 140, '啟動時擷取的 CUDA graph 大小（示意）', 'zN');
      S.text('dl', 24, 196, 'decode\n（請求數）', { size: 12, cls: 't-mute t-b' });
      S.text('plb', 24, 252, 'prefill\n（token 數）', { size: 12, cls: 't-mute t-b' });
      DEC.forEach((v, k) => S.box('d' + k, LX(k), 182, 36, 28, String(v), { size: 12, ...(v === '…' ? { v: 'g' } : {}) }));
      PRE.forEach((v, k) => S.box('p' + k, LX(k), 238, 36, 28, String(v), { size: 12, ...(v === '…' ? { v: 'g' } : {}) }));
      S.zone('zb', 10, 302, 780, 128, '這一步的 batch', 'zN');
      S.text('bdesc', 24, 340, '', { size: 13, cls: 't-b' });
      sq.forEach((id, k) => S.box(id, 24 + k * 24, 356, 20, 22, '', k < 13 ? { v: 's', c: 'cob', rx: 4, op: 0 } : { v: 'g', rx: 4, op: 0 }));
      S.bar('mb', 24, 356, 331, 22, { c: 'r3', f: 1, track: false, op: 0 });
      S.bar('md', 355, 356, 14, 22, { c: 'cob', f: 1, track: false, op: 0 });
      S.box('mp', 369, 356, 23, 22, '', { v: 'g', rx: 3, op: 0 });
      S.bar('bb', 24, 356, 600, 22, { c: 'r3', f: 1, track: false, op: 0 });
      S.text('res', 24, 404, '', { size: 13, cls: 't-b', c: 'cob' });
    },
    steps: [
      { t: '啟動時先編譯、切段、擷取', d: 'Dynamo 擷取 forward，在每個 attention 呼叫處切成 piecewise 子圖，交給 Inductor 與 vLLM 的 fusion pass 編譯；接著為一組 batch 大小各擷取一張 CUDA graph，之後每一步 replay，省下逐一 launch kernel 的 CPU 開銷。' },
      {
        t: '純 decode：replay 一張 FULL graph', d: '全是 decode 的批次依請求數挑最小能容納的 FULL graph：13 個請求補到 14，連 attention 都在 graph 裡一次 replay。',
        do(S) {
          S.label('bdesc', '純 decode：13 個請求'); sq.forEach((id, k) => S.after(k * 40, () => S.show(id)));
          S.after(700, () => { S.paint('d9', 's', 'cob'); S.ping('d9'); mode(S, 'full'); S.label('res', '13 → 補到 14，replay 一張 FULL graph'); });
        }
      },
      {
        t: '含 prefill：piecewise graph', d: '含 prefill 的批次依 token 數挑最小能容納的 piecewise graph：300 個 token 補到 320。attention 在各段 graph 之間以 eager 執行，所以任意長度的 prefill 都能混在同一批。',
        do(S) {
          S.hide(sq); S.v('d9', 'n'); S.label('bdesc', 'prefill 288 + decode 12 = 300 tokens'); S.show(['mb', 'md', 'mp']);
          S.after(500, () => { S.paint('p11', 's', 'cob'); S.ping('p11'); mode(S, 'pw'); S.label('res', '300 → 補到 320，piecewise graph，attention 走 eager'); });
        }
      },
      {
        t: '超過擷取上限：整個走 eager', d: 'Token 數超過最大擷取大小的批次沒有 graph 可用，整個 forward 走 eager。圖中上限以 512 示意，實際依平台而定（例如 SM100 的 prefill graph 預設可到 8192 tokens）；graph 越多越大，擷取越久、KV cache 也越少。',
        do(S) {
          S.hide(['mb', 'md', 'mp']); S.v('p11', 'n'); S.label('bdesc', '比最大擷取大小還大的 prefill'); S.show('bb');
          S.after(400, () => { mode(S, 'eager'); S.label('res', '沒有可用的 graph → 整個 forward 走 eager'); });
        }
      },
      {
        t: 'FULL_DECODE_ONLY 與最佳化等級', d: 'PD 分離的 decode 節點幾乎只跑 decode，可改用 <code>FULL_DECODE_ONLY</code>：不擷取 piecewise graph，省下記憶體與擷取時間，含 prefill 的批次改走 eager。<code>-O0</code> 不編譯也不用 graph，<code>-O1</code> 只用 piecewise，<code>-O2</code>（預設）是 <code>FULL_AND_PIECEWISE</code>。',
        do(S) {
          S.hide('bb'); S.dim(PRE.map((v, k) => 'p' + k)); S.label('bdesc', 'FULL_DECODE_ONLY：同樣 300 tokens 的批次'); S.show(['mb', 'md', 'mp']);
          mode(S, 'eager'); S.label('res', '不擷取 piecewise graph → 含 prefill 的批次走 eager');
        }
      }
    ]
  });
}
