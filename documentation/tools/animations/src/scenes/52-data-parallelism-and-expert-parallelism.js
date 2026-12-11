{
  const X0 = c => 16 + c * 196, RC = c => 'r' + (c + 1), L = ['A', 'B', 'C', 'D'];
  const ranks = [0, 1, 2, 3];
  const toks = ranks.flatMap(c => [0, 1].map(j => ({ c, j, id: `tk${L[c]}${j}` })));
  const HX = t => X0(t.c) + 58 + t.j * 60;                       // home x of a token
  const ROUTE = { tkA0: 5, tkA1: 0, tkB0: 2, tkB1: 7, tkC0: 1, tkC1: 4, tkD0: 6, tkD1: 3 };
  const EX = e => X0(Math.floor(e / 2)) + 48 + (e % 2) * 80;      // expert centre x
  const HOME_Y = 130, ATT_Y = 186, BAND_Y = 217, EXP_Y = 294;
  const EC = c => X0(c) + 88;
  const live = ['A', 'B', 'C'];
  VA.add({
    ch: 'ch-par', id: 'dpep', h: 340,
    title: 'MoE 的 DP attention + EP experts',
    lead: '大型 MoE（特別是 DeepSeek 這類 MLA 模型）常見的組合：attention 走 DP、expert 走 EP。看 token 怎麼經 all2all 跑到別張卡的 expert 再回來。',
    alt: '4 個 DP rank 各自算 attention，MoE 層以 all2all 把 token 送到持有對應 expert 的 GPU，算完再送回；閒置的 rank 要跑 dummy batch 陪跑',
    ver: [['--enable-expert-parallel', 'v0.8.0'], ['DP internal LB', 'v0.8.3'], ['DeepEP HT／LL', 'v0.9.1'], ['all2all auto 預設', 'v0.35.0']],
    build(S) {
      S.box('coord', 310, 8, 180, 36, 'DP coordinator', { v: 't', c: 'warn', size: 13, tcls: 't-b' });
      S.text('coordT', 500, 26, '約每 100 ms 彙整各 rank 負載', { size: 12, cls: 't-mute' });
      S.arrow('cb', [[400, 44], [400, 56]], { head: false, cls: 'dash' });
      S.arrow('cbh', [[EC(0), 56], [EC(3), 56]], { head: false, cls: 'dash' });
      for (const c of ranks) {
        S.zone('col' + c, X0(c), 64, 176, 266, `GPU ${c}（DP rank ${c}）`, 'zC', { ly: 252, size: 12 });
        S.arrow('cd' + c, [[EC(c), 56], [EC(c), 75]], { cls: 'dash' });
        S.box('ec' + c, X0(c) + 12, 76, 152, 36, `EngineCore ${c}`, { size: 13 });
        S.box('at' + c, X0(c) + 12, 150, 152, 36, 'Attention（DP）', { size: 13 });
        for (const j of [0, 1]) S.box('e' + (2 * c + j), X0(c) + 12 + j * 80, 250, 72, 44, `E${2 * c + j}`, { size: 13, tcls: 't-k' });
      }
      S.box('a2a', 16, 204, 764, 26, 'all2all dispatch', { v: 't', c: 'warn', size: 12, tcls: 't-b' });
      for (const t of toks) S.chip(t.id, HX(t), HOME_Y, `${L[t.c]}${t.j + 1}`, { c: RC(t.c), size: 12, h: 20 });
      S.chip('dummy', EC(3), HOME_Y, 'dummy', { v: 'g', size: 12, h: 20, op: 0 });
      S.text('waveT', 400, HOME_Y, '', { anchor: 'middle', size: 13, cls: 't-b', op: 0 });
      S.chip('nr', EC(2), HOME_Y, '新請求', { c: 'r3', size: 12, h: 20, op: 0 });
      for (const c of ranks) S.chip('sw' + c, 400, 56, 'START_DP_WAVE', { c: 'warn', size: 12, h: 20, op: 0 });
    },
    steps: [
      { t: '4 個 DP rank、8 個 expert', d: '以 DP=4、EP=4、8 個 expert 為例（示意）。每個 DP rank 是獨立的 EngineCore，有自己的請求與 KV cache；attention 各算各的，expert 則分散在 4 張卡上，每張 2 個。' },
      {
        t: 'Attention：各 rank 各算各的', d: 'MLA 這類模型的 attention 走 DP：每個 rank 只算自己請求的 token，不需要跨卡通訊。',
        do(S) { S.hl(ranks.map(c => 'at' + c)); for (const t of toks) S.move(t.id, [[HX(t), ATT_Y]], 800); }
      },
      {
        t: 'all2all dispatch：送到 expert 所在的卡', d: 'router 決定每個 token 要去的 expert（圖中簡化成 top-1）。DP > 1 時以 all2all 把 token 送到持有該 expert 的 rank；<code>--all2all-backend auto</code>（v0.35.0 起預設）依硬體挑 backend，多節點常用 DeepEP（HT 偏 prefill、LL 偏 decode）。',
        ms: 2000,
        do(S) {
          S.hl(['a2a']); S.ping('a2a', 'warn');
          for (const t of toks) { const ex = EX(ROUTE[t.id]); S.move(t.id, [[HX(t), BAND_Y], [ex, BAND_Y], [ex, EXP_Y]], 1500); }
        }
      },
      {
        t: '本地 expert 計算', d: '每張卡只算送到自己 expert 的 token。EP 且 TP > 1、DP > 1 時，會自動改走 sequence-parallel MoE。',
        do(S) { const ex = [...Array(8).keys()].map(e => 'e' + e); S.hl(ex); S.ping(ex); }
      },
      {
        t: 'all2all combine：送回原本的 rank', d: 'expert 的輸出再經一次 all2all 送回 token 原本所在的 rank，依 router 權重合併後進入下一層。',
        ms: 2000,
        do(S) {
          S.hl(['a2a']); S.label('a2a', 'all2all combine');
          for (const t of toks) { const ex = EX(ROUTE[t.id]); S.move(t.id, [[ex, BAND_Y], [HX(t), BAND_Y], [HX(t), HOME_Y]], 1500); }
        }
      },
      {
        t: '閒置的 rank 也要陪跑', d: 'GPU 3 的請求都結束了，但只要還有 rank 在跑，它就得執行 <code>execute_dummy_batch</code> 陪其他 rank 做 expert collective，否則大家的 all2all 會卡住。',
        ms: 2200,
        do(S) {
          S.hl([]); S.label('a2a', 'all2all'); S.hide(['tkD0', 'tkD1']);
          S.show('dummy'); S.move('dummy', [[EC(3), BAND_Y], [EC(3), HOME_Y]], 1800);
          S.ping('ec3', 'warn', 200);
        }
      },
      {
        t: '全體閒置才結束這一輪 wave', d: '每 <code>--dp-sync-interval</code> 步（預設 16）以 CPU all-reduce 確認是否全體閒置；全部閒置才結束這一輪 wave，dummy batch 也一起停下。',
        do(S) {
          S.hide([...toks.filter(t => live.includes(L[t.c])).map(t => t.id), 'dummy']);
          S.after(500, () => { S.label('waveT', '全部閒置：這一輪 wave 結束'); S.show('waveT'); });
        }
      },
      {
        t: '新請求叫醒所有 rank', d: '閒置的 engine 收到新請求時，經 DP coordinator 廣播 <code>START_DP_WAVE</code> 叫醒其他 rank。coordinator 也會發布各 engine 的 waiting、running 與 KV 使用率（有變化時約每 100 ms，否則每 5 秒），前端據此挑 rank。',
        ms: 3000,
        do(S) {
          S.hide('waveT'); S.show('nr'); S.hl(['ec2']);
          S.after(600, () => { S.on(['cd2', 'cb']); S.move('nr', [[EC(2), 56], [400, 56], [400, 44]], 900); });
          S.after(1550, () => {
            S.hide('nr'); S.hl(['coord']); S.on(['cbh', 'cd0', 'cd1', 'cd3']);
            for (const c of ranks) { S.show('sw' + c); S.move('sw' + c, [[EC(c), 56], [EC(c), 94]], 900); }
          });
          S.after(2500, () => {
            for (const c of ranks) S.hide('sw' + c);
            S.hl(ranks.map(c => 'ec' + c)); S.label('waveT', 'START_DP_WAVE：開始新一輪'); S.show('waveT');
          });
        }
      }
    ]
  });
}
