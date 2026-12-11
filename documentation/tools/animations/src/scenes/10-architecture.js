Animations.add({
  chapter: 'chapter-architecture', id: 'architecture', height: 440,
  title: '四種行程如何分工',
  lead: '以 <code>vllm serve -tp 4</code> 為例，看請求怎麼在 API server、EngineCore 與 GPU worker 之間傳遞；最後換成 <code>-tp 2 -dp 4</code>，看行程數怎麼長出來。',
  alternativeText: 'API server、EngineCore、GPU worker 三層行程：請求經 ZMQ 往下送，EngineCore 以 shared memory 廣播給 worker，結果再往上回到 client',
  versions: [['V1 引擎成為預設', 'v0.8.0'], ['--api-server-count', 'v0.9.1'], ['MRV2 成為唯一 GPU runner', 'v0.34.0']],
  build(stage) {
    stage.zone('zoneApiServer', 10, 10, 780, 112, 'API server 行程', 'zone-blue');
    stage.zone('zoneEngineCore', 10, 150, 780, 112, 'EngineCore 行程', 'zone-orange');
    stage.zone('zoneWorker', 10, 290, 780, 140, 'GPU worker 行程（每張 GPU 一個）', 'zone-green', { labelY: 124 });
    stage.text('count', 778, 28, '1 + 1 + 4 = 6 個行程', { anchor: 'end', className: 'text-figure', size: 15 });
    // layout A: -tp 4
    const layoutSingleEngine = stage.group('layoutSingleEngine');
    stage.box('client', 28, 46, 92, 56, 'Client', { variant: 'ghost', parent: layoutSingleEngine });
    stage.arrow('arrowHttp', [[120, 74], [298, 74]], { label: 'HTTP', at: [209, 62], parent: layoutSingleEngine });
    stage.box('apiServer0', 300, 40, 200, 64, 'API server\nrender／detokenize', { parent: layoutSingleEngine });
    stage.arrow('arrowZmq', [[370, 104], [370, 178]], { label: 'ZMQ + msgpack', at: [362, 141], anchor: 'end', parent: layoutSingleEngine });
    stage.arrow('arrowReturn', [[430, 180], [430, 106]], { label: 'EngineCoreOutputs', at: [438, 141], anchor: 'start', parent: layoutSingleEngine });
    stage.box('engineCore0', 300, 180, 200, 64, 'EngineCore\nScheduler、KV 帳本', { parent: layoutSingleEngine });
    stage.arrow('arrowMessageQueueWrite', [[400, 244], [400, 300]], { head: false, label: 'SchedulerOutput 寫進 shm MessageQueue', at: [408, 276], anchor: 'start', parent: layoutSingleEngine });
    stage.arrow('arrowMessageQueueBus', [[135, 300], [690, 300]], { head: false, parent: layoutSingleEngine });
    for (let rank = 0; rank < 4; rank++) {
      const centerX = 135 + rank * 185;
      stage.arrow('arrowMessageQueue' + rank, [[centerX, 300], [centerX, 319]], { parent: layoutSingleEngine });
      stage.box('worker' + rank, centerX - 75, 320, 150, 56, `GPU ${rank}\nTP rank ${rank}`, { parent: layoutSingleEngine });
    }
    stage.arrow('arrowModelRunnerOutput', [[96, 320], [96, 212], [298, 212]], { className: 'dashed', label: 'ModelRunnerOutput', at: [104, 268], anchor: 'start', parent: layoutSingleEngine });
    stage.chip('packet', 74, 74, 'JSON', { opacity: 0, parent: layoutSingleEngine });
    for (let rank = 0; rank < 4; rank++) stage.chip('schedulerOutput' + rank, 400, 272, 'SchedulerOutput', { opacity: 0, parent: layoutSingleEngine });
    stage.chip('modelRunnerOutput', 96, 330, 'ModelRunnerOutput', { opacity: 0, parent: layoutSingleEngine });
    stage.chip('engineCoreOutputs', 430, 180, 'EngineCoreOutputs', { opacity: 0, parent: layoutSingleEngine });
    // layout B: -tp 2 -dp 4
    const layoutDataParallel = stage.group('layoutDataParallel', 0, 0, { opacity: 0 });
    const columnX = column => 24 + column * 164;
    for (let apiServerIndex = 0; apiServerIndex < 4; apiServerIndex++) for (let engineIndex = 0; engineIndex < 4; engineIndex++) stage.arrow(`arrowMesh${apiServerIndex}${engineIndex}`, [[columnX(apiServerIndex) + 70, 96], [columnX(engineIndex) + 70, 182]], { head: false, opacity: 0.5, parent: layoutDataParallel });
    for (let dataParallelRank = 0; dataParallelRank < 4; dataParallelRank++) {
      stage.box('dataParallelApiServer' + dataParallelRank, columnX(dataParallelRank), 44, 140, 52, `API server ${dataParallelRank}`, { parent: layoutDataParallel, size: 13 });
      stage.box('dataParallelEngineCore' + dataParallelRank, columnX(dataParallelRank), 182, 140, 52, `EngineCore ${dataParallelRank}\nDP rank ${dataParallelRank}`, { parent: layoutDataParallel, size: 13 });
      for (let tensorParallelRank = 0; tensorParallelRank < 2; tensorParallelRank++) {
        stage.arrow(`arrowDataParallelWorker${dataParallelRank}${tensorParallelRank}`, [[columnX(dataParallelRank) + 70, 234], [columnX(dataParallelRank) + 32 + tensorParallelRank * 75, 329]], { parent: layoutDataParallel });
        stage.box(`dataParallelWorker${dataParallelRank}${tensorParallelRank}`, columnX(dataParallelRank) + tensorParallelRank * 75, 330, 65, 50, `GPU ${2 * dataParallelRank + tensorParallelRank}`, { parent: layoutDataParallel, size: 13 });
      }
    }
    stage.box('dataParallelCoordinator', 676, 182, 104, 52, 'DP\ncoordinator', { parent: layoutDataParallel, size: 13, variant: 'tint', color: 'series-2' });
  },
  steps: [
    { title: '一台機器、vllm serve -tp 4', description: '1 個 API server、1 個 EngineCore、每張 GPU 一個 worker，共 6 個行程。API server 管文字，EngineCore 管排程與 KV cache 帳本，worker 只做 forward。' },
    {
      title: 'HTTP 進入 API server', description: 'FastAPI 收下請求，Renderer 套 chat template、tokenize，多模態輸入也在這裡前處理。',
      do(stage) { stage.show('packet'); stage.on('arrowHttp'); stage.highlight(['apiServer0']); stage.move('packet', [[290, 74], [400, 104]], 1100); stage.after(1150, () => stage.label('packet', 'token ids')); }
    },
    {
      title: 'ZMQ + msgpack 送進 EngineCore', description: '包成 <code>EngineCoreRequest</code>，以 msgpack 編碼後經 ZMQ socket 送出。EngineCore 是獨立行程，排程迴圈不受 API server 的 GIL 拖累。',
      do(stage) { stage.on('arrowHttp', false); stage.on('arrowZmq'); stage.label('packet', 'EngineCoreRequest'); stage.highlight(['engineCore0']); stage.move('packet', [[370, 110], [370, 172], [400, 244]], 1100); }
    },
    {
      title: '排程結果以 shared memory 廣播', description: 'Scheduler 產生 <code>SchedulerOutput</code>，MultiprocExecutor 寫進 shm <code>MessageQueue</code> 一次，4 個 worker 同時讀取，不必逐一序列化。',
      milliseconds: 1800,
      do(stage) {
        stage.hide('packet'); stage.on('arrowZmq', false);
        stage.on(['arrowMessageQueueWrite', 'arrowMessageQueueBus', 'arrowMessageQueue0', 'arrowMessageQueue1', 'arrowMessageQueue2', 'arrowMessageQueue3']); stage.flow(['arrowMessageQueueWrite', 'arrowMessageQueueBus']);
        for (let rank = 0; rank < 4; rank++) { stage.show('schedulerOutput' + rank); stage.move('schedulerOutput' + rank, [[400, 300], [135 + rank * 185, 300], [135 + rank * 185, 320]], 1300); }
      }
    },
    {
      title: '各 GPU 跑自己那份 forward', description: '4 張 GPU 依 TP 切分權重，一起完成 forward 與 sampling；只有 output rank（最後一個 PP stage 的 TP rank 0）把 <code>ModelRunnerOutput</code> 回傳。',
      milliseconds: 1800,
      do(stage) {
        stage.on(['arrowMessageQueueWrite', 'arrowMessageQueueBus', 'arrowMessageQueue0', 'arrowMessageQueue1', 'arrowMessageQueue2', 'arrowMessageQueue3'], false);
        stage.highlight(['worker0', 'worker1', 'worker2', 'worker3']); stage.ping(['worker0', 'worker1', 'worker2', 'worker3']);
        stage.after(700, () => { stage.hide(['schedulerOutput0', 'schedulerOutput1', 'schedulerOutput2', 'schedulerOutput3']); stage.show('modelRunnerOutput'); stage.on('arrowModelRunnerOutput'); stage.move('modelRunnerOutput', [[96, 212], [200, 212]], 1000); });
      }
    },
    {
      title: '新 token 回到 API server 串流', description: 'EngineCore 更新請求狀態，把 <code>EngineCoreOutputs</code> 經 ZMQ 送回；API server 增量 detokenize，以 SSE 推給 client。每生成一個 token 就重複一次第 3～5 步。',
      milliseconds: 2200,
      do(stage) {
        stage.hide('modelRunnerOutput'); stage.on('arrowModelRunnerOutput', false); stage.highlight(['engineCore0', 'apiServer0']);
        stage.show('engineCoreOutputs'); stage.on('arrowReturn'); stage.move('engineCoreOutputs', [[430, 172], [430, 112]], 900);
        stage.after(1000, () => { stage.label('engineCoreOutputs', 'SSE chunk'); stage.on('arrowHttp'); stage.move('engineCoreOutputs', [[300, 74], [130, 74], [74, 102]], 1000); });
      }
    },
    {
      title: '換成 -tp 2 -dp 4', description: '每個 DP rank 是獨立的 EngineCore，各帶 2 張 GPU。API server 預設也變成 4 個，與所有 engine 多對多相連；DP > 1 再加 1 個 DP coordinator 彙整負載，共 4 + 4 + 8 + 1 = 17 個行程。',
      do(stage) { stage.highlight([]); stage.hide('layoutSingleEngine'); stage.show('layoutDataParallel'); stage.label('count', '4 + 4 + 8 + 1 = 17 個行程'); }
    }
  ]
});
