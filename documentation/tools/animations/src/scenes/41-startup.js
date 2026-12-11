{
  const PHASES = [['init_device', 'grey'], ['load_model', 'cobalt'], ['profile', 'series-2'], ['KV cache', 'series-3'], ['compile／graph', 'series-4']];
  // illustrative phase lengths (units of 1/100 of a cold start), except the instanttensor ratio taken from the doc
  const ROWS = [
    ['冷啟動（預設）', [4, 38, 8, 4, 46], '依序初始化裝置、載權重、量峰值記憶體、配 KV cache、編譯與擷取 graph'],
    ['編譯快取命中', [4, 38, 8, 4, 14], 'torch.compile 結果直接載入；CUDA graph 仍要重新擷取'],
    ['instanttensor 載入', [4, 1.2, 8, 4, 14], 'Qwen3-30B-A3B 單張 H200：57.4 s → 1.77 s（文件數字）'],
    ['preload + ipc_cache', [4, 1, 8, 4, 14], 'daemon 已載好並做完後處理，engine 比對 fingerprint 後零拷貝 map'],
    ['-O0', [4, 38, 8, 4, 0], '不編譯、不擷取 CUDA graph：啟動最快，服務時較慢'],
    ['snapshot 還原', [14], 'CRIU 還原整個 process tree，跳過整段初始化（experimental）']
  ];
  const X0 = 210, UNIT_WIDTH = 5.4, ROW_Y = row => 86 + row * 54;
  const segmentIds = row => ROWS[row][1].map((duration, phase) => `segment${row}_${phase}`).filter((id, phase) => ROWS[row][1][phase] > 0);
  const grow = (stage, row) => { stage.show('row' + row); segmentIds(row).forEach((id, order) => stage.after(250 + order * 260, () => stage.fill(id, 1))); stage.after(250, () => stage.show('note' + row)); };
  Animations.add({
    chapter: 'chapter-startup', id: 'startup', height: 420,
    title: '啟動時間花在哪，又能省掉哪一段',
    lead: '冷啟動依序做五件事；各種加速手段分別砍掉其中一段。圖中長度只是示意，只有 instanttensor 那一列的數字取自文件。',
    alternativeText: '六列時間軸：冷啟動的五個階段，以及編譯快取、instanttensor、preload、-O0、snapshot 各自縮短哪一段',
    versions: [['編譯快取', 'v0.6.5'], ['fastsafetensors', 'v0.8.2'], ['AOT compile 預設開啟', 'v0.17.0'], ['instanttensor', 'v0.18.0'], ['preload daemon + ipc_cache', 'v0.30.0'], ['vllm preload CLI', 'v0.31.0'], ['initialized snapshots', 'v0.31.0']],
    build(stage) {
      stage.text('caption', 24, 24, '長度為示意；instanttensor 的數字取自文件', { size: 12, className: 'text-muted' });
      PHASES.forEach(([phaseName, color], phase) => { const x = X0 + [0, 108, 222, 304, 404][phase]; stage.box('legendSwatch' + phase, x, 48, 14, 14, '', { variant: 'solid', color, rx: 3 }); stage.text('legendText' + phase, x + 20, 55, phaseName, { size: 12, className: 'text-muted' }); });
      ROWS.forEach(([name, durations, note], row) => {
        const y = ROW_Y(row), rowGroup = stage.group('row' + row, 0, 0, { opacity: row === 0 ? 1 : 0 });
        stage.text('rowLabel' + row, 24, y + 13, name, { size: 12.5, className: 'text-bold', parent: rowGroup });
        let x = X0;
        durations.forEach((duration, phase) => {
          if (duration > 0) stage.bar(`segment${row}_${phase}`, x, y, duration * UNIT_WIDTH, 26, { color: row === 5 ? 'success' : PHASES[phase][1], fraction: row === 0 ? 1 : 0, track: false, rx: 2, parent: rowGroup });
          x += duration * UNIT_WIDTH;
        });
        stage.text('note' + row, X0, y + 41, note, { size: 12, className: 'text-muted', parent: rowGroup, opacity: row === 0 ? 1 : 0 });
      });
    },
    steps: [
      { title: '冷啟動：五個階段依序執行', description: '<code>init_device</code> 建通訊 group → <code>load_model</code> 載權重 → <code>profile_run</code> 量峰值記憶體 → 配置 KV cache → torch.compile、warmup、擷取 CUDA graph。EngineCore 最後印出 <code>init engine (profile, create kv cache, warmup model) took X s</code>。' },
      { title: '第二次啟動：編譯快取命中', description: '編譯結果存在 <code>~/.cache/vllm/torch_compile_cache</code>（預設開），AOT compile 連 Dynamo trace 都跳過；整個目錄可以複製到部署機。CUDA graph 每次啟動仍要重新擷取。', milliseconds: 2000, do(stage) { grow(stage, 1); } },
      { title: '換更快的載入格式', description: '<code>--load-format instanttensor</code>（CUDA）以分散式載入、pipelined prefetch 與 direct I/O 讀權重；<code>fastsafetensors</code> 走 GPUDirect Storage。', milliseconds: 2000, do(stage) { grow(stage, 2); } },
      { title: '同一台機器重啟：preload', description: '<code>vllm preload</code> 讓每張 GPU 的 <code>WeightCacheDaemon</code> 先載好權重並做完量化後處理；engine 以 <code>--load-format ipc_cache</code> 比對 fingerprint 與 GPU UUID 後零拷貝 map，不符就退回從磁碟載入。', milliseconds: 2000, do(stage) { grow(stage, 3); } },
      { title: '-O0：最快啟動', description: '<code>-O0</code> 不編譯、不擷取 CUDA graph，也跳過 FlashInfer autotune；代價是服務時少了 graph 與 fusion，延遲較高。', milliseconds: 2000, do(stage) { grow(stage, 4); } },
      { title: 'Initialized snapshot（experimental）', description: '<code>vllm snapshot create</code> 先跑 canary 請求、以 sleep level 2 釋放權重，再用 CRIU 加 cuda-checkpoint 傾印整個 process tree；restore 時跳過整段初始化。只支援 Linux x86-64、單 GPU TP1。', milliseconds: 1800, do(stage) { grow(stage, 5); } }
    ]
  });
}
