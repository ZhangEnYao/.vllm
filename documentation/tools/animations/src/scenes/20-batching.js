{
  // request rows: color, prompt tokens, generated tokens at start, cells to create
  const R = { A: ['r1', 6, 3, 12], B: ['r2', 4, 5, 11], C: ['r3', 20, 0, 22], D: ['r4', 7, 0, 9], E: ['warn', 5, 0, 6] };
  const RY = { A: 92, B: 146, C: 200, D: 254, E: 308 };
  const BUDGET = 16;
  const cid = (r, j) => `c${r}${j}`;
  const cells = (r, a, b) => Array.from({ length: b - a }, (_, i) => cid(r, a + i));
  function budget(S, segs) {
    let i = 0;
    for (const [c, n] of segs) for (let j = 0; j < n; j++, i++) S.paint('bs' + i, 's', c);
    for (; i < BUDGET; i++) S.v('bs' + i, 'n');
    S.label('bused', `已用 ${segs.reduce((a, s) => a + s[1], 0)}／${BUDGET}`);
  }
  const gen = (S, r, j) => { S.paint(cid(r, j), 's', R[r][0]); S.show(cid(r, j)); };
  const done = (S, r, a, b) => S.paint(cells(r, a, b), 't', R[r][0]);
  VA.add({
    ch: 'ch-sched', id: 'batching', h: 384,
    title: 'Continuous batching 與 chunked prefill',
    lead: 'Scheduler 不分 prefill 與 decode：每一步有一個 token 預算（<code>max_num_batched_tokens</code>），讓每個請求已算的 <code>num_computed_tokens</code> 追上它的總 token 數。圖中預算以 16 示意。',
    alt: '每一步的 token 預算先分給 running 的 decode 請求，再把剩下的分給 waiting 的長 prompt；長 prompt 被切成多塊跨步計算',
    ver: [['V1 統一 token 預算排程成為預設', 'v0.8.0'], ['--long-prefill-token-threshold', 'v0.7.3'], ['--performance-mode', 'v0.17.0']],
    build(S) {
      S.text('btitle', 24, 22, '本步 token 預算', { cls: 't-b', size: 13 });
      S.text('bused', 24, 50, `已用 0／${BUDGET}`, { cls: 't-k', size: 15 });
      for (let i = 0; i < BUDGET; i++) S.box('bs' + i, 160 + i * 36, 36, 32, 30, '', {});
      for (const r of Object.keys(R)) {
        const [c, p, o, n] = R[r], y = RY[r];
        const row = S.group('row' + r, 0, 0, { op: r === 'E' ? 0 : 1 });
        S.box('n' + r, 24, y, 44, 34, r, { v: 's', c, parent: row, tcls: 't-k' });
        S.text('s' + r, 78, y + 17, p + o > p && r !== 'C' && r !== 'D' ? 'RUNNING' : 'WAITING', { size: 12, cls: 't-mute t-b', parent: row });
        for (let j = 0; j < n; j++) {
          const vis = j < p + o;
          S.box(cid(r, j), 160 + j * 25, y + 4, 22, 26, '', { v: j < p ? (r === 'A' || r === 'B' ? 't' : 'n') : 's', c, parent: row, op: vis ? 1 : 0, rx: 4 });
        }
      }
      S.text('dnote', 345, RY.D + 17, '預算用完，下一步再排', { size: 12, c: 'hot', op: 0 });
      S.box('lg1', 160, 352, 22, 18, '', { v: 't', c: 'cob', rx: 4 }); S.text('lg1t', 188, 361, 'prompt token（KV 已算）', { size: 12, cls: 't-mute' });
      S.box('lg2', 360, 352, 22, 18, '', { v: 's', c: 'cob', rx: 4 }); S.text('lg2t', 388, 361, '生成的 token', { size: 12, cls: 't-mute' });
      S.box('lg3', 500, 352, 22, 18, '', { cls: 'hl', rx: 4 }); S.text('lg3t', 528, 361, '本步排入', { size: 12, cls: 't-mute' });
      S.box('lg4', 620, 352, 22, 18, '', { rx: 4 }); S.text('lg4t', 648, 361, '尚未計算', { size: 12, cls: 't-mute' });
    },
    steps: [
      { t: '每個請求只有一個進度', d: 'A、B 正在 decode，C（20 個 token 的 prompt）與 D 剛進 WAITING。Scheduler 只看每個請求還差多少 token 沒算。' },
      { t: '先排 RUNNING：A、B 各 1 個 token', d: 'Decode 的請求每步只需要 1 個 token：算上一步生成那個 token 的 KV，順便產生下一個。', do(S) { budget(S, [['r1', 1], ['r2', 1]]); S.hl([cid('A', 8), cid('B', 8)]); } },
      {
        t: '再排 WAITING：C 只拿到剩下的 14 個', d: '預算剩 14，C 的 prompt 被切成一塊先算 14 個 token，這就是 chunked prefill。預算用完，D 這一步排不進來。',
        do(S) { budget(S, [['r1', 1], ['r2', 1], ['r3', 14]]); S.hl([cid('A', 8), cid('B', 8), ...cells('C', 0, 14)]); S.label('sC', 'RUNNING'); S.show('dnote'); }
      },
      {
        t: 'Forward 完成', d: 'A、B 各多生成 1 個 token；C 算完 14／20，prompt 還沒算完，這一步不會產生輸出 token。',
        do(S) { S.hl([]); budget(S, []); gen(S, 'A', 9); gen(S, 'B', 9); done(S, 'C', 0, 14); }
      },
      {
        t: '下一步：C 補完 6 個，D 也排進來', d: 'Running 的 A、B 各 1、C 剩下的 6 個先排，再從 waiting 接 D 的 7 個，共用 15／16。',
        do(S) { S.hide('dnote'); budget(S, [['r1', 1], ['r2', 1], ['r3', 6], ['r4', 7]]); S.hl([cid('A', 9), cid('B', 9), ...cells('C', 14, 20), ...cells('D', 0, 7)]); S.label('sD', 'RUNNING'); }
      },
      {
        t: 'C、D 取樣出第一個 token，B 結束', d: 'Prompt 算完的那一步就會取樣出第一個 token，TTFT 量的就是到這個 token 送回 client 的時間。B 生成了 EOS，請求完成並釋放 KV block；新請求 E 進入 WAITING。',
        do(S) {
          S.hl([]); budget(S, []);
          done(S, 'C', 14, 20); done(S, 'D', 0, 7); gen(S, 'C', 20); gen(S, 'D', 7); gen(S, 'A', 10); gen(S, 'B', 10);
          S.label('sB', 'FINISHED'); S.dim('rowB'); S.show('rowE'); S.label('sE', 'WAITING');
        }
      },
      {
        t: '請求隨時進出，不必等整批結束', d: '下一步排 A、C、D 各 1 個 token，再加 E 的整段 prompt。<code>--long-prefill-token-threshold</code> 可以限制單一長 prompt 每步吃掉的 token 數，避免它拖慢其他請求的 TTFT。',
        do(S) { S.hide('rowB'); budget(S, [['r1', 1], ['r3', 1], ['r4', 1], ['warn', 5]]); S.hl([cid('A', 10), cid('C', 20), cid('D', 7), ...cells('E', 0, 5)]); S.label('sE', 'RUNNING'); }
      }
    ]
  });
}
