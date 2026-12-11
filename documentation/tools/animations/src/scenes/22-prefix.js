{
  const tokenX = (blockIndex, tokenIndex) => 96 + blockIndex * 92 + tokenIndex * 20;
  const blockCenterX = blockIndex => tokenX(blockIndex, 0) + 39;
  const ROW_Y = { 1: 52, 2: 142, 3: 232 };
  // per request: tokens per block [system prompt blocks..., question blocks...], colour of question tokens, hash labels
  const REQUESTS = {
    1: { blocks: [4, 4, 4, 2], systemBlocks: 2, color: 'series-1', hashes: ['h0', 'h1', 'h2'] },
    2: { blocks: [4, 4, 3], systemBlocks: 2, color: 'series-2', hashes: ['h0', 'h1'] },
    3: { blocks: [4, 4], systemBlocks: 2, color: 'series-4', hashes: ['h0′', 'h1′'] }
  };
  const INITIAL_FREE_QUEUE = [[6, 1], [0, 0], [1, 0], [2, 0], [4, 0], [7, 0], [9, 0], [10, 0], [12, 0], [13, 0], [11, 0], [5, 1]];
  const freeQueueX = position => 24 + position * 52;
  function queue(stage, blockNumbers) {
    blockNumbers.forEach((blockNumber, position) => stage.at('queueBlock' + blockNumber, freeQueueX(position), 326));
  }
  Animations.add({
    chapter: 'chapter-scheduler', id: 'prefix', height: 372,
    title: 'Prefix caching：block hash 鏈與 free queue',
    lead: '填滿的 block 以 hash 登記在快取表，前綴相同的新請求直接沿用。Block 被釋放後內容與 hash 還留著，直到從 free queue 頭端被拿去重用時才淘汰。圖中 block 編號與數量皆為示意。',
    alternativeText: '請求的每個 block 依父 block hash 串成 hash 鏈；第二個請求命中相同 system prompt 的 block；請求結束後 block 反序接到 free queue 尾端，配新 block 時從頭端拿並淘汰舊快取',
    versions: [['--prefix-caching-hash-algo', 'v0.8.3'], ['cache_salt', 'v0.9.0'], ['sha256 成為預設 hash', 'v0.11.0']],
    build(stage) {
      for (const requestNumber of [1, 2, 3]) {
        const request = REQUESTS[requestNumber], y = ROW_Y[requestNumber];
        const row = stage.group('row' + requestNumber, 0, 0, { opacity: requestNumber === 1 ? 1 : 0 });
        stage.box('requestName' + requestNumber, 24, y, 60, 28, 'Req ' + requestNumber, { variant: 'solid', color: request.color, size: 13, parent: row });
        request.blocks.forEach((tokenCount, blockIndex) => {
          for (let tokenIndex = 0; tokenIndex < tokenCount; tokenIndex++) stage.box(`token${requestNumber}${blockIndex}${tokenIndex}`, tokenX(blockIndex, tokenIndex), y, 18, 28, '', { variant: 'tint', color: blockIndex < request.systemBlocks ? 'series-3' : request.color, rx: 3, parent: row });
          if (tokenCount < 4) stage.text(`partialNote${requestNumber}`, blockCenterX(blockIndex), y + 46, '未滿，不算 hash', { anchor: 'middle', size: 12, className: 'text-muted', parent: row });
        });
        request.hashes.forEach((hashLabel, blockIndex) => {
          stage.chip(`hash${requestNumber}${blockIndex}`, blockCenterX(blockIndex), y + 46, hashLabel, { variant: 'tint', color: 'cobalt', size: 12.5, parent: row });
          if (blockIndex > 0) stage.arrow(`hashArrow${requestNumber}${blockIndex}`, [[blockCenterX(blockIndex - 1) + 18, y + 46], [blockCenterX(blockIndex) - 20, y + 46]], { parent: row });
        });
      }
      stage.text('salt', 24, ROW_Y[3] + 46, 'cache_salt=B', { size: 12, color: 'series-4', className: 'text-bold', opacity: 0 });
      stage.text('tableHeader', 500, 22, '快取表：block hash → 實體 block', { size: 13, className: 'text-bold' });
      const TABLE_ENTRIES = [['tableEntryX', 'hX → #6　ref 0，可被淘汰', 'ghost'], ['tableEntry0', 'h0 → #3　ref 1', 'tint'], ['tableEntry1', 'h1 → #8　ref 1', 'tint'], ['tableEntry2', 'h2 → #5　ref 1', 'tint']];
      TABLE_ENTRIES.forEach(([id, label, variant], rowIndex) => stage.box(id, 500, 36 + rowIndex * 36, 278, 30, label, { variant, color: 'cobalt', size: 13 }));
      stage.text('freeQueueHeader', 24, 312, 'free queue（頭端 → 尾端）', { size: 13, className: 'text-bold' });
      INITIAL_FREE_QUEUE.forEach(([blockNumber, cached], position) => stage.box('queueBlock' + blockNumber, freeQueueX(position), 326, 46, 30, '#' + blockNumber, { variant: cached ? 'tint' : 'neutral', color: 'grey', size: 12, opacity: position < 10 ? 1 : 0 }));
      stage.chip('freedBlock11', 0, 0, '#11', { opacity: 0, color: 'series-1' }); stage.chip('freedBlock5', 0, 0, '#5', { opacity: 0, color: 'series-1' });
    },
    steps: [
      { title: 'Block hash 串成一條鏈', description: '每個填滿的 block 算 hash(父 block 的 hash, block 內的 token, extra keys)。Extra keys 含 LoRA ID、多模態 hash 與 <code>cache_salt</code>，所以只有前綴也完全相同時才會得到同一個 hash。' },
      { title: '只快取填滿的 block', description: 'Req 1 的最後一個 block 只有 2 個 token，不算 hash、不進快取表，等填滿了才補登記。', do(stage) { stage.highlight(['token130', 'token131']); stage.ping(['token130', 'token131'], 'warning'); } },
      {
        title: '同樣的 system prompt 直接命中', description: 'Req 2 前兩個 block 的 hash 等於 h0、h1，<code>get_computed_blocks</code> 直接拿到 #3、#8，ref count 變成 2；只需要計算後面 3 個 token。',
        do(stage) {
          stage.highlight([]); stage.show('row2');
          stage.paint(['hash20', 'hash21'], 'solid', 'success'); stage.on('hashArrow21', 'success');
          stage.after(500, () => { stage.paint(['tableEntry0', 'tableEntry1'], 'tint', 'success'); stage.label('tableEntry0', 'h0 → #3　ref 2'); stage.label('tableEntry1', 'h1 → #8　ref 2'); stage.ping(['tableEntry0', 'tableEntry1'], 'success'); });
        }
      },
      {
        title: 'Req 1 結束：block 反序接到 free queue 尾端', description: '#3、#8 還被 Req 2 用著，只有 ref count 歸零的 #11、#5 被釋放，而且依反序接到尾端：越後面的 block 越靠近頭端、越早被淘汰，共用的前綴留得最久。內容與 hash 仍在，之後還能命中。',
        do(stage) {
          stage.dim('row1'); stage.label('tableEntry0', 'h0 → #3　ref 1'); stage.label('tableEntry1', 'h1 → #8　ref 1');
          stage.paint(['tableEntry0', 'tableEntry1'], 'tint', 'cobalt'); stage.variant('tableEntry2', 'ghost'); stage.label('tableEntry2', 'h2 → #5　ref 0，可被淘汰');
          stage.show('freedBlock11'); stage.at('freedBlock11', blockCenterX(3), ROW_Y[1] + 14); stage.move('freedBlock11', [[freeQueueX(10) + 23, 341]], 1000);
          stage.after(250, () => { stage.show('freedBlock5'); stage.at('freedBlock5', blockCenterX(2), ROW_Y[1] + 14); stage.move('freedBlock5', [[freeQueueX(11) + 23, 341]], 1000); });
          stage.after(1300, () => { stage.hide(['freedBlock11', 'freedBlock5']); stage.show(['queueBlock11', 'queueBlock5']); });
        }
      },
      {
        title: '配新 block 從頭端拿，必要時淘汰', description: '下一個要 block 的請求從 free queue 頭端取。拿到的 #6 還帶著舊的 hash（hX），所以先從快取表移除（evict），再交出去重用。',
        do(stage) {
          stage.paint('queueBlock6', 'solid', 'hot'); stage.paint('tableEntryX', 'tint', 'hot'); stage.ping(['queueBlock6', 'tableEntryX'], 'hot');
          stage.after(900, () => { stage.move('queueBlock6', [[freeQueueX(0), 286]], 700); stage.hide(['queueBlock6', 'tableEntryX']); queue(stage, [0, 1, 2, 4, 7, 9, 10, 12, 13, 11, 5]); ['tableEntry0', 'tableEntry1', 'tableEntry2'].forEach((entryId, rowIndex) => stage.at(entryId, 500, 36 + rowIndex * 36)); });
        }
      },
      {
        title: 'cache_salt 隔離租戶', description: '另一個租戶帶 <code>cache_salt</code> 送來同樣的 system prompt。Salt 只加進第一個 block 的 extra keys，但 hash 一路往後串，整條鏈都不同，彼此不會命中。',
        do(stage) { stage.show(['row3', 'salt']); stage.paint(['hash30', 'hash31'], 'tint', 'hot'); stage.on('hashArrow31', 'hot'); stage.ping(['hash30', 'hash31'], 'hot'); }
      }
    ]
  });
}
