{
  const R = [['A', 'lora-1', 'r1'], ['B', 'lora-2', 'r2'], ['C', 'base', 'grey'], ['D', 'lora-1', 'r1'], ['E', 'lora-3', 'r3']];
  const RY = r => 44 + r * 56;
  const WPARK = { A: 270, B: 330, C: 390, D: 450 };
  const SUM = { A: 280, B: 340, D: 400, C: 460 };
  VA.add({
    ch: 'ch-model', id: 'lora', h: 420,
    title: 'Multi-LoRA：一批混跑多個 adapter',
    lead: '同一個 base model 可以在同一個 batch 裡服務掛不同 adapter 的請求：base weight 整批算一次，LoRA 只對各自的 token 補上低秩的修正。',
    alt: '五個請求分別使用 lora-1、lora-2、只用 base 與 lora-3；base weight 整批共用，Punica kernel 依 token 的 adapter 做 shrink 與 expand，GPU slot 數受 max_loras 限制，CPU 端有 LRU cache',
    ver: [['multi-LoRA', 'v0.3.0', '，V1 v0.7.3'], ['執行期載入 adapter', 'v0.6.1'], ['LoRA resolver', 'v0.8.5'], ['MoE LoRA', 'v0.11.1']],
    build(S) {
      S.zone('zb', 10, 10, 190, 400, '本步 batch', 'zA');
      S.zone('zg', 210, 10, 360, 400, 'GPU worker（一個 linear 層）', 'zC');
      S.zone('zc', 580, 10, 210, 400, 'CPU', 'zB');
      R.forEach(([n, a, c], r) => {
        S.box('n' + n, 24, RY(r), 40, 32, n, { v: 's', c, tcls: 't-k' });
        S.text('a' + n, 74, RY(r) + 16, a, { size: 13 });
      });
      S.text('enote', 24, 330, '超過 max_loras，等下一步', { size: 12, c: 'hot', op: 0 });
      S.arrow('a_in', [[200, 150], [218, 150]], { head: false });
      S.arrow('a_in1', [[218, 150], [218, 89], [228, 89]]);
      S.arrow('a_in2', [[218, 150], [218, 198], [228, 198]]);
      S.box('W', 230, 44, 320, 90, 'base weight W\n整批共用，一次矩陣乘法', { size: 13 });
      S.box('shr', 230, 170, 150, 56, 'shrink\nx · A（降到 rank r）', { size: 12.5 });
      S.box('exp', 400, 170, 150, 56, 'expand\n· B（升回 hidden）', { size: 12.5 });
      S.arrow('a_ws', [[390, 134], [390, 260]], { label: 'x·W', at: [390, 244] });
      S.arrow('a_se', [[380, 198], [398, 198]]);
      S.arrow('a_es', [[475, 226], [475, 260]]);
      S.box('sum', 230, 262, 320, 50, '輸出 = x·W + x·A·B', { size: 13 });
      S.text('slt', 230, 336, 'GPU LoRA slot（--max-loras 2，示意）', { size: 12, cls: 't-b t-mute' });
      S.box('sl0', 230, 350, 150, 44, 'lora-1', { v: 't', c: 'r1', size: 13 });
      S.box('sl1', 400, 350, 150, 44, 'lora-2', { v: 't', c: 'r2', size: 13 });
      S.text('lrt', 596, 44, 'LoRA LRU cache', { size: 13, cls: 't-b' });
      [['lora-1', 'r1'], ['lora-2', 'r2'], ['lora-3', 'r3'], ['lora-4', 'r4']].forEach(([a, c], k) => S.box('c' + k, 596, 62 + k * 50, 178, 40, a, { v: 't', c, size: 13 }));
      S.box('res', 596, 330, 178, 56, 'resolver\nfilesystem／HF Hub', { size: 12.5 });
      S.arrow('a_res', [[685, 328], [685, 256]], { label: '執行期載入', at: [693, 292], anchor: 'start' });
      R.slice(0, 4).forEach(([n, , c], r) => S.chip('k' + n, 150, RY(r) + 16, n, { op: 0, c, w: 28 }));
      S.chip('l3', 685, 182, 'lora-3', { op: 0, c: 'r3' });
      S.chip('l5', 685, 358, 'lora-5', { op: 0, c: 'warn' });
    },
    steps: [
      { t: '一批混了多個 adapter', d: 'A、D 用 lora-1，B 用 lora-2，C 只用 base model，E 要 lora-3。圖中 <code>--max-loras</code> 以 2 示意（預設 1），<code>--max-lora-rank</code> 預設 16。' },
      {
        t: 'Scheduler 限制每步的 adapter 數', d: '每一步不同 adapter 的數量不能超過 <code>max_loras</code>。排進 E 會讓這一步需要 3 個 adapter，所以 E 先留在 waiting。',
        do(S) { S.dim(['nE', 'aE']); S.show('enote'); }
      },
      {
        t: 'Base weight 一次算完整批', d: '所有 token 共用同一份 base weight，照常做一次大矩陣乘法，不因 adapter 不同而拆批。',
        do(S) {
          S.hl(['W']); S.on(['a_in', 'a_in1']);
          ['A', 'B', 'C', 'D'].forEach((n, k) => { S.show('k' + n); S.move('k' + n, [[210, 150], [WPARK[n], 134]], 900, k * 120); });
        }
      },
      {
        t: 'Punica shrink／expand 只補各自的 LoRA', d: '<code>PunicaWrapperGPU</code> 的 Triton kernel 依每個 token 的 adapter 索引，先乘低秩的 A（shrink）再乘 B（expand），加回 base 的輸出；C 沒有 LoRA，直接用 x·W。',
        ms: 2400,
        do(S) {
          S.on(['a_in', 'a_in1'], false); S.on(['a_in2', 'a_se', 'a_es', 'a_ws']); S.hl(['shr', 'exp', 'sum']);
          [['A', 260, 430], ['B', 305, 475], ['D', 350, 520]].forEach(([n, x1, x2], k) =>
            S.move('k' + n, [[x1, 226], [x2, 226], [SUM[n], 312]], 1600, k * 150));
          S.move('kC', [[390, 260], [SUM.C, 312]], 1200, 300);
          S.ping(['sl0', 'sl1'], 'cob', 500);
        }
      },
      {
        t: 'GPU slot 換成下一步要的 adapter', d: '<code>LRUCacheWorkerLoRAManager</code> 管 GPU slot 與 CPU 端的 LRU。B 完成後 lora-2 不再需要，下一步排 E 時把 lora-3 從 CPU 換進這個 slot。',
        ms: 2000,
        do(S) {
          S.on(['a_in2', 'a_se', 'a_es', 'a_ws'], false); S.hl([]);
          S.hide(['kA', 'kB', 'kC', 'kD']); S.dim(['nB', 'aB']); S.label('aB', '完成');
          S.show('l3'); S.move('l3', [[575, 182], [575, 372], [475, 372]], 1200);
          S.after(1250, () => { S.hide('l3'); S.label('sl1', 'lora-3'); S.color('sl1', 'r3'); S.hide('enote'); S.dim(['nE', 'aE'], false); S.label('aE', 'lora-3（排入）'); S.hl(['sl1']); });
        }
      },
      {
        t: '執行期載入新 adapter', d: '設 <code>VLLM_ALLOW_RUNTIME_LORA_UPDATING=1</code> 才開放 <code>/v1/load_lora_adapter</code>；請求的 model 名稱還沒載入時，<code>resolve_lora</code> 依序詢問已註冊的 resolver（filesystem、HF Hub）。只能用在可信環境，也不能搭配多個 API server。',
        ms: 1800,
        do(S) {
          S.hl(['res']); S.on('a_res'); S.show('l5'); S.move('l5', [[685, 232]], 1000);
          S.after(1050, () => { S.hide('l5'); S.label('c3', 'lora-5'); S.color('c3', 'warn'); S.hl(['c3']); });
        }
      }
    ]
  });
}
