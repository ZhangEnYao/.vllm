{
  const PH = [['init_device', 'grey'], ['load_model', 'cob'], ['profile', 'r2'], ['KV cache', 'r3'], ['compile／graph', 'r4']];
  // illustrative phase lengths (units of 1/100 of a cold start), except the instanttensor ratio taken from the doc
  const ROWS = [
    ['冷啟動（預設）', [4, 38, 8, 4, 46], '依序初始化裝置、載權重、量峰值記憶體、配 KV cache、編譯與擷取 graph'],
    ['編譯快取命中', [4, 38, 8, 4, 14], 'torch.compile 結果直接載入；CUDA graph 仍要重新擷取'],
    ['instanttensor 載入', [4, 1.2, 8, 4, 14], 'Qwen3-30B-A3B 單張 H200：57.4 s → 1.77 s（文件數字）'],
    ['preload + ipc_cache', [4, 1, 8, 4, 14], 'daemon 已載好並做完後處理，engine 比對 fingerprint 後零拷貝 map'],
    ['-O0', [4, 38, 8, 4, 0], '不編譯、不擷取 CUDA graph：啟動最快，服務時較慢'],
    ['snapshot 還原', [14], 'CRIU 還原整個 process tree，跳過整段初始化（experimental）']
  ];
  const X0 = 210, U = 5.4, RY = r => 86 + r * 54;
  const segs = r => ROWS[r][1].map((v, k) => `sg${r}_${k}`).filter((id, k) => ROWS[r][1][k] > 0);
  const grow = (S, r) => { S.show('row' + r); segs(r).forEach((id, k) => S.after(250 + k * 260, () => S.fill(id, 1))); S.after(250, () => S.show('nt' + r)); };
  VA.add({
    ch: 'ch-startup', id: 'startup', h: 420,
    title: '啟動時間花在哪，又能省掉哪一段',
    lead: '冷啟動依序做五件事；各種加速手段分別砍掉其中一段。圖中長度只是示意，只有 instanttensor 那一列的數字取自文件。',
    alt: '六列時間軸：冷啟動的五個階段，以及編譯快取、instanttensor、preload、-O0、snapshot 各自縮短哪一段',
    ver: [['編譯快取', 'v0.6.5'], ['fastsafetensors', 'v0.8.2'], ['AOT compile 預設開啟', 'v0.17.0'], ['instanttensor', 'v0.18.0'], ['preload daemon + ipc_cache', 'v0.30.0'], ['vllm preload CLI', 'v0.31.0'], ['initialized snapshots', 'v0.31.0']],
    build(S) {
      S.text('cap', 24, 24, '長度為示意；instanttensor 的數字取自文件', { size: 12, cls: 't-mute' });
      PH.forEach(([n, c], k) => { const x = X0 + [0, 108, 222, 304, 404][k]; S.box('lg' + k, x, 48, 14, 14, '', { v: 's', c, rx: 3 }); S.text('lgt' + k, x + 20, 55, n, { size: 12, cls: 't-mute' }); });
      ROWS.forEach(([name, vals, note], r) => {
        const y = RY(r), g = S.group('row' + r, 0, 0, { op: r === 0 ? 1 : 0 });
        S.text('rl' + r, 24, y + 13, name, { size: 12.5, cls: 't-b', parent: g });
        let x = X0;
        vals.forEach((v, k) => {
          if (v > 0) S.bar(`sg${r}_${k}`, x, y, v * U, 26, { c: r === 5 ? 'ok' : PH[k][1], f: r === 0 ? 1 : 0, track: false, rx: 2, parent: g });
          x += v * U;
        });
        S.text('nt' + r, X0, y + 41, note, { size: 12, cls: 't-mute', parent: g, op: r === 0 ? 1 : 0 });
      });
    },
    steps: [
      { t: '冷啟動：五個階段依序執行', d: '<code>init_device</code> 建通訊 group → <code>load_model</code> 載權重 → <code>profile_run</code> 量峰值記憶體 → 配置 KV cache → torch.compile、warmup、擷取 CUDA graph。EngineCore 最後印出 <code>init engine (profile, create kv cache, warmup model) took X s</code>。' },
      { t: '第二次啟動：編譯快取命中', d: '編譯結果存在 <code>~/.cache/vllm/torch_compile_cache</code>（預設開），AOT compile 連 Dynamo trace 都跳過；整個目錄可以複製到部署機。CUDA graph 每次啟動仍要重新擷取。', ms: 2000, do(S) { grow(S, 1); } },
      { t: '換更快的載入格式', d: '<code>--load-format instanttensor</code>（CUDA）以分散式載入、pipelined prefetch 與 direct I/O 讀權重；<code>fastsafetensors</code> 走 GPUDirect Storage。', ms: 2000, do(S) { grow(S, 2); } },
      { t: '同一台機器重啟：preload', d: '<code>vllm preload</code> 讓每張 GPU 的 <code>WeightCacheDaemon</code> 先載好權重並做完量化後處理；engine 以 <code>--load-format ipc_cache</code> 比對 fingerprint 與 GPU UUID 後零拷貝 map，不符就退回從磁碟載入。', ms: 2000, do(S) { grow(S, 3); } },
      { t: '-O0：最快啟動', d: '<code>-O0</code> 不編譯、不擷取 CUDA graph，也跳過 FlashInfer autotune；代價是服務時少了 graph 與 fusion，延遲較高。', ms: 2000, do(S) { grow(S, 4); } },
      { t: 'Initialized snapshot（experimental）', d: '<code>vllm snapshot create</code> 先跑 canary 請求、以 sleep level 2 釋放權重，再用 CRIU 加 cuda-checkpoint 傾印整個 process tree；restore 時跳過整段初始化。只支援 Linux x86-64、單 GPU TP1。', ms: 1800, do(S) { grow(S, 5); } }
    ]
  });
}
