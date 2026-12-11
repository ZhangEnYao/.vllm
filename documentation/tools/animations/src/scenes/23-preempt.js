{
  const poolBlockXY = blockNumber => [340 + (blockNumber % 6) * 72, 38 + Math.floor(blockNumber / 6) * 56];
  const OWNED_BLOCKS = { A: [0, 3, 6, 9], B: [1, 4, 7], C: [2, 5, 8, 10, 11] };
  const REQUEST_COLOR = { A: 'series-1', B: 'series-2', C: 'series-3', D: 'series-4' };
  const slot = (position, waiting) => [24 + position * 92, waiting ? 144 : 38];
  Animations.add({
    chapter: 'chapter-scheduler', id: 'preempt', height: 296,
    title: 'Preemption：block 不夠時踢掉誰',
    lead: 'KV block 用完時，scheduler 不會把 KV swap 到 CPU，而是挑一個 running 請求釋放它的 block，之後重算。圖中 12 個 block 與請求大小皆為示意。',
    alternativeText: '池裡 12 個 block 被 A、B、C 佔滿；A 需要新 block 時，最晚進場的 C 被 preempt，釋放 block 回到 WAITING 隊首，之後靠 prefix cache 命中只重算最後一段',
    versions: [['--scheduling-policy priority（V1）', 'v0.9.2'], ['--scheduler-reserve-full-isl', 'v0.19.0'], ['--watermark', 'v0.24.0']],
    build(stage) {
      stage.text('runningHeader', 24, 22, 'RUNNING（依進場順序）', { size: 13, className: 'text-bold' });
      stage.text('waitingHeader', 24, 128, 'WAITING', { size: 13, className: 'text-bold' });
      const labels = { A: 'A\n4 個 block', B: 'B\n3 個 block', C: 'C\n5 個 block', D: 'D\n等待中' };
      ['A', 'B', 'C'].forEach((requestName, position) => stage.box('request' + requestName, ...slot(position, false), 84, 48, labels[requestName], { variant: 'tint', color: REQUEST_COLOR[requestName], size: 13 }));
      stage.box('requestD', ...slot(0, true), 84, 48, labels.D, { variant: 'tint', color: REQUEST_COLOR.D, size: 13 });
      stage.text('poolHeader', 340, 22, 'KV block 池（示意 12 個）', { size: 13, className: 'text-bold' });
      for (const requestName of ['A', 'B', 'C']) OWNED_BLOCKS[requestName].forEach((blockNumber, blockIndex) => stage.box('poolBlock' + blockNumber, ...poolBlockXY(blockNumber), 64, 48, requestName + blockIndex, { variant: 'solid', color: REQUEST_COLOR[requestName], size: 13 }));
      stage.text('free', 340, 168, '空閒 0 個', { size: 14, className: 'text-figure' });
      stage.text('watermark', 776, 168, '--watermark 0.2 → 保留 2 個 block', { anchor: 'end', size: 13, color: 'warning', className: 'text-bold', opacity: 0 });
      stage.chip('need', 80, 104, '要 1 個新 block', { color: 'hot', opacity: 0 });
      stage.box('firstComeFirstServedPolicy', 24, 222, 360, 52, 'FCFS（預設）\n踢 RUNNING 尾端，也就是最晚進場的', { size: 13 });
      stage.box('priorityPolicy', 416, 222, 360, 52, '--scheduling-policy priority\n踢 (priority, 到達時間) 最大的請求', { size: 13 });
    },
    steps: [
      { title: 'KV block 用完了', description: 'A、B、C 依序進入 RUNNING，池裡 12 個 block 全被佔用；D 還在 WAITING。' },
      { title: 'A 要再長一個 block', description: 'A decode 到 block 邊界，<code>allocate_slots</code> 需要一個新 block，但 free queue 是空的。', do(stage) { stage.show('need'); stage.highlight(['requestA']); stage.ping(['poolBlock0', 'poolBlock3', 'poolBlock6', 'poolBlock9'], 'hot'); } },
      {
        title: 'FCFS：踢掉最晚進場的 C', description: '預設 FCFS 從 RUNNING 尾端開始 preempt。改用 <code>--scheduling-policy priority</code> 時，踢的是 (priority, 到達時間) 最大的請求：priority 值越大越不優先，同值時踢較晚到的。',
        do(stage) { stage.highlight(['requestC', 'firstComeFirstServedPolicy']); stage.paint('requestC', 'solid', 'hot'); stage.ping('requestC', 'hot'); }
      },
      {
        title: 'C 釋放 block，回到 WAITING 隊首', description: 'C 的 5 個 block 全部還回 free queue，<code>num_computed_tokens</code> 歸零，C 被放回 WAITING 最前面。KV 不會搬到 CPU，之後要重算。',
        do(stage) {
          stage.highlight([]); stage.variant(OWNED_BLOCKS.C.map(blockNumber => 'poolBlock' + blockNumber), 'ghost'); stage.label('free', '空閒 5 個');
          stage.move('requestC', [[208, 104], slot(0, true)], 1100); stage.move('requestD', [slot(1, true)], 900);
          stage.after(300, () => { stage.paint('requestC', 'tint', 'series-3'); stage.label('requestC', 'C\n回到隊首'); });
        }
      },
      {
        title: 'A 拿到 block，繼續 decode', description: '空出來的 block 立刻配給 A。C 的 block 依反序接到 free queue，A 拿走的是 C 最後一個 block，前面幾個的內容仍留在 prefix cache。',
        do(stage) { stage.hide('need'); stage.paint('poolBlock11', 'solid', 'series-1'); stage.label('poolBlock11', 'A4'); stage.ping('poolBlock11', 'series-1'); stage.label('requestA', 'A\n5 個 block'); stage.label('free', '空閒 4 個'); }
      },
      {
        title: 'C 之後重算，prefix cache 補回大半', description: 'B 結束、釋放 block 後，C 從 WAITING 隊首重新進場：前 4 個 block 還沒被淘汰，直接命中，只需重算最後一段（拿到 B 釋放的 block）。KV connector（例如 offload）也能補回一部分進度。',
        do(stage) {
          stage.hide('requestB'); stage.variant(OWNED_BLOCKS.B.map(blockNumber => 'poolBlock' + blockNumber), 'ghost'); stage.label('free', '空閒 7 個');
          stage.after(500, () => {
            stage.move('requestC', [[208, 104], slot(1, false)], 1000); stage.move('requestD', [slot(0, true)], 900); stage.label('requestC', 'C\n命中 4 個');
            stage.paint(['poolBlock2', 'poolBlock5', 'poolBlock8', 'poolBlock10'], 'solid', 'series-3'); stage.ping(['poolBlock2', 'poolBlock5', 'poolBlock8', 'poolBlock10'], 'success');
          });
          stage.after(1200, () => { stage.paint('poolBlock7', 'solid', 'series-3'); stage.label('poolBlock7', 'C4'); stage.ping('poolBlock7', 'series-3'); stage.label('free', '空閒 2 個'); });
        }
      },
      {
        title: '--watermark 減少反覆 preempt', description: '設了 <code>--watermark</code> 後，WAITING 或被 preempt 的請求要進場，必須在配完 block 後仍留下 watermark 比例的空 block。這裡 D 需要 2 個 block，但放行後就沒有空 block，所以先不放行。',
        do(stage) { stage.show('watermark'); stage.paint(['poolBlock4', 'poolBlock1'], 'tint', 'warning'); stage.label(['poolBlock4', 'poolBlock1'], '保留'); stage.paint('requestD', 'tint', 'hot'); stage.label('requestD', 'D\n暫不放行'); stage.ping('requestD', 'hot'); }
      }
    ]
  });
}
