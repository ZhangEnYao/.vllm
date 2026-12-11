{
  const RES = ['p20', 'p21', 'p22', 'p23'];
  const HOT = ['p3', 'p7', 'p11', 'p15', 'p18', 'p9', 'p5', 'p13'];
  const TOPK = [2, 7, 11, 16, 21, 22];
  const HX = j => 210 + (j % 12) * 46, HY = j => 262 + Math.floor(j / 12) * 46;
  const hc = j => [HX(j) + 20, HY(j) + 18];
  const hotc = j => [380 + j * 36 + 16, 64];
  VA.add({
    ch: 'ch-attn', id: 'hisparse', h: 420,
    title: 'HiSparse：主 KV 放 host，GPU 只留熱的',
    lead: 'Sparse attention 每步只讀 top-k 列，主 KV 卻全放在 GPU。HiSparse 把主 sparse KV 移到 pinned host，GPU 只保留 resident 尾頁與 hot LRU，每步在 GPU 上解析 top-k。頁數與槽數為示意。',
    alt: '每步的 top-k 依序在 resident 尾頁、hot LRU 中查找，沒命中的從 pinned host 搬進 hot LRU 並淘汰最久未用的槽，sparse MLA 只讀這些列',
    ver: [['HiSparse', 'v0.30.0', '，experimental'], ['QSA 支援', 'v0.35.0']],
    note: '限制：只支援有 <code>index_topk</code> 的 DSA 或有 <code>indexer_budget</code> 的 QSA，平台為 CUDA；不支援 PP、DCP 與 <code>cudagraph_mode=FULL</code>。搭配 IndexCache 時，共用同一 indexer 的層共用一份 LRU。',
    build(S) {
      S.zone('zg', 10, 10, 780, 176, 'GPU', 'zC');
      S.zone('zh', 10, 216, 780, 194, 'pinned host 記憶體', 'zB');
      S.box('idx', 30, 44, 150, 56, 'indexer KV\n留在 GPU', { size: 12.5 });
      S.text('rlab', 210, 34, 'resident 尾頁', { size: 12, cls: 't-b t-mute' });
      RES.forEach((p, j) => S.box('rs' + j, 210 + j * 36, 48, 32, 32, p, { size: 12 }));
      S.text('hlab', 380, 34, 'hot LRU（8 槽）', { size: 12, cls: 't-b t-mute' });
      HOT.forEach((p, j) => S.box('ht' + j, 380 + j * 36, 48, 32, 32, p, { size: 12 }));
      S.box('run', 30, 116, 150, 56, 'HiSparseRuntime\n（worker）', { size: 12.5 });
      S.box('mla', 210, 116, 250, 56, 'sparse MLA\n只讀 top-k 列', { size: 12.5 });
      S.box('tkl', 560, 116, 216, 56, '本步 top-k\n—', { size: 12.5 });
      S.arrow('rd1', [[282, 80], [282, 114]]);
      S.arrow('rd2', [[432, 80], [432, 114]]);
      S.arrow('dma', [[500, 252], [500, 82]], { label: 'DMA（miss）', at: [508, 201], anchor: 'start' });
      S.box('coord', 30, 250, 150, 56, 'HiSparseCoordinator\n（scheduler 端）', { size: 12 });
      S.arrow('a_cc', [[105, 306], [105, 328]]);
      S.box('conn', 30, 330, 150, 56, 'HiSparseConnector', { size: 12.5 });
      S.arrow('a_cr', [[180, 358], [196, 358], [196, 144], [182, 144]], { label: 'metadata', at: [196, 201] });
      S.text('hplab', 210, 246, '主 sparse KV（全部 token）', { size: 12, cls: 't-b t-mute' });
      for (let j = 0; j < 24; j++) S.box('hp' + j, HX(j), HY(j), 40, 36, 'p' + j, { size: 12 });
      S.chip('m2', ...hc(2), 'p2', { op: 0, c: 'warn' });
      S.chip('m16', ...hc(16), 'p16', { op: 0, c: 'warn' });
    },
    steps: [
      { t: '主 KV 在 host，GPU 只留一小部分', d: 'GPU 上只有 indexer KV、最近幾頁的 resident 副本，以及一個 hot LRU；完整的 sparse KV 放在 pinned host，用 <code>host_pool_gib</code> 決定大小。' },
      {
        t: 'Indexer 算出本步 top-k', d: 'Indexer KV 仍在 GPU，所以 top-k 可以照常在 GPU 上算出。這一步要讀 6 列（示意）。',
        do(S) { S.label('tkl', '本步 top-k\np2 p7 p11 p16 p21 p22'); S.hl(['idx', 'tkl', ...TOPK.map(j => 'hp' + j)]); }
      },
      {
        t: '先查 resident 尾頁', d: '最近的頁常駐在 GPU，p21、p22 命中，直接讀。',
        do(S) { S.paint(['rs1', 'rs2'], 's', 'ok'); S.hl(['run']); }
      },
      {
        t: '再查 hot LRU', d: '最近用過的頁留在 hot LRU，p7、p11 命中，也不必碰 host。',
        do(S) { S.paint(['ht1', 'ht2'], 's', 'ok'); }
      },
      {
        t: '沒命中的從 host 搬上來', d: 'p2、p16 只在 host，<code>HiSparseRuntime</code> 把它們拷進 hot LRU，淘汰最久沒用的槽。整個解析在 GPU 上完成：可被 CUDA graph 擷取，也不需要 CPU 讀回。',
        ms: 2200,
        do(S) {
          S.paint(['hp2', 'hp16'], 't', 'warn'); S.paint(['ht0', 'ht3'], 't', 'hot');
          S.on('dma'); S.flow('dma');
          S.show(['m2', 'm16']);
          S.move('m2', [[hc(2)[0], 252], [500, 252], [500, 96], hotc(0)], 1300);
          S.move('m16', [[hc(16)[0], 303], [500, 303], [500, 96], hotc(3)], 1300, 250);
          S.after(1600, () => { S.hide(['m2', 'm16']); S.label('ht0', 'p2'); S.label('ht3', 'p16'); S.paint(['ht0', 'ht3'], 's', 'ok'); });
        }
      },
      {
        t: 'Sparse MLA 只讀這 6 列', d: 'Attention kernel 從 resident 與 hot 槽讀出 top-k 的 KV；其餘大部分 KV 這一步完全不必在 GPU 上。',
        do(S) { S.on('dma', false); S.on(['rd1', 'rd2']); S.hl(['mla']); S.ping('mla'); }
      },
      {
        t: 'Scheduler 端管 host block', d: '<code>HiSparseCoordinator</code> 管理 host block、prefix 與 spill，經 <code>HiSparseConnector</code> 把 metadata 傳給 worker。啟用方式：<code>--kv-transfer-config</code> 指定 <code>"kv_connector":"HiSparseConnector"</code>，並在 <code>kv_connector_extra_config</code> 設 <code>host_pool_gib</code>。',
        do(S) { S.on(['rd1', 'rd2'], false); S.on(['a_cc', 'a_cr']); S.hl(['coord', 'conn', 'run']); }
      }
    ]
  });
}
