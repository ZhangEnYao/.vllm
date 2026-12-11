{
  // GPU allocations by tag: [id, x, width, label, colour]
  const SEGMENTS = [['Weights', 30, 250, 'weights', 'cobalt'], ['Runtime', 280, 70, 'runtime', 'series-3'], ['KeyValueCache', 350, 290, 'kv_cache', 'series-2'], ['Workspace', 640, 70, 'workspace', 'series-4']];
  const gpuSegmentId = tag => 'gpuSegment' + tag, outlineId = tag => 'outline' + tag;
  const setCommand = (stage, text) => stage.label('command', text);
  Animations.add({
    chapter: 'chapter-startup', id: 'sleep', height: 432,
    title: 'Sleep mode：不重啟就讓出 GPU 記憶體',
    lead: '開啟 <code>--enable-sleep-mode</code> 後，worker 的每筆 GPU 配置都帶著 tag。Sleep 時依 tag 決定備份到 CPU 或直接丟棄，醒來時在原本的虛擬位址重新 map，所以 tensor 指標與 CUDA graph 都不必重建。',
    alternativeText: 'GPU 記憶體依 weights、runtime、kv_cache、workspace 分段；sleep 時前兩者拷到 pinned CPU、後兩者丟棄，wake_up 時在原位址重新 map；level 2 只丟參數，醒來後由 trainer 寫入新權重',
    versions: [['--enable-sleep-mode', 'v0.7.0', '，HTTP 與 V1 v0.7.3'], ['依 tag 分段喚醒', 'v0.8.3'], ['Level 0', 'v0.17.0'], ['--enable-nccl-comm-suspend', 'v0.30.0'], ['--sleep-mode-offload-cudagraph', 'v0.32.0'], ['Level 2 其餘狀態照常備份', 'v0.34.0']],
    build(stage) {
      stage.zone('zoneGpu', 10, 10, 780, 180, 'GPU 記憶體（CuMemAllocator 依 tag 管理）', 'zone-green');
      stage.text('command', 778, 26, '', { anchor: 'end', size: 12.5, className: 'text-figure', color: 'cobalt' });
      SEGMENTS.forEach(([tag, x, width]) => stage.box(outlineId(tag), x, 60, width, 64, '', { variant: 'ghost' }));
      SEGMENTS.forEach(([tag, x, width, label, color]) => stage.box(gpuSegmentId(tag), x, 60, width, 64, label, { variant: 'solid', color, size: 12.5 }));
      stage.box('gpuFree', 710, 60, 60, 64, '空閒', { variant: 'ghost', size: 12 });
      stage.box('other', 30, 60, 740, 64, '訓練或另一個模型正在用這段 GPU 記憶體', { variant: 'tint', color: 'grey', opacity: 0, size: 13 });
      stage.text('freeText', 400, 150, '實體記憶體交還 driver（文件：可釋放九成以上），虛線是仍保留的虛擬位址', { size: 12.5, anchor: 'middle', opacity: 0 });
      stage.zone('zoneCpu', 10, 206, 780, 110, 'pinned CPU 記憶體', 'zone-orange');
      stage.box('cpuMemory', 30, 238, 740, 56, '', { variant: 'ghost' });
      stage.box('cpuWeights', 30, 238, 250, 56, 'weights 備份', { variant: 'solid', color: 'cobalt', opacity: 0, size: 12.5 });
      stage.box('cpuRuntime', 280, 238, 70, 56, 'runtime', { variant: 'solid', color: 'series-3', opacity: 0, size: 12 });
      stage.zone('zoneControlPlane', 10, 332, 780, 92, '控制面', 'zone-blue');
      stage.box('api', 24, 356, 210, 52, 'POST /sleep、/wake_up\n需 VLLM_SERVER_DEV_MODE=1', { size: 12 });
      stage.arrow('arrowApi', [[234, 382], [248, 382]]);
      stage.box('engineCore', 250, 356, 170, 52, 'EngineCore\n排程中', { size: 12 });
      stage.box('trainer', 560, 356, 210, 52, 'Trainer／checkpoint\nreload_weights', { size: 12, opacity: 0.35 });
      stage.chip('movingWeights', 155, 92, 'weights', { opacity: 0 });
      stage.chip('movingRuntime', 315, 92, 'runtime', { opacity: 0, color: 'series-3' });
      stage.chip('newWeights', 665, 356, '新權重', { opacity: 0 });
    },
    steps: [
      { title: '醒著：每筆配置都有 tag', description: 'Worker 以 <code>CuMemAllocator</code>（CUDA VMM 實作的 PyTorch pluggable allocator）配置記憶體，每筆標上 weights、kv_cache、runtime、workspace 等 tag。' },
      {
        title: 'Sleep level 1：先暫停，再備份', description: '<code>POST /sleep</code> 經 <code>EngineCore.sleep</code> 先暫停排程（mode 可選 abort、wait、keep），再把 weights 與 runtime 狀態拷到 pinned CPU，所以 CPU RAM 要夠大。',
        do(stage) {
          setCommand(stage, 'sleep(level=1)'); stage.label('engineCore', 'EngineCore\n暫停排程'); stage.highlight(['api', 'engineCore']);
          stage.show(['movingWeights', 'movingRuntime']); stage.move('movingWeights', [[155, 266]], 1000); stage.move('movingRuntime', [[315, 266]], 1000, 150);
          stage.after(1200, () => { stage.hide(['movingWeights', 'movingRuntime']); stage.show(['cpuWeights', 'cpuRuntime']); });
        }
      },
      {
        title: 'KV cache 與 workspace 直接丟棄', description: 'KV cache 與 workspace 不備份。所有實體記憶體交還 driver，但虛擬位址保留著，這是醒來後指標不變的關鍵。',
        do(stage) { stage.highlight([]); stage.paint([gpuSegmentId('KeyValueCache'), gpuSegmentId('Workspace')], 'solid', 'hot'); stage.after(700, () => { stage.hide([gpuSegmentId('Weights'), gpuSegmentId('Runtime'), gpuSegmentId('KeyValueCache'), gpuSegmentId('Workspace')]); stage.show('freeText'); }); }
      },
      {
        title: 'GPU 讓給其他工作', description: '例如 RLHF 的訓練步驟，或輪替上線的另一個模型；vLLM server 不必停掉。',
        do(stage) { stage.show('other'); }
      },
      {
        title: 'wake_up：在原位址重新 map', description: '<code>wake_up</code> 在保留的虛擬位址重新配置實體記憶體、拷回備份，tensor 指標與 CUDA graph 都不必重建；KV cache 醒來時是空的，排程恢復。',
        milliseconds: 1800,
        do(stage) {
          setCommand(stage, 'wake_up()'); stage.hide(['other', 'freeText']);
          stage.show(['movingWeights', 'movingRuntime']); stage.hide(['cpuWeights', 'cpuRuntime']); stage.move('movingWeights', [[155, 92]], 1000); stage.move('movingRuntime', [[315, 92]], 1000, 150);
          stage.after(1150, () => {
            stage.hide(['movingWeights', 'movingRuntime']); stage.show([gpuSegmentId('Weights'), gpuSegmentId('Runtime'), gpuSegmentId('KeyValueCache'), gpuSegmentId('Workspace')]);
            stage.paint(gpuSegmentId('KeyValueCache'), 'tint', 'series-2'); stage.paint(gpuSegmentId('Workspace'), 'tint', 'series-4'); stage.label('engineCore', 'EngineCore\n排程中');
          });
        }
      },
      {
        title: 'Sleep level 2：只丟要被覆寫的參數', description: 'Level 2 不備份接下來會被重寫的參數，省下 CPU RAM，適合緊接著更新權重的 RL 流程；v0.34.0 起其餘狀態照常備份。',
        milliseconds: 1800,
        do(stage) {
          setCommand(stage, 'sleep(level=2)'); stage.label('engineCore', 'EngineCore\n暫停排程'); stage.show('trainer');
          stage.show('movingRuntime'); stage.move('movingRuntime', [[315, 266]], 1000);
          stage.paint([gpuSegmentId('Weights'), gpuSegmentId('KeyValueCache'), gpuSegmentId('Workspace')], 'solid', 'hot');
          stage.after(1150, () => { stage.hide(['movingRuntime', gpuSegmentId('Weights'), gpuSegmentId('Runtime'), gpuSegmentId('KeyValueCache'), gpuSegmentId('Workspace')]); stage.show(['cpuRuntime', 'freeText']); });
        }
      },
      {
        title: '先喚醒 weights，寫入新權重', description: '<code>wake_up(tags=["weights"])</code> 只 map 權重與其他非延後的 tag（runtime 從 CPU 拷回），KV cache 先不配置；再用 <code>collective_rpc("reload_weights")</code> 或 weight transfer 寫入新權重，峰值記憶體較低。',
        milliseconds: 2200,
        do(stage) {
          setCommand(stage, 'wake_up(tags=["weights"])'); stage.hide('freeText');
          stage.paint(gpuSegmentId('Weights'), 'tint', 'cobalt'); stage.paint(gpuSegmentId('Workspace'), 'tint', 'series-4'); stage.show([gpuSegmentId('Weights'), gpuSegmentId('Workspace')]);
          stage.show('movingRuntime'); stage.hide('cpuRuntime'); stage.move('movingRuntime', [[315, 92]], 900); stage.after(950, () => { stage.hide('movingRuntime'); stage.show(gpuSegmentId('Runtime')); });
          stage.show('newWeights'); stage.move('newWeights', [[665, 330], [155, 150], [155, 92]], 1300, 600);
          stage.after(2000, () => { stage.hide('newWeights'); stage.paint(gpuSegmentId('Weights'), 'solid', 'cobalt'); stage.ping(gpuSegmentId('Weights')); });
        }
      },
      {
        title: '再喚醒 kv_cache，恢復服務', description: '<code>wake_up(tags=["kv_cache"])</code> 配回 KV cache（內容是空的），排程恢復。若有設定 KV connector，它也必須支援 sleep。',
        do(stage) { setCommand(stage, 'wake_up(tags=["kv_cache"])'); stage.paint(gpuSegmentId('KeyValueCache'), 'tint', 'series-2'); stage.show(gpuSegmentId('KeyValueCache')); stage.ping(gpuSegmentId('KeyValueCache')); stage.label('engineCore', 'EngineCore\n排程中'); stage.show('trainer', 0.35); }
      }
    ]
  });
}
