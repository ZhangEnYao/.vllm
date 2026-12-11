{
  const MS = ['get_num_new_matched_tokens', 'update_state_after_alloc', 'build_connector_meta', 'update_connector_output', 'request_finished'];
  const MW = ['pre_forward', 'wait_for_layer_load', 'save_kv_layer', 'post_forward'];
  const WX = [10, 406], CX = w => WX[w] + 97;
  const m = i => 'm' + i, h = (w, i) => `h${w}_${i}`, hw = i => [h(0, i), h(1, i)];
  const cells = (a, b) => [0, 1].flatMap(w => Array.from({ length: b - a }, (_, j) => `k${w}_${a + j}`));
  const step = (S, ids, done) => { if (done) S.paint(done, 't', 'cob'); S.paint(ids, 's', 'cob'); };
  VA.add({
    ch: 'ch-kv', id: 'connector', h: 460,
    title: 'KV connector：同一個 class，兩個角色',
    lead: 'KV 從外部進來或送出去，都由 KV connector 處理。圖中請求 R 的 prefix KV 在外部來源命中，看 EngineCore 端如何規劃、worker 端如何把它載進 paged KV cache。',
    alt: 'EngineCore 內的 SCHEDULER 角色查外部命中、配 block、打包 metadata；每個 GPU worker 內的 WORKER 角色在 forward 前後載入與儲存 KV，再回報完成',
    ver: [['KV connector API V1', 'v0.8.5'], ['MultiConnector', 'v0.9.0'], ['kv_load_failure_policy', 'v0.13.0', '，v0.17.0 起預設 fail']],
    build(S) {
      S.zone('zB', 10, 10, 780, 148, 'EngineCore', 'zB');
      S.box('sched', 24, 38, 170, 46, 'Scheduler');
      S.arrow('a_sc', [[194, 61], [214, 61]]);
      S.box('cs', 216, 38, 180, 46, 'Connector（SCHEDULER）', { v: 't', c: 'cob', size: 12.5 });
      S.box('agg', 24, 96, 170, 32, 'KVOutputAggregator', { size: 12 });
      S.arrow('a_agg', [[109, 96], [109, 86]]);
      S.text('rst', 318, 108, 'R：WAITING', { size: 12, cls: 't-b' });
      S.text('bt', 318, 130, '本步 batch：A、B', { size: 12, cls: 't-mute' });
      MS.forEach((n, i) => S.box(m(i), 520, 20 + i * 25, 256, 21, n, { size: 12, rx: 10 }));
      S.arrow('bstem', [[306, 84], [306, 170]], { head: false });
      S.arrow('bbus', [[60, 170], [CX(1), 170]], { head: false });
      S.arrow('bup', [[60, 170], [60, 130]]);
      [0, 1].forEach(w => {
        const x = WX[w];
        S.zone('w' + w, x, 184, 384, 190, `GPU worker ${w}（TP rank ${w}）`, 'zC', { ly: 176, lx: 372, anchor: 'end' });
        S.arrow('bd' + w, [[CX(w), 170], [CX(w), 204]]);
        S.box('cw' + w, x + 12, 206, 170, 44, 'Connector\nWORKER 角色', { v: 't', c: 'cob', size: 12.5 });
        MW.forEach((n, i) => S.box(h(w, i), x + 194, 204 + i * 25, 178, 21, n, { size: 12, rx: 10 }));
        for (let j = 0; j < 6; j++) S.box(`k${w}_${j}`, x + 12 + j * 28, 268, 24, 22, '', { v: j < 2 ? 's' : 'n', c: 'r2', rx: 4 });
        S.text('kvl' + w, x + 12, 306, 'paged KV cache', { size: 12, cls: 't-mute' });
        S.arrow('ld' + w, [[x + 130, 390], [x + 130, 293]], { label: 'load', at: [x + 124, 334], anchor: 'end' });
        S.arrow('sv' + w, [[x + 160, 293], [x + 160, 390]], { label: 'save', at: [x + 166, 334], anchor: 'start' });
      });
      S.zone('ext', 10, 392, 780, 60, '外部 KV 來源：CPU tier、遠端 P、KV store', 'zA');
      for (let j = 0; j < 4; j++) S.box('x' + j, 520 + j * 36, 412, 30, 26, '', { v: 's', c: 'r1', rx: 4 });
      S.text('xl', 676, 425, 'R 的 KV', { size: 12, cls: 't-mute' });
      [0, 1].forEach(w => {
        S.chip('mt' + w, 306, 120, 'connector meta', { op: 0 });
        S.chip('rs' + w, CX(w), 206, 'finished_recving', { op: 0, c: 'ok' });
      });
    },
    steps: [
      { t: '同一個 class，建立兩次', d: '<code>KVConnectorBase_V1</code> 的子類別在 EngineCore 裡以 SCHEDULER 角色建立一次，在每個 GPU worker 裡以 WORKER 角色再建立一次。前者只做規劃，後者才真正搬資料。' },
      {
        t: '查外部命中', d: '請求 R 查完本地 prefix cache 後，scheduler 呼叫 <code>get_num_new_matched_tokens</code>：connector 回報外部還有幾個 token 的 KV 可用，以及要不要非同步載入。',
        do(S) { S.hl(['sched', 'cs']); step(S, m(0)); S.ping(['x0', 'x1', 'x2', 'x3'], 'ok'); }
      },
      {
        t: '配好 block，R 先停在一旁', d: '<code>allocate_slots</code> 配好 block 後呼叫 <code>update_state_after_alloc</code>。需要非同步載入的 R 進入 <code>WAITING_FOR_REMOTE_KVS</code>，不佔本步 batch，A、B 照常執行。',
        do(S) { step(S, m(1), m(0)); S.paint(cells(2, 6), 't', 'warn'); S.label('rst', 'R：WAITING_FOR_REMOTE_KVS'); S.label('bt', '本步 batch：A、B（R 不佔位）'); }
      },
      {
        t: '規劃隨 SchedulerOutput 下去', d: '<code>build_connector_meta</code> 把要載入、要儲存的 block 清單打包，隨 <code>SchedulerOutput</code> 廣播給每個 worker。',
        ms: 1700,
        do(S) {
          S.hl(['cs']); step(S, m(2), m(1)); S.on(['bstem', 'bbus', 'bd0', 'bd1']);
          [0, 1].forEach(w => { S.show('mt' + w); S.move('mt' + w, [[306, 170], [CX(w), 170], [CX(w), 206]], 1200); });
          S.after(1250, () => S.hide(['mt0', 'mt1']));
        }
      },
      {
        t: 'Worker 在 forward 前開始載入', d: 'WORKER 角色在 <code>pre_forward</code> 綁定 metadata、呼叫 <code>start_load_kv</code>；KV 從外部來源寫進各 rank 的 paged KV cache。MRV2 裡這層包裝是 <code>ActiveKVConnector</code>。',
        ms: 1800,
        do(S) {
          S.on(['bstem', 'bbus', 'bd0', 'bd1'], false); S.hl(['cw0', 'cw1']); step(S, hw(0));
          S.on(['ld0', 'ld1']); S.flow(['ld0', 'ld1']);
          for (let j = 2; j < 6; j++) S.after((j - 2) * 300, () => S.paint([`k0_${j}`, `k1_${j}`], 's', 'r1'));
        }
      },
      {
        t: '每一層同步，必要時也儲存', d: '逐層 forward 時，<code>wait_for_layer_load</code> 確保該層的 KV 已經到位；<code>save_kv_layer</code> 把新算出的 KV 往外送，例如 offload 到 CPU，或 PD 分離時由 P 端送出。',
        do(S) { S.on(['ld0', 'ld1'], false); step(S, [...hw(1), ...hw(2)], hw(0)); S.on(['sv0', 'sv1']); S.flow(['sv0', 'sv1']); }
      },
      {
        t: '回報完成，跨 rank 匯總', d: '<code>post_forward</code> 呼叫 <code>wait_for_save</code> 與 <code>get_transfer_results</code>，各 rank 回報傳輸完成的請求；<code>KVOutputAggregator</code> 匯總後，scheduler 以 <code>update_connector_output</code> 更新狀態，R 回到 WAITING，下一步就能排程。',
        ms: 1800,
        do(S) {
          S.on(['sv0', 'sv1'], false); step(S, hw(3), [...hw(1), ...hw(2)]); S.hl(['agg']);
          [0, 1].forEach(w => { S.show('rs' + w); S.move('rs' + w, [[CX(w), 170], [60, 170], [60, 130]], 1200); });
          S.after(1250, () => { S.hide(['rs0', 'rs1']); step(S, m(3), m(2)); S.label('rst', 'R：KV 已到，回到 WAITING'); S.label('bt', '下一步就能排進 batch'); });
        }
      },
      {
        t: '結束時決定何時釋放', d: '請求結束時，<code>request_finished</code> 可以要求延後釋放 block（例如等 D 端把 KV 拉走），並回傳 <code>kv_transfer_params</code>。載入失敗依 <code>kv_load_failure_policy</code> 處理，v0.17.0 起預設 <code>fail</code>，可改成 <code>recompute</code>。',
        do(S) { S.hl(['cs']); S.paint(hw(3), 't', 'cob'); step(S, m(4), m(3)); S.label('rst', 'R：FINISHED，block 延後釋放'); S.label('bt', 'kv_transfer_params 回傳前端'); }
      }
    ]
  });
}
