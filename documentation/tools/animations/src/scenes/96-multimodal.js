{
  const TOK = ['請', '描', '述', '這', '張', '圖', 'img', 'img', 'img', 'img', 'img', 'img', 'img', 'img', '的', '內', '容'];
  const PH = [6, 7, 8, 9, 10, 11, 12, 13];
  const PX = j => 24 + j * 44;
  const cut = 24 + 6 * 44 - 3;
  VA.add({
    ch: 'ch-model', id: 'mm', h: 430,
    title: '多模態：兩層快取與 encoder budget',
    lead: '圖片先在 API server 前處理，再由 worker 的 ViT 算出 embedding，最後填進 prompt 裡的 placeholder。前處理結果與 encoder 輸出各有一層快取，每步的 encoder 計算量另有預算。token 數為示意。',
    alt: '圖片經 HF processor 與 processor cache 進入 EngineCore；scheduler 依 encoder budget 決定這一步能否排入圖片，ViT 輸出存進 encoder cache 後填入 prompt 的 placeholder token',
    ver: [['processor cache', 'v0.6.5', '，shm 模式 v0.11.0'], ['encoder cache 與 budget', 'v0.6.4'], ['ViT CUDA graph', 'v0.19.0'], ['EPD 拆分', 'v0.11.1'], ['--encoder-cache-size', 'v0.35.0']],
    build(S) {
      S.zone('zA', 10, 10, 240, 240, 'API server', 'zA');
      S.zone('zB', 260, 10, 270, 240, 'EngineCore', 'zB');
      S.zone('zC', 540, 10, 250, 240, 'GPU worker', 'zC');
      S.box('img', 30, 40, 200, 50, 'image（一張圖）', { size: 13 });
      S.arrow('a1', [[130, 90], [130, 110]]);
      S.box('hfp', 30, 112, 200, 50, 'HF processor\n（很慢）', { size: 13 });
      S.arrow('a2', [[130, 162], [130, 182]]);
      S.box('pc', 30, 184, 200, 50, 'processor cache\n依內容 hash', { size: 12.5 });
      S.arrow('a3', [[230, 209], [255, 209], [255, 65], [278, 65]]);
      S.box('pce', 280, 40, 230, 50, 'processor cache（engine 端）', { size: 12.5 });
      S.arrow('a4', [[395, 90], [395, 110]]);
      S.box('sch', 280, 112, 230, 50, 'Scheduler\nencoder budget', { size: 13 });
      S.arrow('a5', [[395, 162], [395, 182]]);
      S.box('ecm', 280, 184, 230, 50, 'EncoderCacheManager\n依 mm_hash 計參照', { size: 12.5 });
      S.arrow('a6', [[510, 137], [535, 137], [535, 65], [558, 65]]);
      S.box('vit', 560, 40, 210, 50, 'ViT encoder', { size: 13 });
      S.arrow('a7', [[665, 90], [665, 110]]);
      S.box('ecg', 560, 112, 210, 50, 'encoder cache\n（embeddings）', { size: 13 });
      S.arrow('a8', [[665, 162], [665, 182]]);
      S.box('lm', 560, 184, 210, 50, 'LM forward', { size: 13 });
      S.text('pl', 24, 276, 'prompt（示意）', { size: 13, cls: 't-b' });
      TOK.forEach((t, j) => S.box('p' + j, PX(j), 290, 38, 34, t, PH.includes(j) ? { v: 'g', size: 12 } : { size: 13 }));
      S.arrow('cut', [[cut, 284], [cut, 332]], { head: false, cls: 'dash', op: 0 });
      S.text('cutl', cut, 346, '本步截在圖片前', { anchor: 'middle', size: 12, c: 'hot', op: 0 });
      S.text('bl', 24, 366, 'encoder budget = max(max_num_batched_tokens, 最大單一 item)', { size: 12, cls: 't-mute' });
      S.bar('bud', 24, 380, 360, 14, { f: 1, c: 'ok' });
      S.text('budl', 394, 387, '本步剩餘的 encoder budget', { size: 12 });
      S.bar('need', 24, 402, 360, 14, { f: 0.6, c: 'warn' });
      S.text('needl', 394, 409, '這張圖需要的量', { size: 12 });
      S.chip('hk', 130, 234, 'hash', { op: 0 });
      S.chip('ik', 395, 162, 'image', { op: 0 });
      S.chip('hh', 395, 234, 'mm_hash 命中', { op: 0, c: 'ok' });
    },
    steps: [
      { t: '一個帶圖片的請求', d: '圖片在 prompt 裡占一段 placeholder token（示意 8 個），內容要等 ViT encoder 算出 embedding 才能填進去。' },
      {
        t: 'API server：processor cache', d: 'HF processor 很慢，<code>BaseMultiModalProcessor</code> 的輸出依內容 hash 快取在 API 與 engine 兩端。<code>lru</code> 模式命中時只送 key，<code>shm</code> 模式改走共享記憶體；大小由 <code>--mm-processor-cache-gb</code>（預設 4）決定。',
        ms: 1800,
        do(S) { S.hl(['img', 'hfp', 'pc', 'pce']); S.on(['a1', 'a2', 'a3']); S.show('hk'); S.move('hk', [[240, 209], [255, 209], [255, 96], [395, 96]], 1200); S.after(1250, () => S.hide('hk')); }
      },
      {
        t: '預算不夠：截在圖片之前', d: '這一步的 encoder budget 或 encoder cache 空間不夠時，scheduler 只排圖片前面的文字 token，整張圖留到下一步；encoder 通常是雙向 attention，一個 item 要一次算完。',
        do(S) {
          S.on(['a1', 'a2', 'a3'], false); S.hl(['sch', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5']);
          S.fill('bud', 0.25); S.barc('bud', 'hot'); S.on('cut', 'hot'); S.show(['cut', 'cutl']);
        }
      },
      {
        t: '下一步：排入圖片並跑 ViT', d: '預算重置後夠了，scheduler 把整張圖排進來，<code>EncoderCacheManager</code> 先依 <code>mm_hash</code> 配好空間；ViT 在 worker 上算出 embedding，存進 encoder cache。',
        ms: 2000,
        do(S) {
          S.hide(['cut', 'cutl']); S.fill('bud', 1); S.barc('bud', 'ok');
          S.hl(['ecm', 'vit', ...PH.map(j => 'p' + j)]); S.on(['a6', 'a7']);
          S.show('ik'); S.move('ik', [[510, 137], [535, 137], [535, 96], [665, 96], [665, 162]], 1400); S.after(1450, () => S.hide('ik'));
        }
      },
      {
        t: 'Embedding 填進 placeholder', d: 'LM forward 時，placeholder token 換成 encoder cache 裡的 embedding，與文字 token 一起進入語言模型。',
        do(S) { S.on(['a6', 'a7'], false); S.on('a8'); S.hl(['ecg', 'lm']); PH.forEach((j, k) => S.after(k * 90, () => { S.paint('p' + j, 's', 'warn'); S.label('p' + j, 'emb'); })); }
      },
      {
        t: '同一張圖再出現：直接命中', d: '<code>EncoderCacheManager</code> 以 <code>mm_hash</code> 計參照，空間不足時才 evict。另一個請求帶同一張圖時直接重用 embedding，不再跑 ViT；<code>--encoder-cache-size</code> 可直接指定大小。',
        ms: 1800,
        do(S) { S.on('a8', false); S.dim('vit'); S.hl(['ecm', 'ecg']); S.show('hh'); S.move('hh', [[520, 234], [535, 234], [535, 172], [665, 172]], 1200); S.after(1250, () => S.hide('hh')); }
      },
      {
        t: 'ViT 加速與拆分', d: '<code>--mm-encoder-tp-mode data</code>（v0.10.2）讓每個 TP rank 持有完整 encoder、分片處理影像；<code>cudagraph_mm_encoder</code> 擷取 encoder 的 CUDA graph。兩者預設都關、需要模型支援；encoder 也能拆成獨立 instance（EPD／EC connector）。',
        do(S) { S.dim('vit', false); S.label('vit', 'ViT encoder\ndata TP／CUDA graph（選用）'); S.hl(['vit']); }
      }
    ]
  });
}
