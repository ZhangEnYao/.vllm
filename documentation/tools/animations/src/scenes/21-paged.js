{
  const BS = 4;
  const tokX = (b, j) => 72 + b * 88 + j * 20;
  const poolXY = k => [470 + (k % 6) * 52, 44 + Math.floor(k / 6) * 46];
  const poolC = k => { const [x, y] = poolXY(k); return [x + 23, y + 20]; };
  const ROW = { A: 44, B: 170 };
  const MAP = { A: [7, 2, 13, 19], B: [4, 9] };
  const tabC = (r, b) => [tokX(b, 0) + 39, ROW[r] + 68];
  function alloc(S, r, b, chip, delay = 0) {
    const k = MAP[r][b], c = r === 'A' ? 'r1' : 'r2';
    S.after(delay, () => {
      S.show(chip); S.at(chip, ...poolC(k)); S.label(chip, '#' + k);
      S.move(chip, [tabC(r, b)], 900);
      S.paint('p' + k, 's', c); S.ping('p' + k, c);
    });
    S.after(delay + 950, () => { S.hide(chip); S.show(`t${r}${b}`); });
  }
  VA.add({
    ch: 'ch-sched', id: 'paged', h: 340,
    title: 'PagedAttention：block table 與實體 KV block',
    lead: 'KV cache 切成固定大小的 block，請求的邏輯 block 透過 block table 對到池裡任意位置的實體 block。圖中每個 block 放 4 個 token 示意；程式在未指定時以 64 為預設 <code>block_size</code>，attention backend 可改用自己偏好的大小。',
    alt: '請求 A 與 B 的 token 依序填進邏輯 block，block table 把每個邏輯 block 對到 GPU 實體 block 池中不連續的位置；A 結束後 block 還回 free queue',
    ver: [['V1 引擎成為預設', 'v0.8.0'], ['--kv-cache-memory-bytes', 'v0.10.2'], ['--enable-extensible-kv-cache', 'v0.34.0']],
    build(S) {
      S.text('hL', 24, 22, '請求的邏輯 block 與 block table', { size: 13, cls: 't-b' });
      S.text('hR', 470, 22, 'GPU 上的實體 KV block 池', { size: 13, cls: 't-b' });
      for (const r of ['A', 'B']) {
        const y = ROW[r], c = r === 'A' ? 'r1' : 'r2', nb = MAP[r].length, init = r === 'A' ? 10 : 6;
        const row = S.group('row' + r, 0, 0, { op: r === 'A' ? 1 : 0 });
        S.box('n' + r, 24, y, 36, 28, r, { v: 's', c, parent: row, tcls: 't-k' });
        for (let i = 0; i < nb * BS; i++) {
          const b = Math.floor(i / BS), j = i % BS;
          S.box(`${r}T${i}`, tokX(b, j), y, 18, 28, '', { v: 't', c, rx: 3, parent: row, op: i < init ? 1 : 0 });
        }
        for (let b = 0; b < nb; b++) {
          S.text(`cap${r}${b}`, tokX(b, 0) + 39, y + 42, `邏輯 block ${b}`, { anchor: 'middle', size: 12, cls: 't-mute', parent: row });
          const shown = r === 'A' ? b < 3 : true;
          S.box(`t${r}${b}`, tokX(b, 0), y + 54, 78, 28, `→ #${MAP[r][b]}`, { v: 't', c, size: 13, tcls: 't-k', parent: row, op: shown ? 1 : 0 });
        }
      }
      for (let k = 0; k < 24; k++) {
        const own = MAP.A.slice(0, 3).includes(k);
        S.box('p' + k, ...poolXY(k), 46, 40, '#' + k, { v: own ? 's' : 'n', c: 'r1', size: 12 });
      }
      S.text('free', 470, 246, 'free queue：21 個空閒 block', { size: 13, cls: 't-k' });
      S.text('slot1', 24, 292, 'slot = block_table[p ÷ 4] × 4 + p mod 4', { size: 13, cls: 't-k', op: 0 });
      S.text('slot2', 24, 316, 'B 的 p = 6 → block_table[1] = #9 → 9 × 4 + 2 = 38', { size: 13, c: 'cob', op: 0 });
      S.chip('fly', 0, 0, '#0', { op: 0 }); S.chip('fly2', 0, 0, '#0', { op: 0, c: 'r2' }); S.chip('fly3', 0, 0, '#0', { op: 0, c: 'r2' });
      S.chip('sl', 0, 0, 'slot 38', { op: 0, c: 'r2' });
    },
    steps: [
      { t: '請求的 KV 放在不連續的 block', d: 'A 的 10 個 token 佔 3 個邏輯 block；block table 把它們對到池裡的 #7、#2、#13，實體位置不必連續。' },
      { t: 'Decode 先填滿最後一個 block', d: '第 11、12 個 token 寫進邏輯 block 2 剩下的兩格，不需要新的實體 block。', do(S) { S.show(['AT10', 'AT11']); S.hl(['AT10', 'AT11']); } },
      {
        t: '填滿了才配新 block', d: '第 13 個 token 需要邏輯 block 3：<code>allocate_slots</code> 從 free queue 拿一個空 block（#19），寫進 block table。',
        do(S) { S.show('AT12'); S.hl(['AT12']); alloc(S, 'A', 3, 'fly'); S.label('free', 'free queue：20 個空閒 block'); }
      },
      {
        t: 'B 的 block 與 A 交錯', d: 'B 的 6 個 token 拿到 #4、#9。不同請求的 block 在池裡交錯存放，各自靠 block table 找回來，所以不需要整段連續的記憶體。',
        do(S) { S.hl([]); S.show('rowB'); S.hide(['tB0', 'tB1']); alloc(S, 'B', 0, 'fly2'); alloc(S, 'B', 1, 'fly3', 250); S.label('free', 'free queue：18 個空閒 block'); }
      },
      {
        t: 'slot_mapping：新 token 的 KV 寫到哪', d: 'Worker 每步在 GPU 上算出 <code>slot_mapping</code>：位置 p 的 KV 寫進 block_table[p ÷ 4] 那個 block 的第 p mod 4 格。B 的第 7 個 token（p = 6）落在 #9 的第 3 格。',
        do(S) {
          S.show(['BT6', 'slot1', 'slot2']); S.hl(['BT6']);
          S.show('sl'); S.at('sl', tokX(1, 2) + 9, ROW.B - 10); S.move('sl', [[poolC(9)[0], 87]], 1000); S.after(1000, () => S.ping('p9', 'r2'));
        }
      },
      {
        t: '請求結束，block 還回 free queue', d: 'A 完成後 4 個 block 全部還回 free queue，下一個請求就能拿去用。開啟 prefix caching 時內容還會留著等命中，見下一個場景。',
        do(S) {
          S.hl([]); S.hide('sl'); S.dim('rowA');
          MAP.A.forEach((k, i) => S.after(i * 150, () => { S.v('p' + k, 'n'); S.ping('p' + k, 'hot'); }));
          S.label('free', 'free queue：22 個空閒 block');
        }
      }
    ]
  });
}
