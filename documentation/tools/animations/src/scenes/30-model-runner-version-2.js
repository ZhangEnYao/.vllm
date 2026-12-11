{
  // state rows: [request, colour, last sampled token id, block table]
  const REQUEST_ROWS = { 7: ['A', 'series-1', '1532', [3, 8]], 6: ['B', 'series-2', '88', [5]], 5: ['C', 'series-3', '907', [1, 2, 6]], 4: ['D', 'series-4', '42', [11]] };
  const ROW_Y = row => 62 + row * 30, SLOT_X = index => 520 + index * 64, TENSOR_Y = index => 120 + index * 34;
  const TENSOR_NAMES = ['input_ids', 'positions', 'query_start_loc', 'seq_lens', 'slot_mapping'];
  const ORDER = [[7, 'A', 'series-1'], [5, 'C', 'series-3'], [4, 'D', 'series-4'], [6, 'E', 'warning']];
  const clearRow = (stage, row) => {
    stage.label('request' + row, '—'); stage.variant('request' + row, 'ghost');
    for (let column = 0; column < 5; column++) { stage.label(`blockTable${row}_${column}`, ''); stage.variant(`blockTable${row}_${column}`, 'neutral'); }
    stage.label('lastToken' + row, ''); stage.variant('lastToken' + row, 'neutral');
  };
  const cell = (stage, id, text, color) => { stage.label(id, text); stage.paint(id, 'tint', color); };
  Animations.add({
    chapter: 'chapter-execution', id: 'model-runner-version-2', height: 440,
    title: 'Model Runner V2：狀態常駐 GPU，每步只 gather',
    lead: '每個請求在 GPU 上的 <code>RequestState</code> 佔固定一列。每一步只寫入差異，再依 attention 需要的順序把用到的列 gather 成輸入，整個過程不做 CPU↔GPU 同步。',
    alternativeText: 'GPU 上的請求狀態表有 8 列，每個請求佔一列；CPU 只送差異，GPU 上的 kernel 依 idx_mapping 把各列組成本步的輸入 tensor',
    versions: [['MRV2 加入（opt-in）', 'v0.12.0'], ['MRV2 對所有模型預設', 'v0.29.0'], ['MRV2 成為唯一 GPU runner', 'v0.34.0']],
    build(stage) {
      stage.zone('gpuZone', 10, 10, 780, 322, 'GPU（worker 行程）', 'zone-green');
      stage.zone('cpuZone', 10, 342, 780, 90, 'CPU', 'zone-orange');
      [['header1', 38, '列'], ['header2', 79, '請求'], ['header3', 189, 'block table'], ['header4', 303, '上個 token']].forEach(([id, x, label]) => stage.text(id, x, 46, label, { size: 12, className: 'text-muted text-bold', anchor: 'middle' }));
      for (let row = 0; row < 8; row++) {
        const y = ROW_Y(row), request = REQUEST_ROWS[row];
        stage.text('rowNumber' + row, 38, y + 13, String(row), { size: 12, className: 'text-muted', anchor: 'middle' });
        stage.box('request' + row, 54, y, 50, 26, request ? request[0] : '—', request ? { variant: 'solid', color: request[1], textClass: 'text-figure' } : { variant: 'ghost', size: 12, textClass: 'text-figure' });
        for (let column = 0; column < 5; column++) {
          const blockNumber = request && request[3][column];
          stage.box(`blockTable${row}_${column}`, 116 + column * 30, y, 26, 26, blockNumber != null ? String(blockNumber) : '', blockNumber != null ? { size: 12, variant: 'tint', color: request[1] } : { size: 12 });
        }
        stage.box('lastToken' + row, 276, y, 54, 26, request ? request[2] : '', request ? { size: 12, variant: 'tint', color: request[1] } : { size: 12 });
      }
      stage.text('batchHeader', 430, 46, '本步 input batch', { size: 13, className: 'text-bold' });
      stage.text('indexMappingLabel', 430, 80, 'idx_mapping', { size: 12, className: 'text-muted' });
      for (let position = 0; position < 4; position++) stage.box('indexMapping' + position, SLOT_X(position), 66, 58, 28, '', { variant: 'ghost', size: 13, textClass: 'text-figure' });
      TENSOR_NAMES.forEach((tensorName, tensorIndex) => { stage.text('tensorName' + tensorIndex, 430, TENSOR_Y(tensorIndex) + 11, tensorName, { size: 12, className: 'text-muted' }); stage.bar('tensorBar' + tensorIndex, 580, TENSOR_Y(tensorIndex), 196, 22, { color: 'cobalt', fraction: 0 }); });
      stage.box('schedulerOutput', 24, 366, 160, 52, 'SchedulerOutput\n新請求完整、舊請求差異', { size: 12 });
      stage.arrow('arrowSchedulerOutput', [[184, 392], [198, 392]]);
      stage.box('stagedWriteTensor', 200, 366, 150, 52, 'StagedWriteTensor\n只打包差異', { size: 12 });
      stage.arrow('arrowStagedWriteTensor', [[240, 366], [240, 301]], { label: '一個 kernel 套用', at: [248, 316], anchor: 'start' });
      stage.box('unifiedVirtualAddressing', 430, 366, 180, 52, 'all_token_ids（UVA）\nGPU 直接讀 CPU 記憶體', { size: 12 });
      stage.arrow('arrowUnifiedVirtualAddressing', [[560, 366], [560, 131], [578, 131]]);
      stage.box('asynchronousOutput', 630, 366, 150, 52, 'AsyncOutput\n非同步拷回 CPU', { size: 12 });
      stage.arrow('arrowAsynchronousOutput', [[705, 281], [705, 364]]);
      stage.chip('stagedDifference', 275, 392, '差異：3 個 block id', { opacity: 0 });
      ORDER.forEach(([row, requestName, color], position) => stage.chip('gatherChip' + position, 79, ROW_Y(row) + 13, requestName, { opacity: 0, color }));
      [7, 5, 4].forEach((row, position) => stage.chip('tokenChip' + position, 303, ROW_Y(row) + 13, 'token', { opacity: 0, color: REQUEST_ROWS[row][1] }));
      stage.chip('promptChip', 520, 392, 'E 的 prompt', { opacity: 0, color: 'warning' });
      stage.chip('sampledChip', 678, 200, 'sampled', { opacity: 0 });
      stage.chip('asynchronousOutputChip', 705, 300, 'AsyncOutput', { opacity: 0 });
    },
    steps: [
      { title: '每個請求固定佔一列', description: '<code>RequestState</code> 有 <code>max_num_reqs</code> 列。請求加入時從 <code>free_indices</code> 取一列，之後它的 block table、上個 token、已算 token 數都留在 GPU 的這一列。' },
      {
        title: '請求離開，新請求重用空列', description: 'B 完成後釋放第 6 列；新請求 E 加入時取到剛釋放的這一列（<code>free_indices</code> 像 stack 一樣重用）。新請求只在加入時送一次完整資料，之後只送差異。',
        do(stage) { stage.highlight(['schedulerOutput']); stage.ping('request6', 'hot'); clearRow(stage, 6); stage.after(900, () => { stage.label('request6', 'E'); stage.paint('request6', 'solid', 'warning'); stage.ping('request6', 'warning'); }); }
      },
      {
        title: 'StagedWriteTensor 只寫差異', description: 'Block table 這類大 tensor 常駐 GPU。CPU 只把這一步的變動（A 多 1 個 block、E 的 2 個 block）打包，再由一個 kernel 寫進去。',
        do(stage) {
          stage.highlight(['stagedWriteTensor']); stage.show('stagedDifference'); stage.on('arrowStagedWriteTensor'); stage.move('stagedDifference', [[240, 330], [240, 300]], 900);
          stage.after(950, () => { stage.hide('stagedDifference'); cell(stage, 'blockTable7_2', '14', 'series-1'); cell(stage, 'blockTable6_0', '9', 'warning'); cell(stage, 'blockTable6_1', '10', 'warning'); stage.ping(['blockTable7_2', 'blockTable6_0', 'blockTable6_1']); });
        }
      },
      {
        title: '依 attention 需要的順序 gather', description: '<code>idx_mapping</code> 記錄本步第 k 個位置對應哪一列。MRV2 把 decode 排前面、prefill 排後面（<code>sort_batch_req_ids</code>），所以順序是 A、C、D，再接 E。',
        do(stage) {
          stage.highlight([]); stage.on('arrowStagedWriteTensor', false);
          ORDER.forEach(([row, , color], position) => {
            stage.show('gatherChip' + position); stage.move('gatherChip' + position, [[SLOT_X(position) + 29, 80]], 1000, position * 150);
            stage.after(1100 + position * 150, () => { stage.hide('gatherChip' + position); stage.label('indexMapping' + position, String(row)); stage.paint('indexMapping' + position, 'solid', color); });
          });
        }
      },
      {
        title: 'Triton kernel 在 GPU 上組輸入', description: 'Decode 的輸入 token 直接取 GPU 上的「上個 token」；E 的 prompt 在 <code>all_token_ids</code>，以 UVA 讓 GPU 直接讀 CPU 記憶體。<code>positions</code>、<code>query_start_loc</code>、<code>seq_lens</code>、<code>slot_mapping</code> 也都在 GPU 上算出。',
        milliseconds: 2000,
        do(stage) {
          stage.on('arrowUnifiedVirtualAddressing');
          [0, 1, 2].forEach(position => { stage.show('tokenChip' + position); stage.move('tokenChip' + position, [[620, 131]], 1000, position * 120); stage.after(1050 + position * 120, () => stage.hide('tokenChip' + position)); });
          stage.show('promptChip'); stage.move('promptChip', [[560, 300], [560, 131], [640, 131]], 1100); stage.after(1150, () => stage.hide('promptChip'));
          TENSOR_NAMES.forEach((tensorName, tensorIndex) => stage.after(1250 + tensorIndex * 200, () => stage.fill('tensorBar' + tensorIndex, 1)));
        }
      },
      {
        title: '取樣結果直接寫回 GPU', description: 'Sampler 把新 token 寫回每一列的「上個 token」，下一步組輸入時不必等 CPU。要回報給 scheduler 的 token 以 <code>AsyncOutput</code> 非同步拷回，CPU 這時已經在排下一步。',
        milliseconds: 1800,
        do(stage) {
          stage.on('arrowUnifiedVirtualAddressing', false); stage.highlight(['asynchronousOutput']);
          stage.show('sampledChip'); stage.move('sampledChip', [[420, 200], [303, ROW_Y(6) + 13]], 1000);
          stage.after(1050, () => { stage.hide('sampledChip'); cell(stage, 'lastToken7', '2210', 'series-1'); cell(stage, 'lastToken5', '77', 'series-3'); cell(stage, 'lastToken4', '6', 'series-4'); cell(stage, 'lastToken6', '305', 'warning'); stage.ping(['lastToken7', 'lastToken5', 'lastToken4', 'lastToken6']); });
          stage.show('asynchronousOutputChip'); stage.on('arrowAsynchronousOutput'); stage.move('asynchronousOutputChip', [[705, 342]], 1000, 300); stage.after(1400, () => stage.hide('asynchronousOutputChip'));
        }
      },
      {
        title: 'Preemption 視同完成', description: '下一步 scheduler 把 D preempt：MRV2 直接把它當成完成的請求，釋放第 4 列。等 D 恢復時，再像新請求一樣重新加入、拿一個空列。',
        do(stage) {
          stage.highlight([]); stage.on('arrowAsynchronousOutput', false); stage.ping('request4', 'hot'); clearRow(stage, 4);
          TENSOR_NAMES.forEach((tensorName, tensorIndex) => stage.fill('tensorBar' + tensorIndex, 0));
          for (let position = 0; position < 4; position++) { stage.label('indexMapping' + position, ''); stage.variant('indexMapping' + position, 'ghost'); }
        }
      }
    ]
  });
}
