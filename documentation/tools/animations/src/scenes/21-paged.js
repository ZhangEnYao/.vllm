{
  const BLOCK_SIZE = 4;
  const tokenX = (block, offset) => 72 + block * 88 + offset * 20;
  const poolXY = physicalBlock => [470 + (physicalBlock % 6) * 52, 44 + Math.floor(physicalBlock / 6) * 46];
  const poolCenter = physicalBlock => { const [x, y] = poolXY(physicalBlock); return [x + 23, y + 20]; };
  const ROW = { A: 44, B: 170 };
  const MAP = { A: [7, 2, 13, 19], B: [4, 9] };
  const tableCenter = (request, block) => [tokenX(block, 0) + 39, ROW[request] + 68];
  function allocate(stage, request, block, chip, delay = 0) {
    const physicalBlock = MAP[request][block], color = request === 'A' ? 'series-1' : 'series-2';
    stage.after(delay, () => {
      stage.show(chip); stage.at(chip, ...poolCenter(physicalBlock)); stage.label(chip, '#' + physicalBlock);
      stage.move(chip, [tableCenter(request, block)], 900);
      stage.paint('poolBlock' + physicalBlock, 'solid', color); stage.ping('poolBlock' + physicalBlock, color);
    });
    stage.after(delay + 950, () => { stage.hide(chip); stage.show(`table${request}${block}`); });
  }
  Animations.add({
    chapter: 'chapter-scheduler', id: 'paged', height: 340,
    title: 'PagedAttention：block table 與實體 KV block',
    lead: 'KV cache 切成固定大小的 block，請求的邏輯 block 透過 block table 對到池裡任意位置的實體 block。圖中每個 block 放 4 個 token 示意；程式在未指定時以 64 為預設 <code>block_size</code>，attention backend 可改用自己偏好的大小。',
    alternativeText: '請求 A 與 B 的 token 依序填進邏輯 block，block table 把每個邏輯 block 對到 GPU 實體 block 池中不連續的位置；A 結束後 block 還回 free queue',
    versions: [['V1 引擎成為預設', 'v0.8.0'], ['--kv-cache-memory-bytes', 'v0.10.2'], ['--enable-extensible-kv-cache', 'v0.34.0']],
    build(stage) {
      stage.text('headingLeft', 24, 22, '請求的邏輯 block 與 block table', { size: 13, className: 'text-bold' });
      stage.text('headingRight', 470, 22, 'GPU 上的實體 KV block 池', { size: 13, className: 'text-bold' });
      for (const request of ['A', 'B']) {
        const y = ROW[request], color = request === 'A' ? 'series-1' : 'series-2', blockCount = MAP[request].length, initialTokenCount = request === 'A' ? 10 : 6;
        const row = stage.group('row' + request, 0, 0, { opacity: request === 'A' ? 1 : 0 });
        stage.box('name' + request, 24, y, 36, 28, request, { variant: 'solid', color, parent: row, textClass: 'text-figure' });
        for (let position = 0; position < blockCount * BLOCK_SIZE; position++) {
          const block = Math.floor(position / BLOCK_SIZE), offset = position % BLOCK_SIZE;
          stage.box(`${request}Token${position}`, tokenX(block, offset), y, 18, 28, '', { variant: 'tint', color, rx: 3, parent: row, opacity: position < initialTokenCount ? 1 : 0 });
        }
        for (let block = 0; block < blockCount; block++) {
          stage.text(`caption${request}${block}`, tokenX(block, 0) + 39, y + 42, `邏輯 block ${block}`, { anchor: 'middle', size: 12, className: 'text-muted', parent: row });
          const shown = request === 'A' ? block < 3 : true;
          stage.box(`table${request}${block}`, tokenX(block, 0), y + 54, 78, 28, `→ #${MAP[request][block]}`, { variant: 'tint', color, size: 13, textClass: 'text-figure', parent: row, opacity: shown ? 1 : 0 });
        }
      }
      for (let physicalBlock = 0; physicalBlock < 24; physicalBlock++) {
        const own = MAP.A.slice(0, 3).includes(physicalBlock);
        stage.box('poolBlock' + physicalBlock, ...poolXY(physicalBlock), 46, 40, '#' + physicalBlock, { variant: own ? 'solid' : 'neutral', color: 'series-1', size: 12 });
      }
      stage.text('free', 470, 246, 'free queue：21 個空閒 block', { size: 13, className: 'text-figure' });
      stage.text('slot1', 24, 292, 'slot = block_table[p ÷ 4] × 4 + p mod 4', { size: 13, className: 'text-figure', opacity: 0 });
      stage.text('slot2', 24, 316, 'B 的 p = 6 → block_table[1] = #9 → 9 × 4 + 2 = 38', { size: 13, color: 'cobalt', opacity: 0 });
      stage.chip('fly', 0, 0, '#0', { opacity: 0 }); stage.chip('fly2', 0, 0, '#0', { opacity: 0, color: 'series-2' }); stage.chip('fly3', 0, 0, '#0', { opacity: 0, color: 'series-2' });
      stage.chip('slotChip', 0, 0, 'slot 38', { opacity: 0, color: 'series-2' });
    },
    steps: [
      { title: '請求的 KV 放在不連續的 block', description: 'A 的 10 個 token 佔 3 個邏輯 block；block table 把它們對到池裡的 #7、#2、#13，實體位置不必連續。' },
      { title: 'Decode 先填滿最後一個 block', description: '第 11、12 個 token 寫進邏輯 block 2 剩下的兩格，不需要新的實體 block。', do(stage) { stage.show(['AToken10', 'AToken11']); stage.highlight(['AToken10', 'AToken11']); } },
      {
        title: '填滿了才配新 block', description: '第 13 個 token 需要邏輯 block 3：<code>allocate_slots</code> 從 free queue 拿一個空 block（#19），寫進 block table。',
        do(stage) { stage.show('AToken12'); stage.highlight(['AToken12']); allocate(stage, 'A', 3, 'fly'); stage.label('free', 'free queue：20 個空閒 block'); }
      },
      {
        title: 'B 的 block 與 A 交錯', description: 'B 的 6 個 token 拿到 #4、#9。不同請求的 block 在池裡交錯存放，各自靠 block table 找回來，所以不需要整段連續的記憶體。',
        do(stage) { stage.highlight([]); stage.show('rowB'); stage.hide(['tableB0', 'tableB1']); allocate(stage, 'B', 0, 'fly2'); allocate(stage, 'B', 1, 'fly3', 250); stage.label('free', 'free queue：18 個空閒 block'); }
      },
      {
        title: 'slot_mapping：新 token 的 KV 寫到哪', description: 'Worker 每步在 GPU 上算出 <code>slot_mapping</code>：位置 p 的 KV 寫進 block_table[p ÷ 4] 那個 block 的第 p mod 4 格。B 的第 7 個 token（p = 6）落在 #9 的第 3 格。',
        do(stage) {
          stage.show(['BToken6', 'slot1', 'slot2']); stage.highlight(['BToken6']);
          stage.show('slotChip'); stage.at('slotChip', tokenX(1, 2) + 9, ROW.B - 10); stage.move('slotChip', [[poolCenter(9)[0], 87]], 1000); stage.after(1000, () => stage.ping('poolBlock9', 'series-2'));
        }
      },
      {
        title: '請求結束，block 還回 free queue', description: 'A 完成後 4 個 block 全部還回 free queue，下一個請求就能拿去用。開啟 prefix caching 時內容還會留著等命中，見下一個場景。',
        do(stage) {
          stage.highlight([]); stage.hide('slotChip'); stage.dim('rowA');
          MAP.A.forEach((physicalBlock, index) => stage.after(index * 150, () => { stage.variant('poolBlock' + physicalBlock, 'neutral'); stage.ping('poolBlock' + physicalBlock, 'hot'); }));
          stage.label('free', 'free queue：22 個空閒 block');
        }
      }
    ]
  });
}
