{
  const SCHEDULER_METHODS = ['get_num_new_matched_tokens', 'update_state_after_alloc', 'build_connector_meta', 'update_connector_output', 'request_finished'];
  const WORKER_METHODS = ['pre_forward', 'wait_for_layer_load', 'save_kv_layer', 'post_forward'];
  const WORKER_X = [10, 406], CONNECTOR_CENTER_X = worker => WORKER_X[worker] + 97;
  const schedulerMethod = index => 'schedulerMethod' + index, workerMethod = (worker, index) => `workerMethod${worker}_${index}`, workerMethodPair = index => [workerMethod(0, index), workerMethod(1, index)];
  const cells = (start, end) => [0, 1].flatMap(worker => Array.from({ length: end - start }, (_, offset) => `cacheBlock${worker}_${start + offset}`));
  const step = (stage, ids, done) => { if (done) stage.paint(done, 'tint', 'cobalt'); stage.paint(ids, 'solid', 'cobalt'); };
  Animations.add({
    chapter: 'chapter-key-value-connector', id: 'connector', height: 460,
    title: 'KV connector：同一個 class，兩個角色',
    lead: 'KV 從外部進來或送出去，都由 KV connector 處理。圖中請求 R 的 prefix KV 在外部來源命中，看 EngineCore 端如何規劃、worker 端如何把它載進 paged KV cache。',
    alternativeText: 'EngineCore 內的 SCHEDULER 角色查外部命中、配 block、打包 metadata；每個 GPU worker 內的 WORKER 角色在 forward 前後載入與儲存 KV，再回報完成',
    versions: [['KV connector API V1', 'v0.8.5'], ['MultiConnector', 'v0.9.0'], ['kv_load_failure_policy', 'v0.13.0', '，v0.17.0 起預設 fail']],
    build(stage) {
      stage.zone('engineCoreZone', 10, 10, 780, 148, 'EngineCore', 'zone-orange');
      stage.box('scheduler', 24, 38, 170, 46, 'Scheduler');
      stage.arrow('arrowSchedulerConnector', [[194, 61], [214, 61]]);
      stage.box('schedulerConnector', 216, 38, 180, 46, 'Connector（SCHEDULER）', { variant: 'tint', color: 'cobalt', size: 12.5 });
      stage.box('aggregator', 24, 96, 170, 32, 'KVOutputAggregator', { size: 12 });
      stage.arrow('arrowAggregator', [[109, 96], [109, 86]]);
      stage.text('requestState', 318, 108, 'R：WAITING', { size: 12, className: 'text-bold' });
      stage.text('batchText', 318, 130, '本步 batch：A、B', { size: 12, className: 'text-muted' });
      SCHEDULER_METHODS.forEach((method, index) => stage.box(schedulerMethod(index), 520, 20 + index * 25, 256, 21, method, { size: 12, rx: 10 }));
      stage.arrow('busStem', [[306, 84], [306, 170]], { head: false });
      stage.arrow('bus', [[60, 170], [CONNECTOR_CENTER_X(1), 170]], { head: false });
      stage.arrow('busUp', [[60, 170], [60, 130]]);
      [0, 1].forEach(worker => {
        const x = WORKER_X[worker];
        stage.zone('workerZone' + worker, x, 184, 384, 190, `GPU worker ${worker}（TP rank ${worker}）`, 'zone-green', { labelY: 176, labelX: 372, anchor: 'end' });
        stage.arrow('busDown' + worker, [[CONNECTOR_CENTER_X(worker), 170], [CONNECTOR_CENTER_X(worker), 204]]);
        stage.box('workerConnector' + worker, x + 12, 206, 170, 44, 'Connector\nWORKER 角色', { variant: 'tint', color: 'cobalt', size: 12.5 });
        WORKER_METHODS.forEach((method, index) => stage.box(workerMethod(worker, index), x + 194, 204 + index * 25, 178, 21, method, { size: 12, rx: 10 }));
        for (let block = 0; block < 6; block++) stage.box(`cacheBlock${worker}_${block}`, x + 12 + block * 28, 268, 24, 22, '', { variant: block < 2 ? 'solid' : 'neutral', color: 'series-2', rx: 4 });
        stage.text('cacheLabel' + worker, x + 12, 306, 'paged KV cache', { size: 12, className: 'text-muted' });
        stage.arrow('loadArrow' + worker, [[x + 130, 390], [x + 130, 293]], { label: 'load', at: [x + 124, 334], anchor: 'end' });
        stage.arrow('saveArrow' + worker, [[x + 160, 293], [x + 160, 390]], { label: 'save', at: [x + 166, 334], anchor: 'start' });
      });
      stage.zone('externalSource', 10, 392, 780, 60, '外部 KV 來源：CPU tier、遠端 P、KV store', 'zone-blue');
      for (let block = 0; block < 4; block++) stage.box('externalBlock' + block, 520 + block * 36, 412, 30, 26, '', { variant: 'solid', color: 'series-1', rx: 4 });
      stage.text('externalLabel', 676, 425, 'R 的 KV', { size: 12, className: 'text-muted' });
      [0, 1].forEach(worker => {
        stage.chip('metadataChip' + worker, 306, 120, 'connector meta', { opacity: 0 });
        stage.chip('finishedReceivingChip' + worker, CONNECTOR_CENTER_X(worker), 206, 'finished_recving', { opacity: 0, color: 'success' });
      });
    },
    steps: [
      { title: '同一個 class，建立兩次', description: '<code>KVConnectorBase_V1</code> 的子類別在 EngineCore 裡以 SCHEDULER 角色建立一次，在每個 GPU worker 裡以 WORKER 角色再建立一次。前者只做規劃，後者才真正搬資料。' },
      {
        title: '查外部命中', description: '請求 R 查完本地 prefix cache 後，scheduler 呼叫 <code>get_num_new_matched_tokens</code>：connector 回報外部還有幾個 token 的 KV 可用，以及要不要非同步載入。',
        do(stage) { stage.highlight(['scheduler', 'schedulerConnector']); step(stage, schedulerMethod(0)); stage.ping(['externalBlock0', 'externalBlock1', 'externalBlock2', 'externalBlock3'], 'success'); }
      },
      {
        title: '配好 block，R 先停在一旁', description: '<code>allocate_slots</code> 配好 block 後呼叫 <code>update_state_after_alloc</code>。需要非同步載入的 R 進入 <code>WAITING_FOR_REMOTE_KVS</code>，不佔本步 batch，A、B 照常執行。',
        do(stage) { step(stage, schedulerMethod(1), schedulerMethod(0)); stage.paint(cells(2, 6), 'tint', 'warning'); stage.label('requestState', 'R：WAITING_FOR_REMOTE_KVS'); stage.label('batchText', '本步 batch：A、B（R 不佔位）'); }
      },
      {
        title: '規劃隨 SchedulerOutput 下去', description: '<code>build_connector_meta</code> 把要載入、要儲存的 block 清單打包，隨 <code>SchedulerOutput</code> 廣播給每個 worker。',
        milliseconds: 1700,
        do(stage) {
          stage.highlight(['schedulerConnector']); step(stage, schedulerMethod(2), schedulerMethod(1)); stage.on(['busStem', 'bus', 'busDown0', 'busDown1']);
          [0, 1].forEach(worker => { stage.show('metadataChip' + worker); stage.move('metadataChip' + worker, [[306, 170], [CONNECTOR_CENTER_X(worker), 170], [CONNECTOR_CENTER_X(worker), 206]], 1200); });
          stage.after(1250, () => stage.hide(['metadataChip0', 'metadataChip1']));
        }
      },
      {
        title: 'Worker 在 forward 前開始載入', description: 'WORKER 角色在 <code>pre_forward</code> 綁定 metadata、呼叫 <code>start_load_kv</code>；KV 從外部來源寫進各 rank 的 paged KV cache。MRV2 裡這層包裝是 <code>ActiveKVConnector</code>。',
        milliseconds: 1800,
        do(stage) {
          stage.on(['busStem', 'bus', 'busDown0', 'busDown1'], false); stage.highlight(['workerConnector0', 'workerConnector1']); step(stage, workerMethodPair(0));
          stage.on(['loadArrow0', 'loadArrow1']); stage.flow(['loadArrow0', 'loadArrow1']);
          for (let block = 2; block < 6; block++) stage.after((block - 2) * 300, () => stage.paint([`cacheBlock0_${block}`, `cacheBlock1_${block}`], 'solid', 'series-1'));
        }
      },
      {
        title: '每一層同步，必要時也儲存', description: '逐層 forward 時，<code>wait_for_layer_load</code> 確保該層的 KV 已經到位；<code>save_kv_layer</code> 把新算出的 KV 往外送，例如 offload 到 CPU，或 PD 分離時由 P 端送出。',
        do(stage) { stage.on(['loadArrow0', 'loadArrow1'], false); step(stage, [...workerMethodPair(1), ...workerMethodPair(2)], workerMethodPair(0)); stage.on(['saveArrow0', 'saveArrow1']); stage.flow(['saveArrow0', 'saveArrow1']); }
      },
      {
        title: '回報完成，跨 rank 匯總', description: '<code>post_forward</code> 呼叫 <code>wait_for_save</code> 與 <code>get_transfer_results</code>，各 rank 回報傳輸完成的請求；<code>KVOutputAggregator</code> 匯總後，scheduler 以 <code>update_connector_output</code> 更新狀態，R 回到 WAITING，下一步就能排程。',
        milliseconds: 1800,
        do(stage) {
          stage.on(['saveArrow0', 'saveArrow1'], false); step(stage, workerMethodPair(3), [...workerMethodPair(1), ...workerMethodPair(2)]); stage.highlight(['aggregator']);
          [0, 1].forEach(worker => { stage.show('finishedReceivingChip' + worker); stage.move('finishedReceivingChip' + worker, [[CONNECTOR_CENTER_X(worker), 170], [60, 170], [60, 130]], 1200); });
          stage.after(1250, () => { stage.hide(['finishedReceivingChip0', 'finishedReceivingChip1']); step(stage, schedulerMethod(3), schedulerMethod(2)); stage.label('requestState', 'R：KV 已到，回到 WAITING'); stage.label('batchText', '下一步就能排進 batch'); });
        }
      },
      {
        title: '結束時決定何時釋放', description: '請求結束時，<code>request_finished</code> 可以要求延後釋放 block（例如等 D 端把 KV 拉走），並回傳 <code>kv_transfer_params</code>。載入失敗依 <code>kv_load_failure_policy</code> 處理，v0.17.0 起預設 <code>fail</code>，可改成 <code>recompute</code>。',
        do(stage) { stage.highlight(['schedulerConnector']); stage.paint(workerMethodPair(3), 'tint', 'cobalt'); step(stage, schedulerMethod(4), schedulerMethod(3)); stage.label('requestState', 'R：FINISHED，block 延後釋放'); stage.label('batchText', 'kv_transfer_params 回傳前端'); }
      }
    ]
  });
}
