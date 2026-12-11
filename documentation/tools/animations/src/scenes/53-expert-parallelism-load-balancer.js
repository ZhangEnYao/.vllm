{
  const X0 = c => 16 + c * 196, SL = (c, j) => X0(c) + 8 + j * 56;
  const gpus = [0, 1, 2, 3];
  const LOAD = [80, 80, 80, 360, 80, 80, 160, 80];            // tokens per logical expert (示意)
  const G0 = [160, 440, 160, 240], MAXL = 500;
  // redundant slot of each GPU after rebalancing: [logical expert, tokens per copy]
  const COPY = [[3, 90], [6, 80], [3, 90], [3, 90]];
  const SRC = e => [SL(Math.floor(e / 2), e % 2) + 25, 66];
  VA.add({
    ch: 'ch-par', id: 'eplb', h: 304,
    title: 'EPLB：把熱門 expert 複製到別張卡',
    lead: 'MoE 的 router 常常偏好少數 expert，讓某張卡變成整步的瓶頸。EPLB 依實測負載把熱門 expert 複製到 redundant slot，再重排映射（數字為示意）。',
    alt: '4 張 GPU 各有 2 個 expert 與 1 個 redundant slot；E3 太熱讓 GPU 1 超載，EPLB 把 E3 複製到其他 3 張卡、E6 複製到 GPU 1 後，4 張卡負載持平',
    ver: [['EPLB', 'v0.9.2'], ['async EPLB', 'v0.12.0', '，v0.23.0 起預設'], ['MRV2 支援', 'v0.19.0'], ['migration batching', 'v0.32.0']],
    build(S) {
      for (const c of gpus) {
        S.zone('gz' + c, X0(c), 12, 176, 184, `GPU ${c}`, 'zC', { size: 12 });
        for (const j of [0, 1]) S.box('e' + (2 * c + j), SL(c, j), 40, 50, 52, `E${2 * c + j}`, { size: 13, tcls: 't-k' });
        S.box('rs' + c, SL(c, 2), 40, 50, 52, '', { v: 'g', size: 12 });
        S.bar('ld' + c, X0(c) + 8, 124, 160, 16, { c: 'cob', f: 0 });
        S.text('lt' + c, X0(c) + 8, 160, '負載 —', { size: 12, cls: 't-k' });
      }
      S.text('rsT', X0(0) + 8, 108, '虛線格：redundant slot', { size: 12, cls: 't-mute' });
      S.box('st', 16, 214, 360, 52, 'EplbState\n累計最近 window_size = 1000 步的負載', { size: 13 });
      S.arrow('sp', [[376, 240], [422, 240]]);
      S.box('pl', 424, 214, 356, 52, '每 step_interval = 3000 步\n重算映射、搬移權重', { size: 13 });
      S.text('maxT', 400, 288, '', { anchor: 'middle', size: 14, cls: 't-k', op: 0 });
      gpus.forEach(c => S.chip('m' + c, ...SRC(COPY[c][0]), `E${COPY[c][0]}`, { c: 'cob', op: 0 }));
    },
    steps: [
      { t: '8 個 expert、4 張 GPU', d: '以 EP=4、8 個 logical expert、每張卡 1 個 redundant slot 為例（示意）。開 EP 後每張卡放固定幾個 expert；redundant slot 預留給熱門 expert 的副本。' },
      {
        t: 'token 分布不均', d: 'router 偏好 E3，GPU 1 一步要處理 440 個 token；其他卡算完只能等它，整個 all2all 被最慢的卡拖住。',
        do(S) {
          LOAD.forEach((n, e) => S.label('e' + e, `E${e}\n${n}`));
          S.paint('e3', 't', 'hot');
          for (const c of gpus) { S.fill('ld' + c, G0[c] / MAXL); S.label('lt' + c, `負載 ${G0[c]}`); }
          S.barc('ld1', 'hot');
          S.label('maxT', '最慢的卡：GPU 1，440 個 token'); S.show('maxT');
        }
      },
      {
        t: 'EplbState 持續記錄', d: '<code>EplbState</code> 每步累計各 physical expert 處理的 token 數，取最近 <code>window_size</code>（預設 1000）步的紀錄做決策。',
        do(S) { S.hl(['st']); S.ping('st'); }
      },
      {
        t: '每 3000 步重算映射', d: '每 <code>step_interval</code>（預設 3000）步，依改編自 DeepSeek EPLB 的 policy 重算 physical → logical 映射：E3 分成 4 份、E6 分成 2 份。async 模式（v0.23.0 起預設）在背景計算，v0.35.0 起放在常駐的 CPU subprocess。',
        do(S) { S.hl(['pl']); S.on('sp'); S.ping('pl'); S.paint(gpus.map(c => 'rs' + c), 't', 'warn'); }
      },
      {
        t: '搬移權重到 redundant slot', d: '把 E3 的權重複製到 GPU 0、2、3 的 redundant slot，E6 複製到 GPU 1；之後選到這兩個 expert 的 token 會分散到各副本。',
        ms: 2000,
        do(S) {
          S.hl([]); S.on('sp', false);
          for (const c of gpus) { S.show('m' + c); S.move('m' + c, [[SL(c, 2) + 25, 66]], 1200); }
          S.after(1250, () => {
            for (const c of gpus) { S.hide('m' + c); S.label('rs' + c, `E${COPY[c][0]} 副本`); S.paint('rs' + c, 't', 'cob'); }
          });
        }
      },
      {
        t: '負載拉平', d: '最慢的卡從 440 降到 250 個 token（示意）。代價是記憶體：DeepSeek-V3 每個 rank 每多一個 redundant expert 約 2.4 GB；文件建議大規模部署用 32 個 redundant expert。',
        do(S) {
          S.label('e3', 'E3\n90'); S.label('e6', 'E6\n80'); S.v('e3', 'n');
          for (const c of gpus) {
            S.label('rs' + c, `E${COPY[c][0]} 副本\n${COPY[c][1]}`);
            S.fill('ld' + c, 250 / MAXL); S.barc('ld' + c, 'ok'); S.label('lt' + c, '負載 250');
          }
          S.label('maxT', '最慢的卡：250 個 token，4 張持平');
        }
      }
    ]
  });
}
