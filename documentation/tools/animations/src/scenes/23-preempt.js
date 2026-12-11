{
  const pXY = k => [340 + (k % 6) * 72, 38 + Math.floor(k / 6) * 56];
  const OWN = { A: [0, 3, 6, 9], B: [1, 4, 7], C: [2, 5, 8, 10, 11] };
  const COL = { A: 'r1', B: 'r2', C: 'r3', D: 'r4' };
  const slot = (i, waiting) => [24 + i * 92, waiting ? 144 : 38];
  VA.add({
    ch: 'ch-sched', id: 'preempt', h: 296,
    title: 'Preemption：block 不夠時踢掉誰',
    lead: 'KV block 用完時，scheduler 不會把 KV swap 到 CPU，而是挑一個 running 請求釋放它的 block，之後重算。圖中 12 個 block 與請求大小皆為示意。',
    alt: '池裡 12 個 block 被 A、B、C 佔滿；A 需要新 block 時，最晚進場的 C 被 preempt，釋放 block 回到 WAITING 隊首，之後靠 prefix cache 命中只重算最後一段',
    ver: [['--scheduling-policy priority（V1）', 'v0.9.2'], ['--scheduler-reserve-full-isl', 'v0.19.0'], ['--watermark', 'v0.24.0']],
    build(S) {
      S.text('rh', 24, 22, 'RUNNING（依進場順序）', { size: 13, cls: 't-b' });
      S.text('wh', 24, 128, 'WAITING', { size: 13, cls: 't-b' });
      const lab = { A: 'A\n4 個 block', B: 'B\n3 個 block', C: 'C\n5 個 block', D: 'D\n等待中' };
      ['A', 'B', 'C'].forEach((r, i) => S.box('q' + r, ...slot(i, false), 84, 48, lab[r], { v: 't', c: COL[r], size: 13 }));
      S.box('qD', ...slot(0, true), 84, 48, lab.D, { v: 't', c: COL.D, size: 13 });
      S.text('ph', 340, 22, 'KV block 池（示意 12 個）', { size: 13, cls: 't-b' });
      for (const r of ['A', 'B', 'C']) OWN[r].forEach((k, i) => S.box('p' + k, ...pXY(k), 64, 48, r + i, { v: 's', c: COL[r], size: 13 }));
      S.text('free', 340, 168, '空閒 0 個', { size: 14, cls: 't-k' });
      S.text('wm', 776, 168, '--watermark 0.2 → 保留 2 個 block', { anchor: 'end', size: 13, c: 'warn', cls: 't-b', op: 0 });
      S.chip('need', 80, 104, '要 1 個新 block', { c: 'hot', op: 0 });
      S.box('pf', 24, 222, 360, 52, 'FCFS（預設）\n踢 RUNNING 尾端，也就是最晚進場的', { size: 13 });
      S.box('pp', 416, 222, 360, 52, '--scheduling-policy priority\n踢 (priority, 到達時間) 最大的請求', { size: 13 });
    },
    steps: [
      { t: 'KV block 用完了', d: 'A、B、C 依序進入 RUNNING，池裡 12 個 block 全被佔用；D 還在 WAITING。' },
      { t: 'A 要再長一個 block', d: 'A decode 到 block 邊界，<code>allocate_slots</code> 需要一個新 block，但 free queue 是空的。', do(S) { S.show('need'); S.hl(['qA']); S.ping(['p0', 'p3', 'p6', 'p9'], 'hot'); } },
      {
        t: 'FCFS：踢掉最晚進場的 C', d: '預設 FCFS 從 RUNNING 尾端開始 preempt。改用 <code>--scheduling-policy priority</code> 時，踢的是 (priority, 到達時間) 最大的請求：priority 值越大越不優先，同值時踢較晚到的。',
        do(S) { S.hl(['qC', 'pf']); S.paint('qC', 's', 'hot'); S.ping('qC', 'hot'); }
      },
      {
        t: 'C 釋放 block，回到 WAITING 隊首', d: 'C 的 5 個 block 全部還回 free queue，<code>num_computed_tokens</code> 歸零，C 被放回 WAITING 最前面。KV 不會搬到 CPU，之後要重算。',
        do(S) {
          S.hl([]); S.v(OWN.C.map(k => 'p' + k), 'g'); S.label('free', '空閒 5 個');
          S.move('qC', [[208, 104], slot(0, true)], 1100); S.move('qD', [slot(1, true)], 900);
          S.after(300, () => { S.paint('qC', 't', 'r3'); S.label('qC', 'C\n回到隊首'); });
        }
      },
      {
        t: 'A 拿到 block，繼續 decode', d: '空出來的 block 立刻配給 A。C 的 block 依反序接到 free queue，A 拿走的是 C 最後一個 block，前面幾個的內容仍留在 prefix cache。',
        do(S) { S.hide('need'); S.paint('p11', 's', 'r1'); S.label('p11', 'A4'); S.ping('p11', 'r1'); S.label('qA', 'A\n5 個 block'); S.label('free', '空閒 4 個'); }
      },
      {
        t: 'C 之後重算，prefix cache 補回大半', d: 'B 結束、釋放 block 後，C 從 WAITING 隊首重新進場：前 4 個 block 還沒被淘汰，直接命中，只需重算最後一段（拿到 B 釋放的 block）。KV connector（例如 offload）也能補回一部分進度。',
        do(S) {
          S.hide('qB'); S.v(OWN.B.map(k => 'p' + k), 'g'); S.label('free', '空閒 7 個');
          S.after(500, () => {
            S.move('qC', [[208, 104], slot(1, false)], 1000); S.move('qD', [slot(0, true)], 900); S.label('qC', 'C\n命中 4 個');
            S.paint(['p2', 'p5', 'p8', 'p10'], 's', 'r3'); S.ping(['p2', 'p5', 'p8', 'p10'], 'ok');
          });
          S.after(1200, () => { S.paint('p7', 's', 'r3'); S.label('p7', 'C4'); S.ping('p7', 'r3'); S.label('free', '空閒 2 個'); });
        }
      },
      {
        t: '--watermark 減少反覆 preempt', d: '設了 <code>--watermark</code> 後，WAITING 或被 preempt 的請求要進場，必須在配完 block 後仍留下 watermark 比例的空 block。這裡 D 需要 2 個 block，但放行後就沒有空 block，所以先不放行。',
        do(S) { S.show('wm'); S.paint(['p4', 'p1'], 't', 'warn'); S.label(['p4', 'p1'], '保留'); S.paint('qD', 't', 'hot'); S.label('qD', 'D\n暫不放行'); S.ping('qD', 'hot'); }
      }
    ]
  });
}
