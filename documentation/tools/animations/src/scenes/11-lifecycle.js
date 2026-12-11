{
  // [column, band, name, chip label after arriving]
  const STATIONS = [
    [0, 'apiServer', 'HTTP 進入', 'JSON'], [1, 'apiServer', 'Render', 'token ids'], [2, 'apiServer', '組參數', '+ SamplingParams'], [3, 'apiServer', '送進引擎', 'EngineCoreRequest'],
    [3, 'engineCore', '收件', 'Request'], [4, 'engineCore', '排程', 'SchedulerOutput'], [5, 'engineCore', '派工', 'SchedulerOutput'],
    [5, 'worker', '更新批次', 'input_ids'], [6, 'worker', 'Forward', 'hidden states'], [7, 'worker', 'Sampling', 'token'],
    [7, 'engineCore', '更新狀態', 'EngineCoreOutputs'], [7, 'apiServer', 'Detokenize', 'SSE chunk'], [8, 'apiServer', '結束', 'finished=True']
  ];
  const BAND_Y = { apiServer: 40, engineCore: 180, worker: 320 }, COLUMN_X = column => 12 + column * 87, COLUMN_CENTER_X = column => COLUMN_X(column) + 40;
  const park = stationIndex => [COLUMN_CENTER_X(STATIONS[stationIndex][0]), BAND_Y[STATIONS[stationIndex][1]] + 60];
  const go = stationIndex => stage => {
    if (stationIndex > 0) { stage.paint('station' + (stationIndex - 1), 'tint', 'cobalt'); stage.on('arrow' + stationIndex); }
    stage.paint('station' + stationIndex, 'solid', 'cobalt');
    stage.move('packet', [park(stationIndex)], 1000);
    stage.after(1050, () => stage.label('packet', STATIONS[stationIndex][3]));
    if (stationIndex === 10) stage.show('loop');
  };
  const STEP_TEXTS = [
    ['HTTP 進入', '<code>vllm serve</code> 的 FastAPI app 把 <code>POST /v1/chat/completions</code> 交給 <code>OpenAIServingChat.create_chat_completion</code>。'],
    ['Render', '<code>OnlineRenderer.render_chat</code> 套 chat template、tokenize、處理多模態（含 processor cache），並依 <code>--tool-call-parser</code>、<code>--reasoning-parser</code> 建立 parser。'],
    ['組參數', '<code>to_sampling_params()</code> 算出 <code>max_tokens</code> 等；請求可帶 <code>priority</code>、LoRA，router 也能用 header 指定 <code>data_parallel_rank</code>。'],
    ['送進引擎', '<code>AsyncLLM.add_request</code>：<code>InputProcessor</code> 包成 <code>EngineCoreRequest</code>，<code>OutputProcessor</code> 建 detokenizer 與輸出 queue，msgpack 編碼後經 ZMQ 送出；DP > 1 時先挑負載最低的 engine。'],
    ['收件', 'EngineCore 的 input socket 執行緒解碼後放進 <code>input_queue</code>；busy loop 轉成 <code>Request</code>、算 prefix cache 的 block hash，交給 <code>Scheduler.add_request</code> 排進 waiting。'],
    ['排程', '<code>Scheduler.schedule()</code> 先排 running 再排 waiting：查 prefix cache、問 KV connector 有無外部命中、<code>allocate_slots</code> 配 block，不夠就 preempt，產出 <code>SchedulerOutput</code>。'],
    ['派工', '<code>execute_model(non_block=True)</code> 經 shm <code>MessageQueue</code> 廣播給所有 worker；scheduler 同時算 structured output 的 grammar bitmask，再呼叫 <code>sample_tokens</code>。'],
    ['更新批次', '<code>GPUModelRunner.execute_model</code> 增刪請求，<code>StagedWriteTensor</code> 只寫 block table 的差異，Triton kernel 在 GPU 上組 <code>input_ids</code>、<code>positions</code>、<code>slot_mapping</code>。'],
    ['Forward', '決定 CUDA graph 模式、呼叫 KV connector 的 <code>pre_forward</code>，再跑 full graph、piecewise graph 或 eager；attention 把新 KV 寫進 paged KV cache。'],
    ['Sampling', '套 grammar bitmask 後由 Triton <code>Sampler</code> 取樣（有 draft 時走 <code>RejectionSampler</code>）；speculator 提出下一步的 draft，結果以 <code>AsyncOutput</code> 非同步拷回 CPU。'],
    ['更新狀態', '<code>update_from_output</code> 附加新 token、推進 grammar、檢查 stop token 與 <code>max_tokens</code>、釋放完成請求的 block，再經 ZMQ 送回 API server。之後每個新 token 都重複第 6～11 站。'],
    ['Detokenize 與串流', '<code>OutputProcessor.process_outputs</code> 增量 detokenize、比對 stop string（命中就回頭 abort 引擎端）、算 logprobs；<code>chat_completion_stream_generator</code> 經 reasoning／tool parser 轉成 SSE chunk。'],
    ['結束', '最後一個輸出帶 <code>finished=True</code>。client 中途斷線時，<code>generate()</code> 被 cancel，觸發 abort 回收引擎端資源。']
  ];
  Animations.add({
    chapter: 'chapter-architecture', id: 'lifecycle', height: 412,
    title: '一個 chat completion 請求走過的 13 站',
    lead: '以串流的 <code>POST /v1/chat/completions</code> 為例。圖中的小標籤是資料在每一站的樣子；每一站都對應一個可以照順序讀的函式。',
    alternativeText: '請求依序經過 API server 的 4 站、EngineCore 的 3 站、GPU worker 的 3 站，再經 EngineCore 與 API server 回到 client',
    versions: [['Async scheduling', 'v0.10.0', '，v0.14.0 起預設'], ['Renderer 層', 'v0.15.0'], ['統一 Parser', 'v0.16.0']],
    build(stage) {
      stage.zone('zoneApiServer', 6, 10, 788, 112, 'API server', 'zone-blue');
      stage.zone('zoneEngineCore', 6, 150, 788, 112, 'EngineCore', 'zone-orange');
      stage.zone('zoneWorker', 6, 290, 788, 112, 'GPU worker', 'zone-green');
      for (let stationIndex = 1; stationIndex < STATIONS.length; stationIndex++) {
        const [column0, band0] = STATIONS[stationIndex - 1], [column1, band1] = STATIONS[stationIndex];
        let points;
        if (band0 === band1) points = [[COLUMN_X(column0) + 80, BAND_Y[band0] + 30], [COLUMN_X(column1) - 2, BAND_Y[band1] + 30]];
        else if (BAND_Y[band1] > BAND_Y[band0]) points = [[COLUMN_CENTER_X(column0), BAND_Y[band0] + 60], [COLUMN_CENTER_X(column1), BAND_Y[band1] - 2]];
        else points = [[COLUMN_CENTER_X(column0), BAND_Y[band0]], [COLUMN_CENTER_X(column1), BAND_Y[band1] + 62]];
        const arrowLabel = { 4: ['ZMQ + msgpack', 140], 7: ['shm MessageQueue', 280], 10: ['ModelRunnerOutput', 280], 11: ['ZMQ', 140] }[stationIndex];
        stage.arrow('arrow' + stationIndex, points, arrowLabel ? { label: arrowLabel[0], at: [COLUMN_CENTER_X(column1) + 8, arrowLabel[1]], anchor: 'start' } : {});
      }
      stage.arrow('loop', [[640, 180], [640, 166], [400, 166], [400, 178]], { className: 'dashed', label: '每個新 token 重複 6～11', at: [520, 166], opacity: 0 });
      STATIONS.forEach(([column, band, name], stationIndex) => stage.box('station' + stationIndex, COLUMN_X(column), BAND_Y[band], 80, 60, `${stationIndex + 1}\n${name}`, { size: 12.5 }));
      stage.chip('packet', ...park(0), STATIONS[0][3]);
    },
    steps: STEP_TEXTS.map(([title, description], stationIndex) => ({ title, description, milliseconds: 1300, do: go(stationIndex) }))
  });
}
