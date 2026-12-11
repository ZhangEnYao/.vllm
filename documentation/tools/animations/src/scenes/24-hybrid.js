{
  const blockX = blockIndex => 150 + blockIndex * 78;
  const poolSlotXY = slot => [150 + (slot % 8) * 78, 220 + Math.floor(slot / 8) * 42];
  // physical slot of each group block
  const FULL_ATTENTION_SLOTS = [0, 2, 4, 6, 1, 3, 8, 9], SLIDING_WINDOW_SLOTS = [1, 3, 5, 7, -1, -1, 10, 11];
  const setStatistics = (stage, group0Count, group1Count) => stage.label('statistics', `group 0：${group0Count} 個　group 1：${group1Count} 個　空閒 ${16 - group0Count - group1Count} 個`);
  function grow(stage, from, to, delay = 0) {
    for (let blockIndex = from; blockIndex < to; blockIndex++) stage.after(delay + (blockIndex - from) * 180, () => {
      stage.show(['tokenRange' + blockIndex, 'fullAttentionBlock' + blockIndex]); stage.paint('poolSlot' + FULL_ATTENTION_SLOTS[blockIndex], 'solid', 'cobalt'); stage.ping('poolSlot' + FULL_ATTENTION_SLOTS[blockIndex], 'cobalt');
      if (SLIDING_WINDOW_SLOTS[blockIndex] >= 0) { stage.show('slidingWindowBlock' + blockIndex); stage.paint('poolSlot' + SLIDING_WINDOW_SLOTS[blockIndex], 'solid', 'series-3'); }
    });
  }
  function release(stage, blockIndices) {
    for (const blockIndex of blockIndices) { stage.variant('slidingWindowBlock' + blockIndex, 'ghost'); stage.label('slidingWindowBlock' + blockIndex, 'null'); if (SLIDING_WINDOW_SLOTS[blockIndex] >= 0) { stage.variant('poolSlot' + SLIDING_WINDOW_SLOTS[blockIndex], 'neutral'); stage.ping('poolSlot' + SLIDING_WINDOW_SLOTS[blockIndex], 'hot'); } }
  }
  Animations.add({
    chapter: 'chapter-scheduler', id: 'hybrid', height: 364,
    title: 'Hybrid KV cache：一個池、兩種 attention',
    lead: 'gpt-oss、Gemma 3 這類模型同時有 full attention 與 sliding window 層。Hybrid KV cache manager 讓兩種 attention 共用一個 block 池與同一個 page size，但各自只保留自己需要的 block。圖中視窗大小與 block 數皆為示意。',
    alternativeText: 'full attention 的 block 隨序列一直累積，sliding window 只保留最近一個視窗的 block，視窗外的換成 null 並還回共用池，空出的 block 被 full attention 拿去用',
    versions: [['Hybrid Memory Allocator', 'v0.9.1']],
    build(stage) {
      stage.text('tokenPositionHeader', 24, 45, 'token 位置', { size: 12, className: 'text-muted text-bold' });
      for (let blockIndex = 0; blockIndex < 8; blockIndex++) stage.box('tokenRange' + blockIndex, blockX(blockIndex), 32, 72, 26, `${4 * blockIndex}–${4 * blockIndex + 3}`, { size: 12, opacity: blockIndex < 2 ? 1 : 0 });
      stage.text('group0Label', 24, 91, 'full attention\n（group 0）', { size: 12, className: 'text-bold' });
      stage.text('group1Label', 24, 149, 'sliding window\n（group 1）', { size: 12, className: 'text-bold' });
      for (let blockIndex = 0; blockIndex < 8; blockIndex++) {
        stage.box('fullAttentionBlock' + blockIndex, blockX(blockIndex), 74, 72, 34, '#' + FULL_ATTENTION_SLOTS[blockIndex], { variant: 'solid', color: 'cobalt', size: 13, opacity: blockIndex < 2 ? 1 : 0 });
        stage.box('slidingWindowBlock' + blockIndex, blockX(blockIndex), 132, 72, 34, SLIDING_WINDOW_SLOTS[blockIndex] >= 0 ? '#' + SLIDING_WINDOW_SLOTS[blockIndex] : 'null', { variant: SLIDING_WINDOW_SLOTS[blockIndex] >= 0 ? 'solid' : 'ghost', color: 'series-3', size: 13, opacity: blockIndex < 2 ? 1 : 0 });
      }
      const windowMarker = stage.group('windowMarker', blockX(0), 0);
      const windowBracket = Animations.makeElement('path', { d: 'M0,114 V126 M0,120 H150 M150,114 V126', class: 'arrow on' }, windowMarker);
      windowBracket.style.fill = 'none';
      stage.text('windowLabel', -8, 120, '視窗 W = 8', { anchor: 'end', size: 12, color: 'cobalt', className: 'text-bold', parent: windowMarker });
      stage.text('poolHeader', 24, 237, '共用 block 池', { size: 12, className: 'text-bold' });
      stage.text('poolHeader2', 24, 255, '同一 page size', { size: 12, className: 'text-muted' });
      for (let slot = 0; slot < 16; slot++) {
        const ownerColor = slot < 4 ? (slot % 2 ? 'series-3' : 'cobalt') : null;
        stage.box('poolSlot' + slot, ...poolSlotXY(slot), 72, 34, '#' + slot, { variant: ownerColor ? 'solid' : 'neutral', color: ownerColor || 'cobalt', size: 12 });
      }
      stage.text('statistics', 150, 322, 'group 0：2 個　group 1：2 個　空閒 12 個', { size: 13, className: 'text-figure' });
      stage.text('result', 150, 348, '新請求帶同樣 32 個 token：兩個 group 都接受 → 命中 32', { size: 13, color: 'success', className: 'text-bold', opacity: 0 });
      stage.text('hybridMemoryAllocatorNote', 150, 348, '沒實作 SupportsHMA 的 KV connector 會讓 hybrid manager 自動關閉', { size: 13, color: 'warning', className: 'text-bold', opacity: 0 });
    },
    steps: [
      { title: '兩個 KV cache group 共用一個池', description: '序列目前 8 個 token。Full attention 層（group 0）與 sliding window 層（group 1）各拿 2 個 block，全部來自同一個 block 池。' },
      {
        title: '序列變長，full attention 每個 block 都要留', description: '序列長到 16 個 token。Full attention 每一步都要看全部歷史，group 0 的 block 只增不減；視窗則跟著移到最近 8 個 token。',
        do(stage) { grow(stage, 2, 4); stage.move('windowMarker', [[blockX(2), 0]], 1200); setStatistics(stage, 4, 4); }
      },
      {
        title: 'Sliding window 只留視窗內的 block', description: '下一個 token 只看最近 W 個 token，視窗外的 block 立刻釋放回池，在 block table 裡換成 <code>null_block</code>。',
        do(stage) { release(stage, [0, 1]); setStatistics(stage, 4, 2); }
      },
      {
        title: '空出來的 block 給別人用', description: '序列長到 32 個 token：group 0 拿走剛釋放的 #1、#3 再加兩個新 block，group 1 始終只留 2 個。同樣 32 個 token，full attention 佔 8 個 block，sliding window 只佔 2 個。',
        do(stage) {
          stage.move('windowMarker', [[blockX(6), 0]], 1600);
          grow(stage, 4, 8); stage.after(200, () => { release(stage, [2, 3, 4, 5]); stage.show(['slidingWindowBlock4', 'slidingWindowBlock5']); });
          setStatistics(stage, 8, 2);
        }
      },
      {
        title: 'Prefix cache 命中要每個 group 都同意', description: '查 prefix cache 時，每種 attention 依序檢查候選長度，任一種要縮短就全部重來，最後取所有 group 都接受的最長前綴。Sliding window 只要視窗內的 block 還在就能接受。',
        do(stage) { stage.ping(['fullAttentionBlock0', 'fullAttentionBlock1', 'fullAttentionBlock2', 'fullAttentionBlock3', 'fullAttentionBlock4', 'fullAttentionBlock5', 'fullAttentionBlock6', 'fullAttentionBlock7'], 'success'); stage.ping(['slidingWindowBlock6', 'slidingWindowBlock7'], 'success'); stage.show('result'); }
      },
      {
        title: 'Mamba 等其他組合也走同一套', description: 'Mamba + full、local chunked attention + full 也用同一個 manager；Mamba 狀態在 block 邊界做 checkpoint，prefix cache 才能從邊界接續。沒有實作 <code>SupportsHMA</code> 的 KV connector（例如 LMCacheConnectorV1）會讓它自動關閉。',
        do(stage) { stage.hide('result'); stage.show('hybridMemoryAllocatorNote'); }
      }
    ]
  });
}
