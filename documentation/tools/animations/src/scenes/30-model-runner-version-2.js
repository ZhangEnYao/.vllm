{
  // state rows: [request, colour, last sampled token id, block table]
  const RQ = { 7: ['A', 'r1', '1532', [3, 8]], 6: ['B', 'r2', '88', [5]], 5: ['C', 'r3', '907', [1, 2, 6]], 4: ['D', 'r4', '42', [11]] };
  const RY = i => 62 + i * 30, SX = k => 520 + k * 64, TY = k => 120 + k * 34;
  const TN = ['input_ids', 'positions', 'query_start_loc', 'seq_lens', 'slot_mapping'];
  const ORDER = [[7, 'A', 'r1'], [5, 'C', 'r3'], [4, 'D', 'r4'], [6, 'E', 'warn']];
  const clearRow = (S, i) => {
    S.label('rq' + i, '—'); S.v('rq' + i, 'g');
    for (let j = 0; j < 5; j++) { S.label(`bt${i}_${j}`, ''); S.v(`bt${i}_${j}`, 'n'); }
    S.label('lt' + i, ''); S.v('lt' + i, 'n');
  };
  const cell = (S, id, txt, c) => { S.label(id, txt); S.paint(id, 't', c); };
  VA.add({
    ch: 'ch-exec', id: 'mrv2', h: 440,
    title: 'Model Runner V2：狀態常駐 GPU，每步只 gather',
    lead: '每個請求在 GPU 上的 <code>RequestState</code> 佔固定一列。每一步只寫入差異，再依 attention 需要的順序把用到的列 gather 成輸入，整個過程不做 CPU↔GPU 同步。',
    alt: 'GPU 上的請求狀態表有 8 列，每個請求佔一列；CPU 只送差異，GPU 上的 kernel 依 idx_mapping 把各列組成本步的輸入 tensor',
    ver: [['MRV2 加入（opt-in）', 'v0.12.0'], ['MRV2 對所有模型預設', 'v0.29.0'], ['MRV2 成為唯一 GPU runner', 'v0.34.0']],
    build(S) {
      S.zone('zg', 10, 10, 780, 322, 'GPU（worker 行程）', 'zC');
      S.zone('zc', 10, 342, 780, 90, 'CPU', 'zB');
      [['h1', 38, '列'], ['h2', 79, '請求'], ['h3', 189, 'block table'], ['h4', 303, '上個 token']].forEach(([id, x, s]) => S.text(id, x, 46, s, { size: 12, cls: 't-mute t-b', anchor: 'middle' }));
      for (let i = 0; i < 8; i++) {
        const y = RY(i), q = RQ[i];
        S.text('ix' + i, 38, y + 13, String(i), { size: 12, cls: 't-mute', anchor: 'middle' });
        S.box('rq' + i, 54, y, 50, 26, q ? q[0] : '—', q ? { v: 's', c: q[1], tcls: 't-k' } : { v: 'g', size: 12, tcls: 't-k' });
        for (let j = 0; j < 5; j++) {
          const b = q && q[3][j];
          S.box(`bt${i}_${j}`, 116 + j * 30, y, 26, 26, b != null ? String(b) : '', b != null ? { size: 12, v: 't', c: q[1] } : { size: 12 });
        }
        S.box('lt' + i, 276, y, 54, 26, q ? q[2] : '', q ? { size: 12, v: 't', c: q[1] } : { size: 12 });
      }
      S.text('bt', 430, 46, '本步 input batch', { size: 13, cls: 't-b' });
      S.text('imt', 430, 80, 'idx_mapping', { size: 12, cls: 't-mute' });
      for (let k = 0; k < 4; k++) S.box('im' + k, SX(k), 66, 58, 28, '', { v: 'g', size: 13, tcls: 't-k' });
      TN.forEach((n, k) => { S.text('tn' + k, 430, TY(k) + 11, n, { size: 12, cls: 't-mute' }); S.bar('tb' + k, 580, TY(k), 196, 22, { c: 'cob', f: 0 }); });
      S.box('so', 24, 366, 160, 52, 'SchedulerOutput\n新請求完整、舊請求差異', { size: 12 });
      S.arrow('a_so', [[184, 392], [198, 392]]);
      S.box('sw', 200, 366, 150, 52, 'StagedWriteTensor\n只打包差異', { size: 12 });
      S.arrow('a_sw', [[240, 366], [240, 301]], { label: '一個 kernel 套用', at: [248, 316], anchor: 'start' });
      S.box('uva', 430, 366, 180, 52, 'all_token_ids（UVA）\nGPU 直接讀 CPU 記憶體', { size: 12 });
      S.arrow('a_uva', [[560, 366], [560, 131], [578, 131]]);
      S.box('ao', 630, 366, 150, 52, 'AsyncOutput\n非同步拷回 CPU', { size: 12 });
      S.arrow('a_ao', [[705, 281], [705, 364]]);
      S.chip('sd', 275, 392, '差異：3 個 block id', { op: 0 });
      ORDER.forEach(([i, r, c], k) => S.chip('g' + k, 79, RY(i) + 13, r, { op: 0, c }));
      [7, 5, 4].forEach((i, k) => S.chip('tk' + k, 303, RY(i) + 13, 'token', { op: 0, c: RQ[i][1] }));
      S.chip('up', 520, 392, 'E 的 prompt', { op: 0, c: 'warn' });
      S.chip('smp', 678, 200, 'sampled', { op: 0 });
      S.chip('aoc', 705, 300, 'AsyncOutput', { op: 0 });
    },
    steps: [
      { t: '每個請求固定佔一列', d: '<code>RequestState</code> 有 <code>max_num_reqs</code> 列。請求加入時從 <code>free_indices</code> 取一列，之後它的 block table、上個 token、已算 token 數都留在 GPU 的這一列。' },
      {
        t: '請求離開，新請求重用空列', d: 'B 完成後釋放第 6 列；新請求 E 加入時取到剛釋放的這一列（<code>free_indices</code> 像 stack 一樣重用）。新請求只在加入時送一次完整資料，之後只送差異。',
        do(S) { S.hl(['so']); S.ping('rq6', 'hot'); clearRow(S, 6); S.after(900, () => { S.label('rq6', 'E'); S.paint('rq6', 's', 'warn'); S.ping('rq6', 'warn'); }); }
      },
      {
        t: 'StagedWriteTensor 只寫差異', d: 'Block table 這類大 tensor 常駐 GPU。CPU 只把這一步的變動（A 多 1 個 block、E 的 2 個 block）打包，再由一個 kernel 寫進去。',
        do(S) {
          S.hl(['sw']); S.show('sd'); S.on('a_sw'); S.move('sd', [[240, 330], [240, 300]], 900);
          S.after(950, () => { S.hide('sd'); cell(S, 'bt7_2', '14', 'r1'); cell(S, 'bt6_0', '9', 'warn'); cell(S, 'bt6_1', '10', 'warn'); S.ping(['bt7_2', 'bt6_0', 'bt6_1']); });
        }
      },
      {
        t: '依 attention 需要的順序 gather', d: '<code>idx_mapping</code> 記錄本步第 k 個位置對應哪一列。MRV2 把 decode 排前面、prefill 排後面（<code>sort_batch_req_ids</code>），所以順序是 A、C、D，再接 E。',
        do(S) {
          S.hl([]); S.on('a_sw', false);
          ORDER.forEach(([i, , c], k) => {
            S.show('g' + k); S.move('g' + k, [[SX(k) + 29, 80]], 1000, k * 150);
            S.after(1100 + k * 150, () => { S.hide('g' + k); S.label('im' + k, String(i)); S.paint('im' + k, 's', c); });
          });
        }
      },
      {
        t: 'Triton kernel 在 GPU 上組輸入', d: 'Decode 的輸入 token 直接取 GPU 上的「上個 token」；E 的 prompt 在 <code>all_token_ids</code>，以 UVA 讓 GPU 直接讀 CPU 記憶體。<code>positions</code>、<code>query_start_loc</code>、<code>seq_lens</code>、<code>slot_mapping</code> 也都在 GPU 上算出。',
        ms: 2000,
        do(S) {
          S.on('a_uva');
          [0, 1, 2].forEach(k => { S.show('tk' + k); S.move('tk' + k, [[620, 131]], 1000, k * 120); S.after(1050 + k * 120, () => S.hide('tk' + k)); });
          S.show('up'); S.move('up', [[560, 300], [560, 131], [640, 131]], 1100); S.after(1150, () => S.hide('up'));
          TN.forEach((n, k) => S.after(1250 + k * 200, () => S.fill('tb' + k, 1)));
        }
      },
      {
        t: '取樣結果直接寫回 GPU', d: 'Sampler 把新 token 寫回每一列的「上個 token」，下一步組輸入時不必等 CPU。要回報給 scheduler 的 token 以 <code>AsyncOutput</code> 非同步拷回，CPU 這時已經在排下一步。',
        ms: 1800,
        do(S) {
          S.on('a_uva', false); S.hl(['ao']);
          S.show('smp'); S.move('smp', [[420, 200], [303, RY(6) + 13]], 1000);
          S.after(1050, () => { S.hide('smp'); cell(S, 'lt7', '2210', 'r1'); cell(S, 'lt5', '77', 'r3'); cell(S, 'lt4', '6', 'r4'); cell(S, 'lt6', '305', 'warn'); S.ping(['lt7', 'lt5', 'lt4', 'lt6']); });
          S.show('aoc'); S.on('a_ao'); S.move('aoc', [[705, 342]], 1000, 300); S.after(1400, () => S.hide('aoc'));
        }
      },
      {
        t: 'Preemption 視同完成', d: '下一步 scheduler 把 D preempt：MRV2 直接把它當成完成的請求，釋放第 4 列。等 D 恢復時，再像新請求一樣重新加入、拿一個空列。',
        do(S) {
          S.hl([]); S.on('a_ao', false); S.ping('rq4', 'hot'); clearRow(S, 4);
          TN.forEach((n, k) => S.fill('tb' + k, 0));
          for (let k = 0; k < 4; k++) { S.label('im' + k, ''); S.v('im' + k, 'g'); }
        }
      }
    ]
  });
}
