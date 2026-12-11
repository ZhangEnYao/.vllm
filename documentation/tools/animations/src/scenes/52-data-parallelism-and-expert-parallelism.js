{
  const X0 = rank => 16 + rank * 196, RANK_COLOR = rank => 'series-' + (rank + 1), RANK_LETTERS = ['A', 'B', 'C', 'D'];
  const ranks = [0, 1, 2, 3];
  const tokens = ranks.flatMap(rank => [0, 1].map(position => ({ rank, position, id: `token${RANK_LETTERS[rank]}${position}` })));
  const HOME_X = token => X0(token.rank) + 58 + token.position * 60;                       // home x of a token
  const ROUTE = { tokenA0: 5, tokenA1: 0, tokenB0: 2, tokenB1: 7, tokenC0: 1, tokenC1: 4, tokenD0: 6, tokenD1: 3 };
  const EXPERT_X = expert => X0(Math.floor(expert / 2)) + 48 + (expert % 2) * 80;      // expert centre x
  const HOME_Y = 130, ATTENTION_Y = 186, BAND_Y = 217, EXPERT_Y = 294;
  const ENGINE_CORE_X = rank => X0(rank) + 88;
  const live = ['A', 'B', 'C'];
  Animations.add({
    chapter: 'chapter-parallelism', id: 'data-parallelism-and-expert-parallelism', height: 340,
    title: 'MoE 的 DP attention + EP experts',
    lead: '大型 MoE（特別是 DeepSeek 這類 MLA 模型）常見的組合：attention 走 DP、expert 走 EP。看 token 怎麼經 all2all 跑到別張卡的 expert 再回來。',
    alternativeText: '4 個 DP rank 各自算 attention，MoE 層以 all2all 把 token 送到持有對應 expert 的 GPU，算完再送回；閒置的 rank 要跑 dummy batch 陪跑',
    versions: [['--enable-expert-parallel', 'v0.8.0'], ['DP internal LB', 'v0.8.3'], ['DeepEP HT／LL', 'v0.9.1'], ['all2all auto 預設', 'v0.35.0']],
    build(stage) {
      stage.box('coordinator', 310, 8, 180, 36, 'DP coordinator', { variant: 'tint', color: 'warning', size: 13, textClass: 'text-bold' });
      stage.text('coordinatorText', 500, 26, '約每 100 ms 彙整各 rank 負載', { size: 12, className: 'text-muted' });
      stage.arrow('coordinatorStem', [[400, 44], [400, 56]], { head: false, className: 'dashed' });
      stage.arrow('coordinatorBus', [[ENGINE_CORE_X(0), 56], [ENGINE_CORE_X(3), 56]], { head: false, className: 'dashed' });
      for (const rank of ranks) {
        stage.zone('column' + rank, X0(rank), 64, 176, 266, `GPU ${rank}（DP rank ${rank}）`, 'zone-green', { labelY: 252, size: 12 });
        stage.arrow('coordinatorLink' + rank, [[ENGINE_CORE_X(rank), 56], [ENGINE_CORE_X(rank), 75]], { className: 'dashed' });
        stage.box('engineCore' + rank, X0(rank) + 12, 76, 152, 36, `EngineCore ${rank}`, { size: 13 });
        stage.box('attention' + rank, X0(rank) + 12, 150, 152, 36, 'Attention（DP）', { size: 13 });
        for (const position of [0, 1]) stage.box('expert' + (2 * rank + position), X0(rank) + 12 + position * 80, 250, 72, 44, `E${2 * rank + position}`, { size: 13, textClass: 'text-figure' });
      }
      stage.box('allToAll', 16, 204, 764, 26, 'all2all dispatch', { variant: 'tint', color: 'warning', size: 12, textClass: 'text-bold' });
      for (const token of tokens) stage.chip(token.id, HOME_X(token), HOME_Y, `${RANK_LETTERS[token.rank]}${token.position + 1}`, { color: RANK_COLOR(token.rank), size: 12, height: 20 });
      stage.chip('dummy', ENGINE_CORE_X(3), HOME_Y, 'dummy', { variant: 'ghost', size: 12, height: 20, opacity: 0 });
      stage.text('waveText', 400, HOME_Y, '', { anchor: 'middle', size: 13, className: 'text-bold', opacity: 0 });
      stage.chip('newRequest', ENGINE_CORE_X(2), HOME_Y, '新請求', { color: 'series-3', size: 12, height: 20, opacity: 0 });
      for (const rank of ranks) stage.chip('startWave' + rank, 400, 56, 'START_DP_WAVE', { color: 'warning', size: 12, height: 20, opacity: 0 });
    },
    steps: [
      { title: '4 個 DP rank、8 個 expert', description: '以 DP=4、EP=4、8 個 expert 為例（示意）。每個 DP rank 是獨立的 EngineCore，有自己的請求與 KV cache；attention 各算各的，expert 則分散在 4 張卡上，每張 2 個。' },
      {
        title: 'Attention：各 rank 各算各的', description: 'MLA 這類模型的 attention 走 DP：每個 rank 只算自己請求的 token，不需要跨卡通訊。',
        do(stage) { stage.highlight(ranks.map(rank => 'attention' + rank)); for (const token of tokens) stage.move(token.id, [[HOME_X(token), ATTENTION_Y]], 800); }
      },
      {
        title: 'all2all dispatch：送到 expert 所在的卡', description: 'router 決定每個 token 要去的 expert（圖中簡化成 top-1）。DP > 1 時以 all2all 把 token 送到持有該 expert 的 rank；<code>--all2all-backend auto</code>（v0.35.0 起預設）依硬體挑 backend，多節點常用 DeepEP（HT 偏 prefill、LL 偏 decode）。',
        milliseconds: 2000,
        do(stage) {
          stage.highlight(['allToAll']); stage.ping('allToAll', 'warning');
          for (const token of tokens) { const expertX = EXPERT_X(ROUTE[token.id]); stage.move(token.id, [[HOME_X(token), BAND_Y], [expertX, BAND_Y], [expertX, EXPERT_Y]], 1500); }
        }
      },
      {
        title: '本地 expert 計算', description: '每張卡只算送到自己 expert 的 token。EP 且 TP > 1、DP > 1 時，會自動改走 sequence-parallel MoE。',
        do(stage) { const expertIds = [...Array(8).keys()].map(expert => 'expert' + expert); stage.highlight(expertIds); stage.ping(expertIds); }
      },
      {
        title: 'all2all combine：送回原本的 rank', description: 'expert 的輸出再經一次 all2all 送回 token 原本所在的 rank，依 router 權重合併後進入下一層。',
        milliseconds: 2000,
        do(stage) {
          stage.highlight(['allToAll']); stage.label('allToAll', 'all2all combine');
          for (const token of tokens) { const expertX = EXPERT_X(ROUTE[token.id]); stage.move(token.id, [[expertX, BAND_Y], [HOME_X(token), BAND_Y], [HOME_X(token), HOME_Y]], 1500); }
        }
      },
      {
        title: '閒置的 rank 也要陪跑', description: 'GPU 3 的請求都結束了，但只要還有 rank 在跑，它就得執行 <code>execute_dummy_batch</code> 陪其他 rank 做 expert collective，否則大家的 all2all 會卡住。',
        milliseconds: 2200,
        do(stage) {
          stage.highlight([]); stage.label('allToAll', 'all2all'); stage.hide(['tokenD0', 'tokenD1']);
          stage.show('dummy'); stage.move('dummy', [[ENGINE_CORE_X(3), BAND_Y], [ENGINE_CORE_X(3), HOME_Y]], 1800);
          stage.ping('engineCore3', 'warning', 200);
        }
      },
      {
        title: '全體閒置才結束這一輪 wave', description: '每 <code>--dp-sync-interval</code> 步（預設 16）以 CPU all-reduce 確認是否全體閒置；全部閒置才結束這一輪 wave，dummy batch 也一起停下。',
        do(stage) {
          stage.hide([...tokens.filter(token => live.includes(RANK_LETTERS[token.rank])).map(token => token.id), 'dummy']);
          stage.after(500, () => { stage.label('waveText', '全部閒置：這一輪 wave 結束'); stage.show('waveText'); });
        }
      },
      {
        title: '新請求叫醒所有 rank', description: '閒置的 engine 收到新請求時，經 DP coordinator 廣播 <code>START_DP_WAVE</code> 叫醒其他 rank。coordinator 也會發布各 engine 的 waiting、running 與 KV 使用率（有變化時約每 100 ms，否則每 5 秒），前端據此挑 rank。',
        milliseconds: 3000,
        do(stage) {
          stage.hide('waveText'); stage.show('newRequest'); stage.highlight(['engineCore2']);
          stage.after(600, () => { stage.on(['coordinatorLink2', 'coordinatorStem']); stage.move('newRequest', [[ENGINE_CORE_X(2), 56], [400, 56], [400, 44]], 900); });
          stage.after(1550, () => {
            stage.hide('newRequest'); stage.highlight(['coordinator']); stage.on(['coordinatorBus', 'coordinatorLink0', 'coordinatorLink1', 'coordinatorLink3']);
            for (const rank of ranks) { stage.show('startWave' + rank); stage.move('startWave' + rank, [[ENGINE_CORE_X(rank), 56], [ENGINE_CORE_X(rank), 94]], 900); }
          });
          stage.after(2500, () => {
            for (const rank of ranks) stage.hide('startWave' + rank);
            stage.highlight(ranks.map(rank => 'engineCore' + rank)); stage.label('waveText', 'START_DP_WAVE：開始新一輪'); stage.show('waveText');
          });
        }
      }
    ]
  });
}
