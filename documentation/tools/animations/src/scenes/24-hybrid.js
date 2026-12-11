{
  const bx = b => 150 + b * 78;
  const pXY = s => [150 + (s % 8) * 78, 220 + Math.floor(s / 8) * 42];
  // physical slot of each group block
  const F = [0, 2, 4, 6, 1, 3, 8, 9], W = [1, 3, 5, 7, -1, -1, 10, 11];
  const stats = (S, g0, g1) => S.label('st', `group 0：${g0} 個　group 1：${g1} 個　空閒 ${16 - g0 - g1} 個`);
  function grow(S, from, to, delay = 0) {
    for (let b = from; b < to; b++) S.after(delay + (b - from) * 180, () => {
      S.show(['x' + b, 'f' + b]); S.paint('p' + F[b], 's', 'cob'); S.ping('p' + F[b], 'cob');
      if (W[b] >= 0) { S.show('w' + b); S.paint('p' + W[b], 's', 'r3'); }
    });
  }
  function release(S, bs) {
    for (const b of bs) { S.v('w' + b, 'g'); S.label('w' + b, 'null'); if (W[b] >= 0) { S.v('p' + W[b], 'n'); S.ping('p' + W[b], 'hot'); } }
  }
  VA.add({
    ch: 'ch-sched', id: 'hybrid', h: 364,
    title: 'Hybrid KV cache：一個池、兩種 attention',
    lead: 'gpt-oss、Gemma 3 這類模型同時有 full attention 與 sliding window 層。Hybrid KV cache manager 讓兩種 attention 共用一個 block 池與同一個 page size，但各自只保留自己需要的 block。圖中視窗大小與 block 數皆為示意。',
    alt: 'full attention 的 block 隨序列一直累積，sliding window 只保留最近一個視窗的 block，視窗外的換成 null 並還回共用池，空出的 block 被 full attention 拿去用',
    ver: [['Hybrid Memory Allocator', 'v0.9.1']],
    build(S) {
      S.text('hx', 24, 45, 'token 位置', { size: 12, cls: 't-mute t-b' });
      for (let b = 0; b < 8; b++) S.box('x' + b, bx(b), 32, 72, 26, `${4 * b}–${4 * b + 3}`, { size: 12, op: b < 2 ? 1 : 0 });
      S.text('g0l', 24, 91, 'full attention\n（group 0）', { size: 12, cls: 't-b' });
      S.text('g1l', 24, 149, 'sliding window\n（group 1）', { size: 12, cls: 't-b' });
      for (let b = 0; b < 8; b++) {
        S.box('f' + b, bx(b), 74, 72, 34, '#' + F[b], { v: 's', c: 'cob', size: 13, op: b < 2 ? 1 : 0 });
        S.box('w' + b, bx(b), 132, 72, 34, W[b] >= 0 ? '#' + W[b] : 'null', { v: W[b] >= 0 ? 's' : 'g', c: 'r3', size: 13, op: b < 2 ? 1 : 0 });
      }
      const win = S.group('win', bx(0), 0);
      const ln = VA.mk('path', { d: 'M0,114 V126 M0,120 H150 M150,114 V126', class: 'ar on' }, win);
      ln.style.fill = 'none';
      S.text('winl', -8, 120, '視窗 W = 8', { anchor: 'end', size: 12, c: 'cob', cls: 't-b', parent: win });
      S.text('ph', 24, 237, '共用 block 池', { size: 12, cls: 't-b' });
      S.text('ph2', 24, 255, '同一 page size', { size: 12, cls: 't-mute' });
      for (let s = 0; s < 16; s++) {
        const own = s < 4 ? (s % 2 ? 'r3' : 'cob') : null;
        S.box('p' + s, ...pXY(s), 72, 34, '#' + s, { v: own ? 's' : 'n', c: own || 'cob', size: 12 });
      }
      S.text('st', 150, 322, 'group 0：2 個　group 1：2 個　空閒 12 個', { size: 13, cls: 't-k' });
      S.text('res', 150, 348, '新請求帶同樣 32 個 token：兩個 group 都接受 → 命中 32', { size: 13, c: 'ok', cls: 't-b', op: 0 });
      S.text('hma', 150, 348, '沒實作 SupportsHMA 的 KV connector 會讓 hybrid manager 自動關閉', { size: 13, c: 'warn', cls: 't-b', op: 0 });
    },
    steps: [
      { t: '兩個 KV cache group 共用一個池', d: '序列目前 8 個 token。Full attention 層（group 0）與 sliding window 層（group 1）各拿 2 個 block，全部來自同一個 block 池。' },
      {
        t: '序列變長，full attention 每個 block 都要留', d: '序列長到 16 個 token。Full attention 每一步都要看全部歷史，group 0 的 block 只增不減；視窗則跟著移到最近 8 個 token。',
        do(S) { grow(S, 2, 4); S.move('win', [[bx(2), 0]], 1200); stats(S, 4, 4); }
      },
      {
        t: 'Sliding window 只留視窗內的 block', d: '下一個 token 只看最近 W 個 token，視窗外的 block 立刻釋放回池，在 block table 裡換成 <code>null_block</code>。',
        do(S) { release(S, [0, 1]); stats(S, 4, 2); }
      },
      {
        t: '空出來的 block 給別人用', d: '序列長到 32 個 token：group 0 拿走剛釋放的 #1、#3 再加兩個新 block，group 1 始終只留 2 個。同樣 32 個 token，full attention 佔 8 個 block，sliding window 只佔 2 個。',
        do(S) {
          S.move('win', [[bx(6), 0]], 1600);
          grow(S, 4, 8); S.after(200, () => { release(S, [2, 3, 4, 5]); S.show(['w4', 'w5']); });
          stats(S, 8, 2);
        }
      },
      {
        t: 'Prefix cache 命中要每個 group 都同意', d: '查 prefix cache 時，每種 attention 依序檢查候選長度，任一種要縮短就全部重來，最後取所有 group 都接受的最長前綴。Sliding window 只要視窗內的 block 還在就能接受。',
        do(S) { S.ping(['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'], 'ok'); S.ping(['w6', 'w7'], 'ok'); S.show('res'); }
      },
      {
        t: 'Mamba 等其他組合也走同一套', d: 'Mamba + full、local chunked attention + full 也用同一個 manager；Mamba 狀態在 block 邊界做 checkpoint，prefix cache 才能從邊界接續。沒有實作 <code>SupportsHMA</code> 的 KV connector（例如 LMCacheConnectorV1）會讓它自動關閉。',
        do(S) { S.hide('res'); S.show('hma'); }
      }
    ]
  });
}
