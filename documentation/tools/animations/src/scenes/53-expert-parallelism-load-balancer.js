{
  const GPU_X = gpu => 16 + gpu * 196, SLOT_X = (gpu, slot) => GPU_X(gpu) + 8 + slot * 56;
  const gpus = [0, 1, 2, 3];
  const LOAD = [80, 80, 80, 360, 80, 80, 160, 80];            // tokens per logical expert (示意)
  const INITIAL_LOAD = [160, 440, 160, 240], MAXIMUM_LOAD = 500;
  // redundant slot of each GPU after rebalancing: [logical expert, tokens per copy]
  const COPY = [[3, 90], [6, 80], [3, 90], [3, 90]];
  const SOURCE_POSITION = expert => [SLOT_X(Math.floor(expert / 2), expert % 2) + 25, 66];
  Animations.add({
    chapter: 'chapter-parallelism', id: 'expert-parallelism-load-balancer', height: 304,
    title: 'EPLB：把熱門 expert 複製到別張卡',
    lead: 'MoE 的 router 常常偏好少數 expert，讓某張卡變成整步的瓶頸。EPLB 依實測負載把熱門 expert 複製到 redundant slot，再重排映射（數字為示意）。',
    alternativeText: '4 張 GPU 各有 2 個 expert 與 1 個 redundant slot；E3 太熱讓 GPU 1 超載，EPLB 把 E3 複製到其他 3 張卡、E6 複製到 GPU 1 後，4 張卡負載持平',
    versions: [['EPLB', 'v0.9.2'], ['async EPLB', 'v0.12.0', '，v0.23.0 起預設'], ['MRV2 支援', 'v0.19.0'], ['migration batching', 'v0.32.0']],
    build(stage) {
      for (const gpu of gpus) {
        stage.zone('gpuZone' + gpu, GPU_X(gpu), 12, 176, 184, `GPU ${gpu}`, 'zone-green', { size: 12 });
        for (const slot of [0, 1]) stage.box('expert' + (2 * gpu + slot), SLOT_X(gpu, slot), 40, 50, 52, `E${2 * gpu + slot}`, { size: 13, textClass: 'text-figure' });
        stage.box('redundantSlot' + gpu, SLOT_X(gpu, 2), 40, 50, 52, '', { variant: 'ghost', size: 12 });
        stage.bar('loadBar' + gpu, GPU_X(gpu) + 8, 124, 160, 16, { color: 'cobalt', fraction: 0 });
        stage.text('loadText' + gpu, GPU_X(gpu) + 8, 160, '負載 —', { size: 12, className: 'text-figure' });
      }
      stage.text('redundantSlotText', GPU_X(0) + 8, 108, '虛線格：redundant slot', { size: 12, className: 'text-muted' });
      stage.box('loadBalancerState', 16, 214, 360, 52, 'EplbState\n累計最近 window_size = 1000 步的負載', { size: 13 });
      stage.arrow('arrowStateToPlan', [[376, 240], [422, 240]]);
      stage.box('rebalancePlan', 424, 214, 356, 52, '每 step_interval = 3000 步\n重算映射、搬移權重', { size: 13 });
      stage.text('maximumLoadText', 400, 288, '', { anchor: 'middle', size: 14, className: 'text-figure', opacity: 0 });
      gpus.forEach(gpu => stage.chip('copyChip' + gpu, ...SOURCE_POSITION(COPY[gpu][0]), `E${COPY[gpu][0]}`, { color: 'cobalt', opacity: 0 }));
    },
    steps: [
      { title: '8 個 expert、4 張 GPU', description: '以 EP=4、8 個 logical expert、每張卡 1 個 redundant slot 為例（示意）。開 EP 後每張卡放固定幾個 expert；redundant slot 預留給熱門 expert 的副本。' },
      {
        title: 'token 分布不均', description: 'router 偏好 E3，GPU 1 一步要處理 440 個 token；其他卡算完只能等它，整個 all2all 被最慢的卡拖住。',
        do(stage) {
          LOAD.forEach((load, expert) => stage.label('expert' + expert, `E${expert}\n${load}`));
          stage.paint('expert3', 'tint', 'hot');
          for (const gpu of gpus) { stage.fill('loadBar' + gpu, INITIAL_LOAD[gpu] / MAXIMUM_LOAD); stage.label('loadText' + gpu, `負載 ${INITIAL_LOAD[gpu]}`); }
          stage.barColor('loadBar1', 'hot');
          stage.label('maximumLoadText', '最慢的卡：GPU 1，440 個 token'); stage.show('maximumLoadText');
        }
      },
      {
        title: 'EplbState 持續記錄', description: '<code>EplbState</code> 每步累計各 physical expert 處理的 token 數，取最近 <code>window_size</code>（預設 1000）步的紀錄做決策。',
        do(stage) { stage.highlight(['loadBalancerState']); stage.ping('loadBalancerState'); }
      },
      {
        title: '每 3000 步重算映射', description: '每 <code>step_interval</code>（預設 3000）步，依改編自 DeepSeek EPLB 的 policy 重算 physical → logical 映射：E3 分成 4 份、E6 分成 2 份。async 模式（v0.23.0 起預設）在背景計算，v0.35.0 起放在常駐的 CPU subprocess。',
        do(stage) { stage.highlight(['rebalancePlan']); stage.on('arrowStateToPlan'); stage.ping('rebalancePlan'); stage.paint(gpus.map(gpu => 'redundantSlot' + gpu), 'tint', 'warning'); }
      },
      {
        title: '搬移權重到 redundant slot', description: '把 E3 的權重複製到 GPU 0、2、3 的 redundant slot，E6 複製到 GPU 1；之後選到這兩個 expert 的 token 會分散到各副本。',
        milliseconds: 2000,
        do(stage) {
          stage.highlight([]); stage.on('arrowStateToPlan', false);
          for (const gpu of gpus) { stage.show('copyChip' + gpu); stage.move('copyChip' + gpu, [[SLOT_X(gpu, 2) + 25, 66]], 1200); }
          stage.after(1250, () => {
            for (const gpu of gpus) { stage.hide('copyChip' + gpu); stage.label('redundantSlot' + gpu, `E${COPY[gpu][0]} 副本`); stage.paint('redundantSlot' + gpu, 'tint', 'cobalt'); }
          });
        }
      },
      {
        title: '負載拉平', description: '最慢的卡從 440 降到 250 個 token（示意）。代價是記憶體：DeepSeek-V3 每個 rank 每多一個 redundant expert 約 2.4 GB；文件建議大規模部署用 32 個 redundant expert。',
        do(stage) {
          stage.label('expert3', 'E3\n90'); stage.label('expert6', 'E6\n80'); stage.variant('expert3', 'neutral');
          for (const gpu of gpus) {
            stage.label('redundantSlot' + gpu, `E${COPY[gpu][0]} 副本\n${COPY[gpu][1]}`);
            stage.fill('loadBar' + gpu, 250 / MAXIMUM_LOAD); stage.barColor('loadBar' + gpu, 'success'); stage.label('loadText' + gpu, '負載 250');
          }
          stage.label('maximumLoadText', '最慢的卡：250 個 token，4 張持平');
        }
      }
    ]
  });
}
