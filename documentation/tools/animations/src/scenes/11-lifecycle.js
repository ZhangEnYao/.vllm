{
  // [column, band, name, chip label after arriving]
  const ST = [
    [0, 'A', 'HTTP 進入', 'JSON'], [1, 'A', 'Render', 'token ids'], [2, 'A', '組參數', '+ SamplingParams'], [3, 'A', '送進引擎', 'EngineCoreRequest'],
    [3, 'B', '收件', 'Request'], [4, 'B', '排程', 'SchedulerOutput'], [5, 'B', '派工', 'SchedulerOutput'],
    [5, 'C', '更新批次', 'input_ids'], [6, 'C', 'Forward', 'hidden states'], [7, 'C', 'Sampling', 'token'],
    [7, 'B', '更新狀態', 'EngineCoreOutputs'], [7, 'A', 'Detokenize', 'SSE chunk'], [8, 'A', '結束', 'finished=True']
  ];
  const BY = { A: 40, B: 180, C: 320 }, X = c => 12 + c * 87, CX = c => X(c) + 40;
  const park = i => [CX(ST[i][0]), BY[ST[i][1]] + 60];
  const go = i => S => {
    if (i > 0) { S.paint('st' + (i - 1), 't', 'cob'); S.on('e' + i); }
    S.paint('st' + i, 's', 'cob');
    S.move('pk', [park(i)], 1000);
    S.after(1050, () => S.label('pk', ST[i][3]));
    if (i === 10) S.show('loop');
  };
  const T = [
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
  VA.add({
    ch: 'ch-arch', id: 'lifecycle', h: 412,
    title: '一個 chat completion 請求走過的 13 站',
    lead: '以串流的 <code>POST /v1/chat/completions</code> 為例。圖中的小標籤是資料在每一站的樣子；每一站都對應一個可以照順序讀的函式。',
    alt: '請求依序經過 API server 的 4 站、EngineCore 的 3 站、GPU worker 的 3 站，再經 EngineCore 與 API server 回到 client',
    ver: [['Async scheduling', 'v0.10.0', '，v0.14.0 起預設'], ['Renderer 層', 'v0.15.0'], ['統一 Parser', 'v0.16.0']],
    build(S) {
      S.zone('zA', 6, 10, 788, 112, 'API server', 'zA');
      S.zone('zB', 6, 150, 788, 112, 'EngineCore', 'zB');
      S.zone('zC', 6, 290, 788, 112, 'GPU worker', 'zC');
      for (let i = 1; i < ST.length; i++) {
        const [c0, b0] = ST[i - 1], [c1, b1] = ST[i];
        let pts;
        if (b0 === b1) pts = [[X(c0) + 80, BY[b0] + 30], [X(c1) - 2, BY[b1] + 30]];
        else if (BY[b1] > BY[b0]) pts = [[CX(c0), BY[b0] + 60], [CX(c1), BY[b1] - 2]];
        else pts = [[CX(c0), BY[b0]], [CX(c1), BY[b1] + 62]];
        const lab = { 4: ['ZMQ + msgpack', 140], 7: ['shm MessageQueue', 280], 10: ['ModelRunnerOutput', 280], 11: ['ZMQ', 140] }[i];
        S.arrow('e' + i, pts, lab ? { label: lab[0], at: [CX(c1) + 8, lab[1]], anchor: 'start' } : {});
      }
      S.arrow('loop', [[640, 180], [640, 166], [400, 166], [400, 178]], { cls: 'dash', label: '每個新 token 重複 6～11', at: [520, 166], op: 0 });
      ST.forEach(([c, b, name], i) => S.box('st' + i, X(c), BY[b], 80, 60, `${i + 1}\n${name}`, { size: 12.5 }));
      S.chip('pk', ...park(0), ST[0][3]);
    },
    steps: T.map(([t, d], i) => ({ t, d, ms: 1300, do: go(i) }))
  });
}
