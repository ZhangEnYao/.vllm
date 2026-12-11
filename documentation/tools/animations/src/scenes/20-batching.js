{
  // request rows: color, prompt tokens, generated tokens at start, cells to create
  const REQUESTS = { A: ['series-1', 6, 3, 12], B: ['series-2', 4, 5, 11], C: ['series-3', 20, 0, 22], D: ['series-4', 7, 0, 9], E: ['warning', 5, 0, 6] };
  const ROW_Y = { A: 92, B: 146, C: 200, D: 254, E: 308 };
  const BUDGET = 16;
  const cellId = (request, cellIndex) => `cell${request}${cellIndex}`;
  const cells = (request, start, end) => Array.from({ length: end - start }, (_, offset) => cellId(request, start + offset));
  function budget(stage, segments) {
    let slot = 0;
    for (const [color, count] of segments) for (let offset = 0; offset < count; offset++, slot++) stage.paint('budgetSlot' + slot, 'solid', color);
    for (; slot < BUDGET; slot++) stage.variant('budgetSlot' + slot, 'neutral');
    stage.label('budgetUsed', `已用 ${segments.reduce((total, segment) => total + segment[1], 0)}／${BUDGET}`);
  }
  const generate = (stage, request, cellIndex) => { stage.paint(cellId(request, cellIndex), 'solid', REQUESTS[request][0]); stage.show(cellId(request, cellIndex)); };
  const done = (stage, request, start, end) => stage.paint(cells(request, start, end), 'tint', REQUESTS[request][0]);
  Animations.add({
    chapter: 'chapter-scheduler', id: 'batching', height: 384,
    title: 'Continuous batching 與 chunked prefill',
    lead: 'Scheduler 不分 prefill 與 decode：每一步有一個 token 預算（<code>max_num_batched_tokens</code>），讓每個請求已算的 <code>num_computed_tokens</code> 追上它的總 token 數。圖中預算以 16 示意。',
    alternativeText: '每一步的 token 預算先分給 running 的 decode 請求，再把剩下的分給 waiting 的長 prompt；長 prompt 被切成多塊跨步計算',
    versions: [['V1 統一 token 預算排程成為預設', 'v0.8.0'], ['--long-prefill-token-threshold', 'v0.7.3'], ['--performance-mode', 'v0.17.0']],
    build(stage) {
      stage.text('budgetTitle', 24, 22, '本步 token 預算', { className: 'text-bold', size: 13 });
      stage.text('budgetUsed', 24, 50, `已用 0／${BUDGET}`, { className: 'text-figure', size: 15 });
      for (let slot = 0; slot < BUDGET; slot++) stage.box('budgetSlot' + slot, 160 + slot * 36, 36, 32, 30, '', {});
      for (const request of Object.keys(REQUESTS)) {
        const [color, promptTokens, generatedTokens, cellCount] = REQUESTS[request], y = ROW_Y[request];
        const row = stage.group('row' + request, 0, 0, { opacity: request === 'E' ? 0 : 1 });
        stage.box('name' + request, 24, y, 44, 34, request, { variant: 'solid', color, parent: row, textClass: 'text-figure' });
        stage.text('status' + request, 78, y + 17, promptTokens + generatedTokens > promptTokens && request !== 'C' && request !== 'D' ? 'RUNNING' : 'WAITING', { size: 12, className: 'text-muted text-bold', parent: row });
        for (let cellIndex = 0; cellIndex < cellCount; cellIndex++) {
          const visible = cellIndex < promptTokens + generatedTokens;
          stage.box(cellId(request, cellIndex), 160 + cellIndex * 25, y + 4, 22, 26, '', { variant: cellIndex < promptTokens ? (request === 'A' || request === 'B' ? 'tint' : 'neutral') : 'solid', color, parent: row, opacity: visible ? 1 : 0, rx: 4 });
        }
      }
      stage.text('budgetFullNote', 345, ROW_Y.D + 17, '預算用完，下一步再排', { size: 12, color: 'hot', opacity: 0 });
      stage.box('legend1', 160, 352, 22, 18, '', { variant: 'tint', color: 'cobalt', rx: 4 }); stage.text('legend1Text', 188, 361, 'prompt token（KV 已算）', { size: 12, className: 'text-muted' });
      stage.box('legend2', 360, 352, 22, 18, '', { variant: 'solid', color: 'cobalt', rx: 4 }); stage.text('legend2Text', 388, 361, '生成的 token', { size: 12, className: 'text-muted' });
      stage.box('legend3', 500, 352, 22, 18, '', { className: 'highlighted', rx: 4 }); stage.text('legend3Text', 528, 361, '本步排入', { size: 12, className: 'text-muted' });
      stage.box('legend4', 620, 352, 22, 18, '', { rx: 4 }); stage.text('legend4Text', 648, 361, '尚未計算', { size: 12, className: 'text-muted' });
    },
    steps: [
      { title: '每個請求只有一個進度', description: 'A、B 正在 decode，C（20 個 token 的 prompt）與 D 剛進 WAITING。Scheduler 只看每個請求還差多少 token 沒算。' },
      { title: '先排 RUNNING：A、B 各 1 個 token', description: 'Decode 的請求每步只需要 1 個 token：算上一步生成那個 token 的 KV，順便產生下一個。', do(stage) { budget(stage, [['series-1', 1], ['series-2', 1]]); stage.highlight([cellId('A', 8), cellId('B', 8)]); } },
      {
        title: '再排 WAITING：C 只拿到剩下的 14 個', description: '預算剩 14，C 的 prompt 被切成一塊先算 14 個 token，這就是 chunked prefill。預算用完，D 這一步排不進來。',
        do(stage) { budget(stage, [['series-1', 1], ['series-2', 1], ['series-3', 14]]); stage.highlight([cellId('A', 8), cellId('B', 8), ...cells('C', 0, 14)]); stage.label('statusC', 'RUNNING'); stage.show('budgetFullNote'); }
      },
      {
        title: 'Forward 完成', description: 'A、B 各多生成 1 個 token；C 算完 14／20，prompt 還沒算完，這一步不會產生輸出 token。',
        do(stage) { stage.highlight([]); budget(stage, []); generate(stage, 'A', 9); generate(stage, 'B', 9); done(stage, 'C', 0, 14); }
      },
      {
        title: '下一步：C 補完 6 個，D 也排進來', description: 'Running 的 A、B 各 1、C 剩下的 6 個先排，再從 waiting 接 D 的 7 個，共用 15／16。',
        do(stage) { stage.hide('budgetFullNote'); budget(stage, [['series-1', 1], ['series-2', 1], ['series-3', 6], ['series-4', 7]]); stage.highlight([cellId('A', 9), cellId('B', 9), ...cells('C', 14, 20), ...cells('D', 0, 7)]); stage.label('statusD', 'RUNNING'); }
      },
      {
        title: 'C、D 取樣出第一個 token，B 結束', description: 'Prompt 算完的那一步就會取樣出第一個 token，TTFT 量的就是到這個 token 送回 client 的時間。B 生成了 EOS，請求完成並釋放 KV block；新請求 E 進入 WAITING。',
        do(stage) {
          stage.highlight([]); budget(stage, []);
          done(stage, 'C', 14, 20); done(stage, 'D', 0, 7); generate(stage, 'C', 20); generate(stage, 'D', 7); generate(stage, 'A', 10); generate(stage, 'B', 10);
          stage.label('statusB', 'FINISHED'); stage.dim('rowB'); stage.show('rowE'); stage.label('statusE', 'WAITING');
        }
      },
      {
        title: '請求隨時進出，不必等整批結束', description: '下一步排 A、C、D 各 1 個 token，再加 E 的整段 prompt。<code>--long-prefill-token-threshold</code> 可以限制單一長 prompt 每步吃掉的 token 數，避免它拖慢其他請求的 TTFT。',
        do(stage) { stage.hide('rowB'); budget(stage, [['series-1', 1], ['series-3', 1], ['series-4', 1], ['warning', 5]]); stage.highlight([cellId('A', 10), cellId('C', 20), cellId('D', 7), ...cells('E', 0, 5)]); stage.label('statusE', 'RUNNING'); }
      }
    ]
  });
}
