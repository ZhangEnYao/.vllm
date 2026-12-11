{
  const BOX_X = column => 24 + column * 62, BOX_CENTER_X = column => BOX_X(column) + 28;
  const GPU_Y = 46, CPU_Y = 240, OFFLOADING_WORKER_CENTER = [139, 159];
  const INITIAL_GPU_BLOCKS = [['h1', 'series-1'], ['h2', 'series-1'], ['h3', 'series-1'], ['h4', 'series-1'], ['B', 'series-2'], ['B', 'series-2'], ['', ''], ['', ''], ['', ''], ['', '']];
  const REQUEST_A_BLOCKS = [0, 1, 2, 3];
  const set = (stage, id, label, color) => { if (color) stage.paint(id, 'solid', color); else stage.variant(id, 'neutral'); stage.label(id, label); };
  Animations.add({
    chapter: 'chapter-key-value-connector', id: 'offload', height: 320,
    title: 'KV offload：把 CPU 當成第二層 prefix cache',
    lead: '把 KV 存到 CPU 等於擴大 prefix cache 的容量，多輪對話、長 system prompt、RAG 重複 context 受益最大。圖中一格代表一個 KV block，數量只是示意。',
    alternativeText: 'GPU 上請求 A 的 4 個 KV block 經 OffloadingWorker 拷到 CPU；A 的 GPU block 被淘汰後，同一段 prefix 再出現時從 CPU 非同步載回',
    versions: [['OffloadingConnector', 'v0.11.0'], ['--kv-offloading-size／--kv-offloading-backend', 'v0.11.1'], ['lru／arc 淘汰策略', 'v0.11.1'], ['SimpleCPUOffloadConnector', 'v0.20.0'], ['TieringOffloadingSpec', 'v0.22.0', '，experimental']],
    build(stage) {
      stage.zone('zoneGpu', 10, 10, 780, 104, 'GPU KV cache', 'zone-green');
      INITIAL_GPU_BLOCKS.forEach(([label, color], column) => stage.box('gpuBlock' + column, BOX_X(column), GPU_Y, 56, 44, label, color ? { variant: 'solid', color } : {}));
      stage.text('offloadingWorkerLabel', 24, 127, 'worker 端', { size: 12, className: 'text-muted text-bold' });
      stage.box('offloadingWorker', 24, 136, 230, 46, 'OffloadingWorker\n獨立 CUDA stream 做 DMA', { size: 12.5 });
      stage.text('offloadingManagerLabel', 776, 127, 'scheduler 端（EngineCore）', { size: 12, className: 'text-muted text-bold', anchor: 'end' });
      stage.box('offloadingManager', 546, 136, 230, 46, 'OffloadingManager\nlookup、refcount、淘汰', { size: 12.5, variant: 'tint', color: 'series-2' });
      stage.text('offloadingManagerMap', 776, 193, '記錄：h1～h4 在 CPU', { size: 12, className: 'text-bold', anchor: 'end', opacity: 0 });
      stage.chip('requestAPrime', 400, 159, 'A′ 帶同一段 prefix', { opacity: 0, color: 'series-1' });
      stage.text('hit', 400, 193, 'CPU 命中 4 個 block', { size: 12, className: 'text-bold', anchor: 'middle', color: 'success', opacity: 0 });
      stage.zone('zoneCpuTier', 10, 204, 780, 104, 'CPU tier（pinned memory）', 'zone-blue');
      for (let column = 0; column < 9; column++) stage.box('cpuBlock' + column, BOX_X(column), CPU_Y, 56, 44, '');
      stage.box('tier', 616, 236, 160, 52, 'secondary tier\nfs／obj／p2p／kvcr', { variant: 'ghost', size: 12, opacity: 0 });
      stage.arrow('arrowTier', [[584, 262], [614, 262]], { opacity: 0 });
      REQUEST_A_BLOCKS.forEach(column => { stage.chip('storeChip' + column, BOX_CENTER_X(column), GPU_Y + 22, 'h' + (column + 1), { opacity: 0, color: 'series-1' }); stage.chip('loadChip' + column, BOX_CENTER_X(column), CPU_Y + 22, 'h' + (column + 1), { opacity: 0, color: 'series-1' }); });
    },
    steps: [
      { title: 'GPU 與 CPU 兩層', description: 'OffloadingConnector 在 GPU 之外多一層 CPU tier（預設 <code>CPUOffloadingSpec</code>，pinned memory）。用 <code>--kv-offloading-size</code> 指定所有 rank 合計的 GiB 數，<code>--kv-offloading-backend native</code> 選用它。' },
      {
        title: '算完就排隊儲存', description: 'A 的 KV 算完後，store 在 <code>wait_for_save</code> 排進佇列、下一步才送出；OffloadingWorker 用獨立的 CUDA stream 做 DMA，不擋住 forward。',
        milliseconds: 1900,
        do(stage) {
          stage.highlight(['offloadingWorker']);
          REQUEST_A_BLOCKS.forEach(column => { stage.show('storeChip' + column); stage.move('storeChip' + column, [OFFLOADING_WORKER_CENTER, [BOX_CENTER_X(column), CPU_Y + 22]], 1300, column * 160); });
          stage.after(1300 + 3 * 160 + 60, () => { stage.hide(['storeChip0', 'storeChip1', 'storeChip2', 'storeChip3']); REQUEST_A_BLOCKS.forEach(column => { stage.paint('cpuBlock' + column, 'tint', 'series-1'); stage.label('cpuBlock' + column, 'h' + (column + 1)); }); });
        }
      },
      {
        title: 'Scheduler 端記帳', description: 'OffloadingManager 在 EngineCore 裡記下哪些 block hash 已在 CPU 與各自的 refcount；空間不夠時依 <code>CachePolicy</code>（<code>lru</code> 或 <code>arc</code>）淘汰。',
        do(stage) { stage.highlight(['offloadingManager']); stage.show('offloadingManagerMap'); }
      },
      {
        title: 'GPU 需要空間，A 的 block 被淘汰', description: 'A 結束後，新請求 C、D 把 GPU 塞滿，A 在 GPU 上的 block 被拿去重用；CPU 那份還在。',
        do(stage) {
          stage.highlight([]); stage.ping(['gpuBlock0', 'gpuBlock1', 'gpuBlock2', 'gpuBlock3'], 'hot');
          REQUEST_A_BLOCKS.forEach(column => set(stage, 'gpuBlock' + column, 'D', 'series-4')); [6, 7, 8, 9].forEach(column => set(stage, 'gpuBlock' + column, 'C', 'series-3'));
        }
      },
      {
        title: '同一段 prefix 再出現', description: '新請求 A′ 帶著同一段 prefix 進來：本地 GPU prefix cache 沒命中，<code>get_num_new_matched_tokens</code> 問到 CPU tier 有 4 個 block，當成外部命中。',
        do(stage) { stage.highlight(['offloadingManager', 'cpuBlock0', 'cpuBlock1', 'cpuBlock2', 'cpuBlock3']); stage.show(['requestAPrime', 'hit']); }
      },
      {
        title: '非同步載回 GPU', description: 'load 預設非同步：A′ 先停在 <code>WAITING_FOR_REMOTE_KVS</code>。D 結束後空出 block，OffloadingWorker 把 4 個 block 拷回 GPU，A′ 直接跳過這段 prefill。',
        milliseconds: 1900,
        do(stage) {
          stage.highlight(['offloadingWorker']); stage.hide('requestAPrime'); REQUEST_A_BLOCKS.forEach(column => set(stage, 'gpuBlock' + column, '', ''));
          REQUEST_A_BLOCKS.forEach(column => { stage.show('loadChip' + column); stage.move('loadChip' + column, [OFFLOADING_WORKER_CENTER, [BOX_CENTER_X(column), GPU_Y + 22]], 1300, column * 160); });
          stage.after(1300 + 3 * 160 + 60, () => { stage.hide(['loadChip0', 'loadChip1', 'loadChip2', 'loadChip3']); REQUEST_A_BLOCKS.forEach(column => set(stage, 'gpuBlock' + column, 'h' + (column + 1), 'series-1')); stage.label('hit', 'A′ 跳過 4 個 block 的 prefill'); });
        }
      },
      {
        title: '其他實作與更多層級', description: 'SimpleCPUOffloadConnector（v0.20.0）重用 vLLM 自己的 BlockPool，可選 eager（算完就存）或 <code>lazy_offload</code>（只存 GPU 即將淘汰的 block）。TieringOffloadingSpec（v0.22.0，experimental）在 CPU 後面再接 fs、obj、p2p、kvcr 等 secondary tier，一律經 CPU 中轉。',
        do(stage) { stage.highlight([]); stage.show(['tier', 'arrowTier']); stage.ping('tier'); }
      }
    ]
  });
}
