{
  const RY = i => 64 + i * 72, CY = i => RY(i) + 26, RC = i => 'r' + (i + 1);
  const BUS = 620, MID = 198;
  const SQ = ['QKV', 'Attention', 'o_proj', 'AR', 'RMSNorm', 'gate/up', '活化函數', 'down', 'AR', 'RMSNorm'];
  const SX = j => 18 + j * 77;
  const rows = [0, 1, 2, 3];
  VA.add({
    ch: 'ch-par', id: 'tp', h: 416,
    title: 'Tensor parallel：切開權重，再用 all-reduce 加總',
    lead: '以 TP=4 的一個 MLP 為例（示意）：權重先依欄切、再依列切，每張卡只算自己那份，最後一次 all-reduce 把部分和加起來。',
    alt: '4 張 GPU 各持有 1/4 的權重：輸入 X 經 column-parallel 得到輸出切片，再經 row-parallel 得到部分和，最後 all-reduce 加總成完整輸出',
    ver: [['custom all-reduce', 'v0.3.0'], ['FlashInfer all-reduce', 'v0.17.0', '，v0.29.0 起預設'], ['AR + RMSNorm fusion', 'v0.10.0']],
    build(S) {
      const hd = { anchor: 'middle', size: 12, cls: 't-mute' };
      S.text('h0', 118, 34, '輸入 X\n每卡一份', hd);
      S.text('h1', 222, 34, 'column-parallel\nQKV、gate/up', hd);
      S.text('h2', 430, 34, 'row-parallel\no_proj、down', hd);
      S.text('h3', 551, 34, '部分和', hd);
      S.text('h4', BUS, 34, 'all-reduce', hd);
      S.text('h5', 702, 34, '完整輸出', hd);
      S.arrow('bus', [[BUS, CY(0)], [BUS, CY(3)]], { head: false });
      for (const i of rows) {
        const y = RY(i), cy = CY(i);
        S.box('g' + i, 14, y + 6, 64, 40, `GPU ${i}`, { size: 13, tcls: 't-b' });
        S.box('x' + i, 92, y, 52, 52, 'X', { v: 't', c: 'cob', tcls: 't-k' });
        S.arrow('ax' + i, [[144, cy], [166, cy]]);
        S.box('w1' + i, 168, y, 108, 52, `W1 欄 ${i + 1}/4`, { v: 't', c: RC(i), size: 13 });
        S.arrow('ay' + i, [[276, cy], [298, cy]]);
        S.box('y' + i, 300, y, 52, 52, `Y${i}`, { v: 'g', tcls: 't-k' });
        S.arrow('aw' + i, [[352, cy], [374, cy]]);
        S.box('w2' + i, 376, y, 108, 52, `W2 列 ${i + 1}/4`, { v: 't', c: RC(i), size: 13 });
        S.arrow('ap' + i, [[484, cy], [506, cy]]);
        S.box('p' + i, 508, y, 86, 52, `Z${i} 部分和`, { v: 'g', size: 13 });
        S.arrow('ab' + i, [[594, cy], [BUS, cy]], { head: false });
        S.arrow('az' + i, [[BUS, cy], [650, cy]]);
        S.box('z' + i, 652, y, 100, 52, 'Z（完整）', { v: 'g', size: 13 });
      }
      S.text('stT', 18, 346, '一層 decoder 的順序：attention 與 MLP 之後各有一次 all-reduce', { size: 12, cls: 't-mute' });
      SQ.forEach((n, j) => S.box('sq' + j, SX(j), 360, 70, 40, n, n === 'AR' ? { v: 't', c: 'warn', size: 12, tcls: 't-b' } : { size: 12 }));
      for (const i of rows) {
        S.chip('k' + i, 118, CY(i), 'X', { c: RC(i), op: 0 });
        S.chip('pc' + i, 551, CY(i), `Z${i}`, { c: RC(i), op: 0 });
        S.chip('zc' + i, BUS, MID, 'Z', { op: 0 });
      }
      S.chip('sum', BUS, MID, 'Σ Zi', { op: 0 });
    },
    steps: [
      { t: '每張卡只放 1/4 的權重', d: '以 TP=4 為例（示意）。MLP 的 gate/up 依欄（column）切、down 依列（row）切；attention 的 QKV 依 head 切、o_proj 依列切，所以 attention head 數必須能被 TP 整除。' },
      {
        t: '輸入 X 每張卡都有一份', d: '上一層的 all-reduce 結束後，每個 TP rank 都持有同一份完整的 hidden states X。',
        do(S) { S.hl(rows.map(i => 'x' + i)); S.ping(rows.map(i => 'x' + i)); }
      },
      {
        t: 'column-parallel：各算一段輸出', d: 'X 乘上自己那 1/4 欄，得到輸出的第 i 段 Yi。這一步完全不需要通訊。',
        ms: 1800,
        do(S) {
          S.hl(rows.map(i => 'w1' + i));
          for (const i of rows) {
            S.on(['ax' + i, 'ay' + i]); S.show('k' + i); S.label('k' + i, 'X');
            S.move('k' + i, [[222, CY(i)], [326, CY(i)]], 1100);
          }
          S.after(1150, () => { for (const i of rows) { S.hide('k' + i); S.paint('y' + i, 't', RC(i)); } });
        }
      },
      {
        t: 'row-parallel：得到部分和', d: 'Yi 乘上 down（或 o_proj）對應的 1/4 列，得到和完整輸出同樣形狀、但只含部分和的 Zi。',
        ms: 1800,
        do(S) {
          S.hl(rows.map(i => 'w2' + i));
          for (const i of rows) {
            S.on(['ax' + i, 'ay' + i], false); S.on(['aw' + i, 'ap' + i]);
            S.at('k' + i, 326, CY(i)); S.label('k' + i, `Y${i}`); S.show('k' + i);
            S.move('k' + i, [[430, CY(i)], [551, CY(i)]], 1100);
          }
          S.after(1150, () => { for (const i of rows) { S.hide('k' + i); S.paint('p' + i, 't', RC(i)); } });
        }
      },
      {
        t: 'all-reduce：把部分和加起來', d: '所有 rank 做一次 all-reduce，每張卡都拿到完整的 Z。<code>CudaCommunicator.all_reduce</code> 依 tensor 大小與硬體挑後端，例如 custom AR、FlashInfer AR、NCCL symm-mem、PyNCCL；啟動 log 會列出實際啟用的後端。',
        ms: 3200,
        do(S) {
          S.hl([]);
          for (const i of rows) { S.on(['aw' + i, 'ap' + i], false); S.on('ab' + i); S.show('pc' + i); S.move('pc' + i, [[BUS, CY(i)], [BUS, MID]], 1000); }
          S.on('bus'); S.flow('bus', 2600);
          S.after(1050, () => { S.hide(rows.map(i => 'pc' + i)); S.show('sum'); });
          S.after(1750, () => {
            S.hide('sum');
            for (const i of rows) { S.show('zc' + i); S.move('zc' + i, [[BUS, CY(i)], [702, CY(i)]], 900); S.on('az' + i); }
          });
          S.after(2700, () => { for (const i of rows) { S.hide('zc' + i); S.paint('z' + i, 's', 'cob'); } });
        }
      },
      {
        t: '每層兩次 all-reduce', d: 'attention 結束（o_proj 之後）一次、MLP 結束（down 之後）一次。custom AR 只支援 2／4／6／8／16 卡，超過 2 卡需要 NVLink 全互連；<code>--disable-custom-all-reduce</code> 可關閉。',
        do(S) { S.on(['bus', ...rows.map(i => 'ab' + i), ...rows.map(i => 'az' + i)], false); S.hl(['sq3', 'sq8']); S.ping(['sq3', 'sq8'], 'warn'); }
      },
      {
        t: 'AR + RMSNorm 融成一個 kernel', d: '預設的 <code>-O2</code> 下，TP > 1 且為 Hopper／Blackwell 加 FlashInfer（或 ROCm AITER）時，all-reduce 會和後面的 residual add、RMSNorm 融成一個 kernel，少一次 kernel 啟動與記憶體往返。',
        ms: 2600,
        do(S) {
          S.hl([]);
          S.move('sq4', [[SX(3), 360]], 700); S.hide('sq4');
          S.after(720, () => { S.label('sq3', 'AR +\nRMSNorm'); S.paint('sq3', 't', 'ok'); S.shift(['sq5', 'sq6', 'sq7', 'sq8', 'sq9'], -77, 0); });
          S.after(1600, () => { S.move('sq9', [[SX(7), 360]], 700); S.hide('sq9'); });
          S.after(2320, () => { S.label('sq8', 'AR +\nRMSNorm'); S.paint('sq8', 't', 'ok'); });
        }
      }
    ]
  });
}
