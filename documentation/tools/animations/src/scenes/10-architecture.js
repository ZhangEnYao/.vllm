VA.add({
  ch: 'ch-arch', id: 'arch', h: 440,
  title: '四種行程如何分工',
  lead: '以 <code>vllm serve -tp 4</code> 為例，看請求怎麼在 API server、EngineCore 與 GPU worker 之間傳遞；最後換成 <code>-tp 2 -dp 4</code>，看行程數怎麼長出來。',
  alt: 'API server、EngineCore、GPU worker 三層行程：請求經 ZMQ 往下送，EngineCore 以 shared memory 廣播給 worker，結果再往上回到 client',
  ver: [['V1 引擎成為預設', 'v0.8.0'], ['--api-server-count', 'v0.9.1'], ['MRV2 成為唯一 GPU runner', 'v0.34.0']],
  build(S) {
    S.zone('zA', 10, 10, 780, 112, 'API server 行程', 'zA');
    S.zone('zB', 10, 150, 780, 112, 'EngineCore 行程', 'zB');
    S.zone('zC', 10, 290, 780, 140, 'GPU worker 行程（每張 GPU 一個）', 'zC', { ly: 124 });
    S.text('count', 778, 28, '1 + 1 + 4 = 6 個行程', { anchor: 'end', cls: 't-k', size: 15 });
    // layout A: -tp 4
    const A = S.group('A');
    S.box('cli', 28, 46, 92, 56, 'Client', { v: 'g', parent: A });
    S.arrow('a_http', [[120, 74], [298, 74]], { label: 'HTTP', at: [209, 62], parent: A });
    S.box('api0', 300, 40, 200, 64, 'API server\nrender／detokenize', { parent: A });
    S.arrow('a_zmq', [[370, 104], [370, 178]], { label: 'ZMQ + msgpack', at: [362, 141], anchor: 'end', parent: A });
    S.arrow('a_ret', [[430, 180], [430, 106]], { label: 'EngineCoreOutputs', at: [438, 141], anchor: 'start', parent: A });
    S.box('ec0', 300, 180, 200, 64, 'EngineCore\nScheduler、KV 帳本', { parent: A });
    S.arrow('a_mqs', [[400, 244], [400, 300]], { head: false, label: 'SchedulerOutput 寫進 shm MessageQueue', at: [408, 276], anchor: 'start', parent: A });
    S.arrow('a_mqb', [[135, 300], [690, 300]], { head: false, parent: A });
    for (let i = 0; i < 4; i++) {
      const cx = 135 + i * 185;
      S.arrow('a_mq' + i, [[cx, 300], [cx, 319]], { parent: A });
      S.box('w' + i, cx - 75, 320, 150, 56, `GPU ${i}\nTP rank ${i}`, { parent: A });
    }
    S.arrow('a_out', [[96, 320], [96, 212], [298, 212]], { cls: 'dash', label: 'ModelRunnerOutput', at: [104, 268], anchor: 'start', parent: A });
    S.chip('pk', 74, 74, 'JSON', { op: 0, parent: A });
    for (let i = 0; i < 4; i++) S.chip('so' + i, 400, 272, 'SchedulerOutput', { op: 0, parent: A });
    S.chip('mo', 96, 330, 'ModelRunnerOutput', { op: 0, parent: A });
    S.chip('out', 430, 180, 'EngineCoreOutputs', { op: 0, parent: A });
    // layout B: -tp 2 -dp 4
    const B = S.group('B', 0, 0, { op: 0 });
    const cx = c => 24 + c * 164;
    for (let a = 0; a < 4; a++) for (let e = 0; e < 4; e++) S.arrow(`m${a}${e}`, [[cx(a) + 70, 96], [cx(e) + 70, 182]], { head: false, op: 0.5, parent: B });
    for (let c = 0; c < 4; c++) {
      S.box('bapi' + c, cx(c), 44, 140, 52, `API server ${c}`, { parent: B, size: 13 });
      S.box('bec' + c, cx(c), 182, 140, 52, `EngineCore ${c}\nDP rank ${c}`, { parent: B, size: 13 });
      for (let j = 0; j < 2; j++) {
        S.arrow(`bq${c}${j}`, [[cx(c) + 70, 234], [cx(c) + 32 + j * 75, 329]], { parent: B });
        S.box(`bw${c}${j}`, cx(c) + j * 75, 330, 65, 50, `GPU ${2 * c + j}`, { parent: B, size: 13 });
      }
    }
    S.box('coord', 676, 182, 104, 52, 'DP\ncoordinator', { parent: B, size: 13, v: 't', c: 'r2' });
  },
  steps: [
    { t: '一台機器、vllm serve -tp 4', d: '1 個 API server、1 個 EngineCore、每張 GPU 一個 worker，共 6 個行程。API server 管文字，EngineCore 管排程與 KV cache 帳本，worker 只做 forward。' },
    {
      t: 'HTTP 進入 API server', d: 'FastAPI 收下請求，Renderer 套 chat template、tokenize，多模態輸入也在這裡前處理。',
      do(S) { S.show('pk'); S.on('a_http'); S.hl(['api0']); S.move('pk', [[290, 74], [400, 104]], 1100); S.after(1150, () => S.label('pk', 'token ids')); }
    },
    {
      t: 'ZMQ + msgpack 送進 EngineCore', d: '包成 <code>EngineCoreRequest</code>，以 msgpack 編碼後經 ZMQ socket 送出。EngineCore 是獨立行程，排程迴圈不受 API server 的 GIL 拖累。',
      do(S) { S.on('a_http', false); S.on('a_zmq'); S.label('pk', 'EngineCoreRequest'); S.hl(['ec0']); S.move('pk', [[370, 110], [370, 172], [400, 244]], 1100); }
    },
    {
      t: '排程結果以 shared memory 廣播', d: 'Scheduler 產生 <code>SchedulerOutput</code>，MultiprocExecutor 寫進 shm <code>MessageQueue</code> 一次，4 個 worker 同時讀取，不必逐一序列化。',
      ms: 1800,
      do(S) {
        S.hide('pk'); S.on('a_zmq', false);
        S.on(['a_mqs', 'a_mqb', 'a_mq0', 'a_mq1', 'a_mq2', 'a_mq3']); S.flow(['a_mqs', 'a_mqb']);
        for (let i = 0; i < 4; i++) { S.show('so' + i); S.move('so' + i, [[400, 300], [135 + i * 185, 300], [135 + i * 185, 320]], 1300); }
      }
    },
    {
      t: '各 GPU 跑自己那份 forward', d: '4 張 GPU 依 TP 切分權重，一起完成 forward 與 sampling；只有 output rank（最後一個 PP stage 的 TP rank 0）把 <code>ModelRunnerOutput</code> 回傳。',
      ms: 1800,
      do(S) {
        S.on(['a_mqs', 'a_mqb', 'a_mq0', 'a_mq1', 'a_mq2', 'a_mq3'], false);
        S.hl(['w0', 'w1', 'w2', 'w3']); S.ping(['w0', 'w1', 'w2', 'w3']);
        S.after(700, () => { S.hide(['so0', 'so1', 'so2', 'so3']); S.show('mo'); S.on('a_out'); S.move('mo', [[96, 212], [200, 212]], 1000); });
      }
    },
    {
      t: '新 token 回到 API server 串流', d: 'EngineCore 更新請求狀態，把 <code>EngineCoreOutputs</code> 經 ZMQ 送回；API server 增量 detokenize，以 SSE 推給 client。每生成一個 token 就重複一次第 3～5 步。',
      ms: 2200,
      do(S) {
        S.hide('mo'); S.on('a_out', false); S.hl(['ec0', 'api0']);
        S.show('out'); S.on('a_ret'); S.move('out', [[430, 172], [430, 112]], 900);
        S.after(1000, () => { S.label('out', 'SSE chunk'); S.on('a_http'); S.move('out', [[300, 74], [130, 74], [74, 102]], 1000); });
      }
    },
    {
      t: '換成 -tp 2 -dp 4', d: '每個 DP rank 是獨立的 EngineCore，各帶 2 張 GPU。API server 預設也變成 4 個，與所有 engine 多對多相連；DP > 1 再加 1 個 DP coordinator 彙整負載，共 4 + 4 + 8 + 1 = 17 個行程。',
      do(S) { S.hl([]); S.hide('A'); S.show('B'); S.label('count', '4 + 4 + 8 + 1 = 17 個行程'); }
    }
  ]
});
