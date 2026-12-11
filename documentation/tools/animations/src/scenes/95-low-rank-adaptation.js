{
  const REQUESTS = [['A', 'lora-1', 'series-1'], ['B', 'lora-2', 'series-2'], ['C', 'base', 'grey'], ['D', 'lora-1', 'series-1'], ['E', 'lora-3', 'series-3']];
  const ROW_Y = row => 44 + row * 56;
  const WEIGHT_PARKING_X = { A: 270, B: 330, C: 390, D: 450 };
  const SUM_PARKING_X = { A: 280, B: 340, D: 400, C: 460 };
  Animations.add({
    chapter: 'chapter-model', id: 'low-rank-adaptation', height: 420,
    title: 'Multi-LoRA：一批混跑多個 adapter',
    lead: '同一個 base model 可以在同一個 batch 裡服務掛不同 adapter 的請求：base weight 整批算一次，LoRA 只對各自的 token 補上低秩的修正。',
    alternativeText: '五個請求分別使用 lora-1、lora-2、只用 base 與 lora-3；base weight 整批共用，Punica kernel 依 token 的 adapter 做 shrink 與 expand，GPU slot 數受 max_loras 限制，CPU 端有 LRU cache',
    versions: [['multi-LoRA', 'v0.3.0', '，V1 v0.7.3'], ['執行期載入 adapter', 'v0.6.1'], ['LoRA resolver', 'v0.8.5'], ['MoE LoRA', 'v0.11.1']],
    build(stage) {
      stage.zone('batchZone', 10, 10, 190, 400, '本步 batch', 'zone-blue');
      stage.zone('gpuZone', 210, 10, 360, 400, 'GPU worker（一個 linear 層）', 'zone-green');
      stage.zone('cpuZone', 580, 10, 210, 400, 'CPU', 'zone-orange');
      REQUESTS.forEach(([name, adapter, color], row) => {
        stage.box('request' + name, 24, ROW_Y(row), 40, 32, name, { variant: 'solid', color, textClass: 'text-figure' });
        stage.text('adapterLabel' + name, 74, ROW_Y(row) + 16, adapter, { size: 13 });
      });
      stage.text('waitingNote', 24, 330, '超過 max_loras，等下一步', { size: 12, color: 'hot', opacity: 0 });
      stage.arrow('arrowInput', [[200, 150], [218, 150]], { head: false });
      stage.arrow('arrowInput1', [[218, 150], [218, 89], [228, 89]]);
      stage.arrow('arrowInput2', [[218, 150], [218, 198], [228, 198]]);
      stage.box('baseWeight', 230, 44, 320, 90, 'base weight W\n整批共用，一次矩陣乘法', { size: 13 });
      stage.box('shrink', 230, 170, 150, 56, 'shrink\nx · A（降到 rank r）', { size: 12.5 });
      stage.box('expand', 400, 170, 150, 56, 'expand\n· B（升回 hidden）', { size: 12.5 });
      stage.arrow('arrowWeightSum', [[390, 134], [390, 260]], { label: 'x·W', at: [390, 244] });
      stage.arrow('arrowShrinkExpand', [[380, 198], [398, 198]]);
      stage.arrow('arrowExpandSum', [[475, 226], [475, 260]]);
      stage.box('sum', 230, 262, 320, 50, '輸出 = x·W + x·A·B', { size: 13 });
      stage.text('slotTitle', 230, 336, 'GPU LoRA slot（--max-loras 2，示意）', { size: 12, className: 'text-bold text-muted' });
      stage.box('slot0', 230, 350, 150, 44, 'lora-1', { variant: 'tint', color: 'series-1', size: 13 });
      stage.box('slot1', 400, 350, 150, 44, 'lora-2', { variant: 'tint', color: 'series-2', size: 13 });
      stage.text('cacheTitle', 596, 44, 'LoRA LRU cache', { size: 13, className: 'text-bold' });
      [['lora-1', 'series-1'], ['lora-2', 'series-2'], ['lora-3', 'series-3'], ['lora-4', 'series-4']].forEach(([adapter, color], entry) => stage.box('cacheEntry' + entry, 596, 62 + entry * 50, 178, 40, adapter, { variant: 'tint', color, size: 13 }));
      stage.box('resolver', 596, 330, 178, 56, 'resolver\nfilesystem／HF Hub', { size: 12.5 });
      stage.arrow('arrowResolver', [[685, 328], [685, 256]], { label: '執行期載入', at: [693, 292], anchor: 'start' });
      REQUESTS.slice(0, 4).forEach(([name, , color], row) => stage.chip('token' + name, 150, ROW_Y(row) + 16, name, { opacity: 0, color, width: 28 }));
      stage.chip('adapterChip3', 685, 182, 'lora-3', { opacity: 0, color: 'series-3' });
      stage.chip('adapterChip5', 685, 358, 'lora-5', { opacity: 0, color: 'warning' });
    },
    steps: [
      { title: '一批混了多個 adapter', description: 'A、D 用 lora-1，B 用 lora-2，C 只用 base model，E 要 lora-3。圖中 <code>--max-loras</code> 以 2 示意（預設 1），<code>--max-lora-rank</code> 預設 16。' },
      {
        title: 'Scheduler 限制每步的 adapter 數', description: '每一步不同 adapter 的數量不能超過 <code>max_loras</code>。排進 E 會讓這一步需要 3 個 adapter，所以 E 先留在 waiting。',
        do(stage) { stage.dim(['requestE', 'adapterLabelE']); stage.show('waitingNote'); }
      },
      {
        title: 'Base weight 一次算完整批', description: '所有 token 共用同一份 base weight，照常做一次大矩陣乘法，不因 adapter 不同而拆批。',
        do(stage) {
          stage.highlight(['baseWeight']); stage.on(['arrowInput', 'arrowInput1']);
          ['A', 'B', 'C', 'D'].forEach((name, order) => { stage.show('token' + name); stage.move('token' + name, [[210, 150], [WEIGHT_PARKING_X[name], 134]], 900, order * 120); });
        }
      },
      {
        title: 'Punica shrink／expand 只補各自的 LoRA', description: '<code>PunicaWrapperGPU</code> 的 Triton kernel 依每個 token 的 adapter 索引，先乘低秩的 A（shrink）再乘 B（expand），加回 base 的輸出；C 沒有 LoRA，直接用 x·W。',
        milliseconds: 2400,
        do(stage) {
          stage.on(['arrowInput', 'arrowInput1'], false); stage.on(['arrowInput2', 'arrowShrinkExpand', 'arrowExpandSum', 'arrowWeightSum']); stage.highlight(['shrink', 'expand', 'sum']);
          [['A', 260, 430], ['B', 305, 475], ['D', 350, 520]].forEach(([name, x1, x2], order) =>
            stage.move('token' + name, [[x1, 226], [x2, 226], [SUM_PARKING_X[name], 312]], 1600, order * 150));
          stage.move('tokenC', [[390, 260], [SUM_PARKING_X.C, 312]], 1200, 300);
          stage.ping(['slot0', 'slot1'], 'cobalt', 500);
        }
      },
      {
        title: 'GPU slot 換成下一步要的 adapter', description: '<code>LRUCacheWorkerLoRAManager</code> 管 GPU slot 與 CPU 端的 LRU。B 完成後 lora-2 不再需要，下一步排 E 時把 lora-3 從 CPU 換進這個 slot。',
        milliseconds: 2000,
        do(stage) {
          stage.on(['arrowInput2', 'arrowShrinkExpand', 'arrowExpandSum', 'arrowWeightSum'], false); stage.highlight([]);
          stage.hide(['tokenA', 'tokenB', 'tokenC', 'tokenD']); stage.dim(['requestB', 'adapterLabelB']); stage.label('adapterLabelB', '完成');
          stage.show('adapterChip3'); stage.move('adapterChip3', [[575, 182], [575, 372], [475, 372]], 1200);
          stage.after(1250, () => { stage.hide('adapterChip3'); stage.label('slot1', 'lora-3'); stage.color('slot1', 'series-3'); stage.hide('waitingNote'); stage.dim(['requestE', 'adapterLabelE'], false); stage.label('adapterLabelE', 'lora-3（排入）'); stage.highlight(['slot1']); });
        }
      },
      {
        title: '執行期載入新 adapter', description: '設 <code>VLLM_ALLOW_RUNTIME_LORA_UPDATING=1</code> 才開放 <code>/v1/load_lora_adapter</code>；請求的 model 名稱還沒載入時，<code>resolve_lora</code> 依序詢問已註冊的 resolver（filesystem、HF Hub）。只能用在可信環境，也不能搭配多個 API server。',
        milliseconds: 1800,
        do(stage) {
          stage.highlight(['resolver']); stage.on('arrowResolver'); stage.show('adapterChip5'); stage.move('adapterChip5', [[685, 232]], 1000);
          stage.after(1050, () => { stage.hide('adapterChip5'); stage.label('cacheEntry3', 'lora-5'); stage.color('cacheEntry3', 'warning'); stage.highlight(['cacheEntry3']); });
        }
      }
    ]
  });
}
