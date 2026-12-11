{
  const BX = i => 24 + i * 62, BC = i => BX(i) + 28;
  const GY = 46, CY = 240, OW = [139, 159];
  const GPU0 = [['h1', 'r1'], ['h2', 'r1'], ['h3', 'r1'], ['h4', 'r1'], ['B', 'r2'], ['B', 'r2'], ['', ''], ['', ''], ['', ''], ['', '']];
  const A4 = [0, 1, 2, 3];
  const set = (S, id, lab, c) => { if (c) S.paint(id, 's', c); else S.v(id, 'n'); S.label(id, lab); };
  VA.add({
    ch: 'ch-kv', id: 'offload', h: 320,
    title: 'KV offload：把 CPU 當成第二層 prefix cache',
    lead: '把 KV 存到 CPU 等於擴大 prefix cache 的容量，多輪對話、長 system prompt、RAG 重複 context 受益最大。圖中一格代表一個 KV block，數量只是示意。',
    alt: 'GPU 上請求 A 的 4 個 KV block 經 OffloadingWorker 拷到 CPU；A 的 GPU block 被淘汰後，同一段 prefix 再出現時從 CPU 非同步載回',
    ver: [['OffloadingConnector', 'v0.11.0'], ['--kv-offloading-size／--kv-offloading-backend', 'v0.11.1'], ['lru／arc 淘汰策略', 'v0.11.1'], ['SimpleCPUOffloadConnector', 'v0.20.0'], ['TieringOffloadingSpec', 'v0.22.0', '，experimental']],
    build(S) {
      S.zone('zG', 10, 10, 780, 104, 'GPU KV cache', 'zC');
      GPU0.forEach(([lab, c], i) => S.box('g' + i, BX(i), GY, 56, 44, lab, c ? { v: 's', c } : {}));
      S.text('owL', 24, 127, 'worker 端', { size: 12, cls: 't-mute t-b' });
      S.box('ow', 24, 136, 230, 46, 'OffloadingWorker\n獨立 CUDA stream 做 DMA', { size: 12.5 });
      S.text('omL', 776, 127, 'scheduler 端（EngineCore）', { size: 12, cls: 't-mute t-b', anchor: 'end' });
      S.box('om', 546, 136, 230, 46, 'OffloadingManager\nlookup、refcount、淘汰', { size: 12.5, v: 't', c: 'r2' });
      S.text('omMap', 776, 193, '記錄：h1～h4 在 CPU', { size: 12, cls: 't-b', anchor: 'end', op: 0 });
      S.chip('qa', 400, 159, 'A′ 帶同一段 prefix', { op: 0, c: 'r1' });
      S.text('hit', 400, 193, 'CPU 命中 4 個 block', { size: 12, cls: 't-b', anchor: 'middle', c: 'ok', op: 0 });
      S.zone('zH', 10, 204, 780, 104, 'CPU tier（pinned memory）', 'zA');
      for (let i = 0; i < 9; i++) S.box('c' + i, BX(i), CY, 56, 44, '');
      S.box('tier', 616, 236, 160, 52, 'secondary tier\nfs／obj／p2p／kvcr', { v: 'g', size: 12, op: 0 });
      S.arrow('a_tier', [[584, 262], [614, 262]], { op: 0 });
      A4.forEach(i => { S.chip('k' + i, BC(i), GY + 22, 'h' + (i + 1), { op: 0, c: 'r1' }); S.chip('l' + i, BC(i), CY + 22, 'h' + (i + 1), { op: 0, c: 'r1' }); });
    },
    steps: [
      { t: 'GPU 與 CPU 兩層', d: 'OffloadingConnector 在 GPU 之外多一層 CPU tier（預設 <code>CPUOffloadingSpec</code>，pinned memory）。用 <code>--kv-offloading-size</code> 指定所有 rank 合計的 GiB 數，<code>--kv-offloading-backend native</code> 選用它。' },
      {
        t: '算完就排隊儲存', d: 'A 的 KV 算完後，store 在 <code>wait_for_save</code> 排進佇列、下一步才送出；OffloadingWorker 用獨立的 CUDA stream 做 DMA，不擋住 forward。',
        ms: 1900,
        do(S) {
          S.hl(['ow']);
          A4.forEach(i => { S.show('k' + i); S.move('k' + i, [OW, [BC(i), CY + 22]], 1300, i * 160); });
          S.after(1300 + 3 * 160 + 60, () => { S.hide(['k0', 'k1', 'k2', 'k3']); A4.forEach(i => { S.paint('c' + i, 't', 'r1'); S.label('c' + i, 'h' + (i + 1)); }); });
        }
      },
      {
        t: 'Scheduler 端記帳', d: 'OffloadingManager 在 EngineCore 裡記下哪些 block hash 已在 CPU 與各自的 refcount；空間不夠時依 <code>CachePolicy</code>（<code>lru</code> 或 <code>arc</code>）淘汰。',
        do(S) { S.hl(['om']); S.show('omMap'); }
      },
      {
        t: 'GPU 需要空間，A 的 block 被淘汰', d: 'A 結束後，新請求 C、D 把 GPU 塞滿，A 在 GPU 上的 block 被拿去重用；CPU 那份還在。',
        do(S) {
          S.hl([]); S.ping(['g0', 'g1', 'g2', 'g3'], 'hot');
          A4.forEach(i => set(S, 'g' + i, 'D', 'r4')); [6, 7, 8, 9].forEach(i => set(S, 'g' + i, 'C', 'r3'));
        }
      },
      {
        t: '同一段 prefix 再出現', d: '新請求 A′ 帶著同一段 prefix 進來：本地 GPU prefix cache 沒命中，<code>get_num_new_matched_tokens</code> 問到 CPU tier 有 4 個 block，當成外部命中。',
        do(S) { S.hl(['om', 'c0', 'c1', 'c2', 'c3']); S.show(['qa', 'hit']); }
      },
      {
        t: '非同步載回 GPU', d: 'load 預設非同步：A′ 先停在 <code>WAITING_FOR_REMOTE_KVS</code>。D 結束後空出 block，OffloadingWorker 把 4 個 block 拷回 GPU，A′ 直接跳過這段 prefill。',
        ms: 1900,
        do(S) {
          S.hl(['ow']); S.hide('qa'); A4.forEach(i => set(S, 'g' + i, '', ''));
          A4.forEach(i => { S.show('l' + i); S.move('l' + i, [OW, [BC(i), GY + 22]], 1300, i * 160); });
          S.after(1300 + 3 * 160 + 60, () => { S.hide(['l0', 'l1', 'l2', 'l3']); A4.forEach(i => set(S, 'g' + i, 'h' + (i + 1), 'r1')); S.label('hit', 'A′ 跳過 4 個 block 的 prefill'); });
        }
      },
      {
        t: '其他實作與更多層級', d: 'SimpleCPUOffloadConnector（v0.20.0）重用 vLLM 自己的 BlockPool，可選 eager（算完就存）或 <code>lazy_offload</code>（只存 GPU 即將淘汰的 block）。TieringOffloadingSpec（v0.22.0，experimental）在 CPU 後面再接 fs、obj、p2p、kvcr 等 secondary tier，一律經 CPU 中轉。',
        do(S) { S.hl([]); S.show(['tier', 'a_tier']); S.ping('tier'); }
      }
    ]
  });
}
