{
  const tokX = (b, j) => 96 + b * 92 + j * 20;
  const bc = b => tokX(b, 0) + 39;
  const RY = { 1: 52, 2: 142, 3: 232 };
  // per request: tokens per block [system prompt blocks..., question blocks...], colour of question tokens, hash labels
  const REQ = {
    1: { blocks: [4, 4, 4, 2], sys: 2, c: 'r1', hashes: ['h0', 'h1', 'h2'] },
    2: { blocks: [4, 4, 3], sys: 2, c: 'r2', hashes: ['h0', 'h1'] },
    3: { blocks: [4, 4], sys: 2, c: 'r4', hashes: ['h0′', 'h1′'] }
  };
  const FQ0 = [[6, 1], [0, 0], [1, 0], [2, 0], [4, 0], [7, 0], [9, 0], [10, 0], [12, 0], [13, 0], [11, 0], [5, 1]];
  const fqX = i => 24 + i * 52;
  function queue(S, ids) {
    ids.forEach((k, i) => S.at('q' + k, fqX(i), 326));
  }
  VA.add({
    ch: 'ch-sched', id: 'prefix', h: 372,
    title: 'Prefix caching：block hash 鏈與 free queue',
    lead: '填滿的 block 以 hash 登記在快取表，前綴相同的新請求直接沿用。Block 被釋放後內容與 hash 還留著，直到從 free queue 頭端被拿去重用時才淘汰。圖中 block 編號與數量皆為示意。',
    alt: '請求的每個 block 依父 block hash 串成 hash 鏈；第二個請求命中相同 system prompt 的 block；請求結束後 block 反序接到 free queue 尾端，配新 block 時從頭端拿並淘汰舊快取',
    ver: [['--prefix-caching-hash-algo', 'v0.8.3'], ['cache_salt', 'v0.9.0'], ['sha256 成為預設 hash', 'v0.11.0']],
    build(S) {
      for (const r of [1, 2, 3]) {
        const q = REQ[r], y = RY[r];
        const row = S.group('row' + r, 0, 0, { op: r === 1 ? 1 : 0 });
        S.box('n' + r, 24, y, 60, 28, 'Req ' + r, { v: 's', c: q.c, size: 13, parent: row });
        q.blocks.forEach((n, b) => {
          for (let j = 0; j < n; j++) S.box(`c${r}${b}${j}`, tokX(b, j), y, 18, 28, '', { v: 't', c: b < q.sys ? 'r3' : q.c, rx: 3, parent: row });
          if (n < 4) S.text(`part${r}`, bc(b), y + 46, '未滿，不算 hash', { anchor: 'middle', size: 12, cls: 't-mute', parent: row });
        });
        q.hashes.forEach((h, b) => {
          S.chip(`h${r}${b}`, bc(b), y + 46, h, { v: 't', c: 'cob', size: 12.5, parent: row });
          if (b > 0) S.arrow(`a${r}${b}`, [[bc(b - 1) + 18, y + 46], [bc(b) - 20, y + 46]], { parent: row });
        });
      }
      S.text('salt', 24, RY[3] + 46, 'cache_salt=B', { size: 12, c: 'r4', cls: 't-b', op: 0 });
      S.text('th', 500, 22, '快取表：block hash → 實體 block', { size: 13, cls: 't-b' });
      const T = [['tX', 'hX → #6　ref 0，可被淘汰', 'g'], ['t0', 'h0 → #3　ref 1', 't'], ['t1', 'h1 → #8　ref 1', 't'], ['t2', 'h2 → #5　ref 1', 't']];
      T.forEach(([id, l, v], i) => S.box(id, 500, 36 + i * 36, 278, 30, l, { v, c: 'cob', size: 13 }));
      S.text('fh', 24, 312, 'free queue（頭端 → 尾端）', { size: 13, cls: 't-b' });
      FQ0.forEach(([k, cached], i) => S.box('q' + k, fqX(i), 326, 46, 30, '#' + k, { v: cached ? 't' : 'n', c: 'grey', size: 12, op: i < 10 ? 1 : 0 }));
      S.chip('f11', 0, 0, '#11', { op: 0, c: 'r1' }); S.chip('f5', 0, 0, '#5', { op: 0, c: 'r1' });
    },
    steps: [
      { t: 'Block hash 串成一條鏈', d: '每個填滿的 block 算 hash(父 block 的 hash, block 內的 token, extra keys)。Extra keys 含 LoRA ID、多模態 hash 與 <code>cache_salt</code>，所以只有前綴也完全相同時才會得到同一個 hash。' },
      { t: '只快取填滿的 block', d: 'Req 1 的最後一個 block 只有 2 個 token，不算 hash、不進快取表，等填滿了才補登記。', do(S) { S.hl(['c130', 'c131']); S.ping(['c130', 'c131'], 'warn'); } },
      {
        t: '同樣的 system prompt 直接命中', d: 'Req 2 前兩個 block 的 hash 等於 h0、h1，<code>get_computed_blocks</code> 直接拿到 #3、#8，ref count 變成 2；只需要計算後面 3 個 token。',
        do(S) {
          S.hl([]); S.show('row2');
          S.paint(['h20', 'h21'], 's', 'ok'); S.on('a21', 'ok');
          S.after(500, () => { S.paint(['t0', 't1'], 't', 'ok'); S.label('t0', 'h0 → #3　ref 2'); S.label('t1', 'h1 → #8　ref 2'); S.ping(['t0', 't1'], 'ok'); });
        }
      },
      {
        t: 'Req 1 結束：block 反序接到 free queue 尾端', d: '#3、#8 還被 Req 2 用著，只有 ref count 歸零的 #11、#5 被釋放，而且依反序接到尾端：越後面的 block 越靠近頭端、越早被淘汰，共用的前綴留得最久。內容與 hash 仍在，之後還能命中。',
        do(S) {
          S.dim('row1'); S.label('t0', 'h0 → #3　ref 1'); S.label('t1', 'h1 → #8　ref 1');
          S.paint(['t0', 't1'], 't', 'cob'); S.v('t2', 'g'); S.label('t2', 'h2 → #5　ref 0，可被淘汰');
          S.show('f11'); S.at('f11', bc(3), RY[1] + 14); S.move('f11', [[fqX(10) + 23, 341]], 1000);
          S.after(250, () => { S.show('f5'); S.at('f5', bc(2), RY[1] + 14); S.move('f5', [[fqX(11) + 23, 341]], 1000); });
          S.after(1300, () => { S.hide(['f11', 'f5']); S.show(['q11', 'q5']); });
        }
      },
      {
        t: '配新 block 從頭端拿，必要時淘汰', d: '下一個要 block 的請求從 free queue 頭端取。拿到的 #6 還帶著舊的 hash（hX），所以先從快取表移除（evict），再交出去重用。',
        do(S) {
          S.paint('q6', 's', 'hot'); S.paint('tX', 't', 'hot'); S.ping(['q6', 'tX'], 'hot');
          S.after(900, () => { S.move('q6', [[fqX(0), 286]], 700); S.hide(['q6', 'tX']); queue(S, [0, 1, 2, 4, 7, 9, 10, 12, 13, 11, 5]); ['t0', 't1', 't2'].forEach((t, i) => S.at(t, 500, 36 + i * 36)); });
        }
      },
      {
        t: 'cache_salt 隔離租戶', d: '另一個租戶帶 <code>cache_salt</code> 送來同樣的 system prompt。Salt 只加進第一個 block 的 extra keys，但 hash 一路往後串，整條鏈都不同，彼此不會命中。',
        do(S) { S.show(['row3', 'salt']); S.paint(['h30', 'h31'], 't', 'hot'); S.on('a31', 'hot'); S.ping(['h30', 'h31'], 'hot'); }
      }
    ]
  });
}
