{
  const PROMPT_TOKENS = ['請', '描', '述', '這', '張', '圖', 'img', 'img', 'img', 'img', 'img', 'img', 'img', 'img', '的', '內', '容'];
  const PLACEHOLDER_POSITIONS = [6, 7, 8, 9, 10, 11, 12, 13];
  const TOKEN_X = position => 24 + position * 44;
  const cut = 24 + 6 * 44 - 3;
  Animations.add({
    chapter: 'chapter-model', id: 'multimodal', height: 430,
    title: '多模態：兩層快取與 encoder budget',
    lead: '圖片先在 API server 前處理，再由 worker 的 ViT 算出 embedding，最後填進 prompt 裡的 placeholder。前處理結果與 encoder 輸出各有一層快取，每步的 encoder 計算量另有預算。token 數為示意。',
    alternativeText: '圖片經 HF processor 與 processor cache 進入 EngineCore；scheduler 依 encoder budget 決定這一步能否排入圖片，ViT 輸出存進 encoder cache 後填入 prompt 的 placeholder token',
    versions: [['processor cache', 'v0.6.5', '，shm 模式 v0.11.0'], ['encoder cache 與 budget', 'v0.6.4'], ['ViT CUDA graph', 'v0.19.0'], ['EPD 拆分', 'v0.11.1'], ['--encoder-cache-size', 'v0.35.0']],
    build(stage) {
      stage.zone('apiServerZone', 10, 10, 240, 240, 'API server', 'zone-blue');
      stage.zone('engineCoreZone', 260, 10, 270, 240, 'EngineCore', 'zone-orange');
      stage.zone('workerZone', 540, 10, 250, 240, 'GPU worker', 'zone-green');
      stage.box('inputImage', 30, 40, 200, 50, 'image（一張圖）', { size: 13 });
      stage.arrow('arrow1', [[130, 90], [130, 110]]);
      stage.box('huggingFaceProcessor', 30, 112, 200, 50, 'HF processor\n（很慢）', { size: 13 });
      stage.arrow('arrow2', [[130, 162], [130, 182]]);
      stage.box('processorCache', 30, 184, 200, 50, 'processor cache\n依內容 hash', { size: 12.5 });
      stage.arrow('arrow3', [[230, 209], [255, 209], [255, 65], [278, 65]]);
      stage.box('engineProcessorCache', 280, 40, 230, 50, 'processor cache（engine 端）', { size: 12.5 });
      stage.arrow('arrow4', [[395, 90], [395, 110]]);
      stage.box('scheduler', 280, 112, 230, 50, 'Scheduler\nencoder budget', { size: 13 });
      stage.arrow('arrow5', [[395, 162], [395, 182]]);
      stage.box('encoderCacheManager', 280, 184, 230, 50, 'EncoderCacheManager\n依 mm_hash 計參照', { size: 12.5 });
      stage.arrow('arrow6', [[510, 137], [535, 137], [535, 65], [558, 65]]);
      stage.box('visionTransformer', 560, 40, 210, 50, 'ViT encoder', { size: 13 });
      stage.arrow('arrow7', [[665, 90], [665, 110]]);
      stage.box('encoderCache', 560, 112, 210, 50, 'encoder cache\n（embeddings）', { size: 13 });
      stage.arrow('arrow8', [[665, 162], [665, 182]]);
      stage.box('languageModel', 560, 184, 210, 50, 'LM forward', { size: 13 });
      stage.text('promptLabel', 24, 276, 'prompt（示意）', { size: 13, className: 'text-bold' });
      PROMPT_TOKENS.forEach((tokenText, position) => stage.box('promptToken' + position, TOKEN_X(position), 290, 38, 34, tokenText, PLACEHOLDER_POSITIONS.includes(position) ? { variant: 'ghost', size: 12 } : { size: 13 }));
      stage.arrow('cut', [[cut, 284], [cut, 332]], { head: false, className: 'dashed', opacity: 0 });
      stage.text('cutLabel', cut, 346, '本步截在圖片前', { anchor: 'middle', size: 12, color: 'hot', opacity: 0 });
      stage.text('budgetFormula', 24, 366, 'encoder budget = max(max_num_batched_tokens, 最大單一 item)', { size: 12, className: 'text-muted' });
      stage.bar('budget', 24, 380, 360, 14, { fraction: 1, color: 'success' });
      stage.text('budgetLabel', 394, 387, '本步剩餘的 encoder budget', { size: 12 });
      stage.bar('need', 24, 402, 360, 14, { fraction: 0.6, color: 'warning' });
      stage.text('needLabel', 394, 409, '這張圖需要的量', { size: 12 });
      stage.chip('hashKey', 130, 234, 'hash', { opacity: 0 });
      stage.chip('imageChip', 395, 162, 'image', { opacity: 0 });
      stage.chip('hashHit', 395, 234, 'mm_hash 命中', { opacity: 0, color: 'success' });
    },
    steps: [
      { title: '一個帶圖片的請求', description: '圖片在 prompt 裡占一段 placeholder token（示意 8 個），內容要等 ViT encoder 算出 embedding 才能填進去。' },
      {
        title: 'API server：processor cache', description: 'HF processor 很慢，<code>BaseMultiModalProcessor</code> 的輸出依內容 hash 快取在 API 與 engine 兩端。<code>lru</code> 模式命中時只送 key，<code>shm</code> 模式改走共享記憶體；大小由 <code>--mm-processor-cache-gb</code>（預設 4）決定。',
        milliseconds: 1800,
        do(stage) { stage.highlight(['inputImage', 'huggingFaceProcessor', 'processorCache', 'engineProcessorCache']); stage.on(['arrow1', 'arrow2', 'arrow3']); stage.show('hashKey'); stage.move('hashKey', [[240, 209], [255, 209], [255, 96], [395, 96]], 1200); stage.after(1250, () => stage.hide('hashKey')); }
      },
      {
        title: '預算不夠：截在圖片之前', description: '這一步的 encoder budget 或 encoder cache 空間不夠時，scheduler 只排圖片前面的文字 token，整張圖留到下一步；encoder 通常是雙向 attention，一個 item 要一次算完。',
        do(stage) {
          stage.on(['arrow1', 'arrow2', 'arrow3'], false); stage.highlight(['scheduler', 'promptToken0', 'promptToken1', 'promptToken2', 'promptToken3', 'promptToken4', 'promptToken5']);
          stage.fill('budget', 0.25); stage.barColor('budget', 'hot'); stage.on('cut', 'hot'); stage.show(['cut', 'cutLabel']);
        }
      },
      {
        title: '下一步：排入圖片並跑 ViT', description: '預算重置後夠了，scheduler 把整張圖排進來，<code>EncoderCacheManager</code> 先依 <code>mm_hash</code> 配好空間；ViT 在 worker 上算出 embedding，存進 encoder cache。',
        milliseconds: 2000,
        do(stage) {
          stage.hide(['cut', 'cutLabel']); stage.fill('budget', 1); stage.barColor('budget', 'success');
          stage.highlight(['encoderCacheManager', 'visionTransformer', ...PLACEHOLDER_POSITIONS.map(position => 'promptToken' + position)]); stage.on(['arrow6', 'arrow7']);
          stage.show('imageChip'); stage.move('imageChip', [[510, 137], [535, 137], [535, 96], [665, 96], [665, 162]], 1400); stage.after(1450, () => stage.hide('imageChip'));
        }
      },
      {
        title: 'Embedding 填進 placeholder', description: 'LM forward 時，placeholder token 換成 encoder cache 裡的 embedding，與文字 token 一起進入語言模型。',
        do(stage) { stage.on(['arrow6', 'arrow7'], false); stage.on('arrow8'); stage.highlight(['encoderCache', 'languageModel']); PLACEHOLDER_POSITIONS.forEach((position, order) => stage.after(order * 90, () => { stage.paint('promptToken' + position, 'solid', 'warning'); stage.label('promptToken' + position, 'emb'); })); }
      },
      {
        title: '同一張圖再出現：直接命中', description: '<code>EncoderCacheManager</code> 以 <code>mm_hash</code> 計參照，空間不足時才 evict。另一個請求帶同一張圖時直接重用 embedding，不再跑 ViT；<code>--encoder-cache-size</code> 可直接指定大小。',
        milliseconds: 1800,
        do(stage) { stage.on('arrow8', false); stage.dim('visionTransformer'); stage.highlight(['encoderCacheManager', 'encoderCache']); stage.show('hashHit'); stage.move('hashHit', [[520, 234], [535, 234], [535, 172], [665, 172]], 1200); stage.after(1250, () => stage.hide('hashHit')); }
      },
      {
        title: 'ViT 加速與拆分', description: '<code>--mm-encoder-tp-mode data</code>（v0.10.2）讓每個 TP rank 持有完整 encoder、分片處理影像；<code>cudagraph_mm_encoder</code> 擷取 encoder 的 CUDA graph。兩者預設都關、需要模型支援；encoder 也能拆成獨立 instance（EPD／EC connector）。',
        do(stage) { stage.dim('visionTransformer', false); stage.label('visionTransformer', 'ViT encoder\ndata TP／CUDA graph（選用）'); stage.highlight(['visionTransformer']); }
      }
    ]
  });
}
