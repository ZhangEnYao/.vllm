{
  const RESIDENT_PAGES = ['p20', 'p21', 'p22', 'p23'];
  const HOT_PAGES = ['p3', 'p7', 'p11', 'p15', 'p18', 'p9', 'p5', 'p13'];
  const TOP_K_PAGES = [2, 7, 11, 16, 21, 22];
  const HOST_PAGE_X = page => 210 + (page % 12) * 46, HOST_PAGE_Y = page => 262 + Math.floor(page / 12) * 46;
  const hostPageCenter = page => [HOST_PAGE_X(page) + 20, HOST_PAGE_Y(page) + 18];
  const hotSlotCenter = slot => [380 + slot * 36 + 16, 64];
  Animations.add({
    chapter: 'chapter-attention', id: 'hisparse', height: 420,
    title: 'HiSparse：主 KV 放 host，GPU 只留熱的',
    lead: 'Sparse attention 每步只讀 top-k 列，主 KV 卻全放在 GPU。HiSparse 把主 sparse KV 移到 pinned host，GPU 只保留 resident 尾頁與 hot LRU，每步在 GPU 上解析 top-k。頁數與槽數為示意。',
    alternativeText: '每步的 top-k 依序在 resident 尾頁、hot LRU 中查找，沒命中的從 pinned host 搬進 hot LRU 並淘汰最久未用的槽，sparse MLA 只讀這些列',
    versions: [['HiSparse', 'v0.30.0', '，experimental'], ['QSA 支援', 'v0.35.0']],
    note: '限制：只支援有 <code>index_topk</code> 的 DSA 或有 <code>indexer_budget</code> 的 QSA，平台為 CUDA；不支援 PP、DCP 與 <code>cudagraph_mode=FULL</code>。搭配 IndexCache 時，共用同一 indexer 的層共用一份 LRU。',
    build(stage) {
      stage.zone('gpuZone', 10, 10, 780, 176, 'GPU', 'zone-green');
      stage.zone('hostZone', 10, 216, 780, 194, 'pinned host 記憶體', 'zone-orange');
      stage.box('indexer', 30, 44, 150, 56, 'indexer KV\n留在 GPU', { size: 12.5 });
      stage.text('residentLabel', 210, 34, 'resident 尾頁', { size: 12, className: 'text-bold text-muted' });
      RESIDENT_PAGES.forEach((pageName, slot) => stage.box('residentSlot' + slot, 210 + slot * 36, 48, 32, 32, pageName, { size: 12 }));
      stage.text('hotLabel', 380, 34, 'hot LRU（8 槽）', { size: 12, className: 'text-bold text-muted' });
      HOT_PAGES.forEach((pageName, slot) => stage.box('hotSlot' + slot, 380 + slot * 36, 48, 32, 32, pageName, { size: 12 }));
      stage.box('runtime', 30, 116, 150, 56, 'HiSparseRuntime\n（worker）', { size: 12.5 });
      stage.box('sparseAttention', 210, 116, 250, 56, 'sparse MLA\n只讀 top-k 列', { size: 12.5 });
      stage.box('topKList', 560, 116, 216, 56, '本步 top-k\n—', { size: 12.5 });
      stage.arrow('readArrow1', [[282, 80], [282, 114]]);
      stage.arrow('readArrow2', [[432, 80], [432, 114]]);
      stage.arrow('directMemoryAccess', [[500, 252], [500, 82]], { label: 'DMA（miss）', at: [508, 201], anchor: 'start' });
      stage.box('coordinator', 30, 250, 150, 56, 'HiSparseCoordinator\n（scheduler 端）', { size: 12 });
      stage.arrow('arrowCoordinatorConnector', [[105, 306], [105, 328]]);
      stage.box('connector', 30, 330, 150, 56, 'HiSparseConnector', { size: 12.5 });
      stage.arrow('arrowConnectorRuntime', [[180, 358], [196, 358], [196, 144], [182, 144]], { label: 'metadata', at: [196, 201] });
      stage.text('hostPagesLabel', 210, 246, '主 sparse KV（全部 token）', { size: 12, className: 'text-bold text-muted' });
      for (let page = 0; page < 24; page++) stage.box('hostPage' + page, HOST_PAGE_X(page), HOST_PAGE_Y(page), 40, 36, 'p' + page, { size: 12 });
      stage.chip('missPage2', ...hostPageCenter(2), 'p2', { opacity: 0, color: 'warning' });
      stage.chip('missPage16', ...hostPageCenter(16), 'p16', { opacity: 0, color: 'warning' });
    },
    steps: [
      { title: '主 KV 在 host，GPU 只留一小部分', description: 'GPU 上只有 indexer KV、最近幾頁的 resident 副本，以及一個 hot LRU；完整的 sparse KV 放在 pinned host，用 <code>host_pool_gib</code> 決定大小。' },
      {
        title: 'Indexer 算出本步 top-k', description: 'Indexer KV 仍在 GPU，所以 top-k 可以照常在 GPU 上算出。這一步要讀 6 列（示意）。',
        do(stage) { stage.label('topKList', '本步 top-k\np2 p7 p11 p16 p21 p22'); stage.highlight(['indexer', 'topKList', ...TOP_K_PAGES.map(page => 'hostPage' + page)]); }
      },
      {
        title: '先查 resident 尾頁', description: '最近的頁常駐在 GPU，p21、p22 命中，直接讀。',
        do(stage) { stage.paint(['residentSlot1', 'residentSlot2'], 'solid', 'success'); stage.highlight(['runtime']); }
      },
      {
        title: '再查 hot LRU', description: '最近用過的頁留在 hot LRU，p7、p11 命中，也不必碰 host。',
        do(stage) { stage.paint(['hotSlot1', 'hotSlot2'], 'solid', 'success'); }
      },
      {
        title: '沒命中的從 host 搬上來', description: 'p2、p16 只在 host，<code>HiSparseRuntime</code> 把它們拷進 hot LRU，淘汰最久沒用的槽。整個解析在 GPU 上完成：可被 CUDA graph 擷取，也不需要 CPU 讀回。',
        milliseconds: 2200,
        do(stage) {
          stage.paint(['hostPage2', 'hostPage16'], 'tint', 'warning'); stage.paint(['hotSlot0', 'hotSlot3'], 'tint', 'hot');
          stage.on('directMemoryAccess'); stage.flow('directMemoryAccess');
          stage.show(['missPage2', 'missPage16']);
          stage.move('missPage2', [[hostPageCenter(2)[0], 252], [500, 252], [500, 96], hotSlotCenter(0)], 1300);
          stage.move('missPage16', [[hostPageCenter(16)[0], 303], [500, 303], [500, 96], hotSlotCenter(3)], 1300, 250);
          stage.after(1600, () => { stage.hide(['missPage2', 'missPage16']); stage.label('hotSlot0', 'p2'); stage.label('hotSlot3', 'p16'); stage.paint(['hotSlot0', 'hotSlot3'], 'solid', 'success'); });
        }
      },
      {
        title: 'Sparse MLA 只讀這 6 列', description: 'Attention kernel 從 resident 與 hot 槽讀出 top-k 的 KV；其餘大部分 KV 這一步完全不必在 GPU 上。',
        do(stage) { stage.on('directMemoryAccess', false); stage.on(['readArrow1', 'readArrow2']); stage.highlight(['sparseAttention']); stage.ping('sparseAttention'); }
      },
      {
        title: 'Scheduler 端管 host block', description: '<code>HiSparseCoordinator</code> 管理 host block、prefix 與 spill，經 <code>HiSparseConnector</code> 把 metadata 傳給 worker。啟用方式：<code>--kv-transfer-config</code> 指定 <code>"kv_connector":"HiSparseConnector"</code>，並在 <code>kv_connector_extra_config</code> 設 <code>host_pool_gib</code>。',
        do(stage) { stage.on(['readArrow1', 'readArrow2'], false); stage.on(['arrowCoordinatorConnector', 'arrowConnectorRuntime']); stage.highlight(['coordinator', 'connector', 'runtime']); }
      }
    ]
  });
}
