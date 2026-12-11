{
  const ROW_Y = rank => 64 + rank * 72, CENTER_Y = rank => ROW_Y(rank) + 26, RANK_COLOR = rank => 'series-' + (rank + 1);
  const BUS = 620, MIDDLE_Y = 198;
  const LAYER_SEQUENCE = ['QKV', 'Attention', 'o_proj', 'AR', 'RMSNorm', 'gate/up', '活化函數', 'down', 'AR', 'RMSNorm'];
  const SEQUENCE_X = position => 18 + position * 77;
  const rows = [0, 1, 2, 3];
  Animations.add({
    chapter: 'chapter-parallelism', id: 'tensor-parallelism', height: 416,
    title: 'Tensor parallel：切開權重，再用 all-reduce 加總',
    lead: '以 TP=4 的一個 MLP 為例（示意）：權重先依欄切、再依列切，每張卡只算自己那份，最後一次 all-reduce 把部分和加起來。',
    alternativeText: '4 張 GPU 各持有 1/4 的權重：輸入 X 經 column-parallel 得到輸出切片，再經 row-parallel 得到部分和，最後 all-reduce 加總成完整輸出',
    versions: [['custom all-reduce', 'v0.3.0'], ['FlashInfer all-reduce', 'v0.17.0', '，v0.29.0 起預設'], ['AR + RMSNorm fusion', 'v0.10.0']],
    build(stage) {
      const headerOptions = { anchor: 'middle', size: 12, className: 'text-muted' };
      stage.text('header0', 118, 34, '輸入 X\n每卡一份', headerOptions);
      stage.text('header1', 222, 34, 'column-parallel\nQKV、gate/up', headerOptions);
      stage.text('header2', 430, 34, 'row-parallel\no_proj、down', headerOptions);
      stage.text('header3', 551, 34, '部分和', headerOptions);
      stage.text('header4', BUS, 34, 'all-reduce', headerOptions);
      stage.text('header5', 702, 34, '完整輸出', headerOptions);
      stage.arrow('bus', [[BUS, CENTER_Y(0)], [BUS, CENTER_Y(3)]], { head: false });
      for (const rank of rows) {
        const y = ROW_Y(rank), centerY = CENTER_Y(rank);
        stage.box('gpu' + rank, 14, y + 6, 64, 40, `GPU ${rank}`, { size: 13, textClass: 'text-bold' });
        stage.box('input' + rank, 92, y, 52, 52, 'X', { variant: 'tint', color: 'cobalt', textClass: 'text-figure' });
        stage.arrow('arrowInput' + rank, [[144, centerY], [166, centerY]]);
        stage.box('columnWeight' + rank, 168, y, 108, 52, `W1 欄 ${rank + 1}/4`, { variant: 'tint', color: RANK_COLOR(rank), size: 13 });
        stage.arrow('arrowOutputSlice' + rank, [[276, centerY], [298, centerY]]);
        stage.box('outputSlice' + rank, 300, y, 52, 52, `Y${rank}`, { variant: 'ghost', textClass: 'text-figure' });
        stage.arrow('arrowRowWeight' + rank, [[352, centerY], [374, centerY]]);
        stage.box('rowWeight' + rank, 376, y, 108, 52, `W2 列 ${rank + 1}/4`, { variant: 'tint', color: RANK_COLOR(rank), size: 13 });
        stage.arrow('arrowPartialSum' + rank, [[484, centerY], [506, centerY]]);
        stage.box('partialSum' + rank, 508, y, 86, 52, `Z${rank} 部分和`, { variant: 'ghost', size: 13 });
        stage.arrow('arrowBus' + rank, [[594, centerY], [BUS, centerY]], { head: false });
        stage.arrow('arrowFullOutput' + rank, [[BUS, centerY], [650, centerY]]);
        stage.box('fullOutput' + rank, 652, y, 100, 52, 'Z（完整）', { variant: 'ghost', size: 13 });
      }
      stage.text('sequenceTitle', 18, 346, '一層 decoder 的順序：attention 與 MLP 之後各有一次 all-reduce', { size: 12, className: 'text-muted' });
      LAYER_SEQUENCE.forEach((operationName, position) => stage.box('operation' + position, SEQUENCE_X(position), 360, 70, 40, operationName, operationName === 'AR' ? { variant: 'tint', color: 'warning', size: 12, textClass: 'text-bold' } : { size: 12 }));
      for (const rank of rows) {
        stage.chip('tensorChip' + rank, 118, CENTER_Y(rank), 'X', { color: RANK_COLOR(rank), opacity: 0 });
        stage.chip('partialSumChip' + rank, 551, CENTER_Y(rank), `Z${rank}`, { color: RANK_COLOR(rank), opacity: 0 });
        stage.chip('fullOutputChip' + rank, BUS, MIDDLE_Y, 'Z', { opacity: 0 });
      }
      stage.chip('sum', BUS, MIDDLE_Y, 'Σ Zi', { opacity: 0 });
    },
    steps: [
      { title: '每張卡只放 1/4 的權重', description: '以 TP=4 為例（示意）。MLP 的 gate/up 依欄（column）切、down 依列（row）切；attention 的 QKV 依 head 切、o_proj 依列切，所以 attention head 數必須能被 TP 整除。' },
      {
        title: '輸入 X 每張卡都有一份', description: '上一層的 all-reduce 結束後，每個 TP rank 都持有同一份完整的 hidden states X。',
        do(stage) { stage.highlight(rows.map(rank => 'input' + rank)); stage.ping(rows.map(rank => 'input' + rank)); }
      },
      {
        title: 'column-parallel：各算一段輸出', description: 'X 乘上自己那 1/4 欄，得到輸出的第 i 段 Yi。這一步完全不需要通訊。',
        milliseconds: 1800,
        do(stage) {
          stage.highlight(rows.map(rank => 'columnWeight' + rank));
          for (const rank of rows) {
            stage.on(['arrowInput' + rank, 'arrowOutputSlice' + rank]); stage.show('tensorChip' + rank); stage.label('tensorChip' + rank, 'X');
            stage.move('tensorChip' + rank, [[222, CENTER_Y(rank)], [326, CENTER_Y(rank)]], 1100);
          }
          stage.after(1150, () => { for (const rank of rows) { stage.hide('tensorChip' + rank); stage.paint('outputSlice' + rank, 'tint', RANK_COLOR(rank)); } });
        }
      },
      {
        title: 'row-parallel：得到部分和', description: 'Yi 乘上 down（或 o_proj）對應的 1/4 列，得到和完整輸出同樣形狀、但只含部分和的 Zi。',
        milliseconds: 1800,
        do(stage) {
          stage.highlight(rows.map(rank => 'rowWeight' + rank));
          for (const rank of rows) {
            stage.on(['arrowInput' + rank, 'arrowOutputSlice' + rank], false); stage.on(['arrowRowWeight' + rank, 'arrowPartialSum' + rank]);
            stage.at('tensorChip' + rank, 326, CENTER_Y(rank)); stage.label('tensorChip' + rank, `Y${rank}`); stage.show('tensorChip' + rank);
            stage.move('tensorChip' + rank, [[430, CENTER_Y(rank)], [551, CENTER_Y(rank)]], 1100);
          }
          stage.after(1150, () => { for (const rank of rows) { stage.hide('tensorChip' + rank); stage.paint('partialSum' + rank, 'tint', RANK_COLOR(rank)); } });
        }
      },
      {
        title: 'all-reduce：把部分和加起來', description: '所有 rank 做一次 all-reduce，每張卡都拿到完整的 Z。<code>CudaCommunicator.all_reduce</code> 依 tensor 大小與硬體挑後端，例如 custom AR、FlashInfer AR、NCCL symm-mem、PyNCCL；啟動 log 會列出實際啟用的後端。',
        milliseconds: 3200,
        do(stage) {
          stage.highlight([]);
          for (const rank of rows) { stage.on(['arrowRowWeight' + rank, 'arrowPartialSum' + rank], false); stage.on('arrowBus' + rank); stage.show('partialSumChip' + rank); stage.move('partialSumChip' + rank, [[BUS, CENTER_Y(rank)], [BUS, MIDDLE_Y]], 1000); }
          stage.on('bus'); stage.flow('bus', 2600);
          stage.after(1050, () => { stage.hide(rows.map(rank => 'partialSumChip' + rank)); stage.show('sum'); });
          stage.after(1750, () => {
            stage.hide('sum');
            for (const rank of rows) { stage.show('fullOutputChip' + rank); stage.move('fullOutputChip' + rank, [[BUS, CENTER_Y(rank)], [702, CENTER_Y(rank)]], 900); stage.on('arrowFullOutput' + rank); }
          });
          stage.after(2700, () => { for (const rank of rows) { stage.hide('fullOutputChip' + rank); stage.paint('fullOutput' + rank, 'solid', 'cobalt'); } });
        }
      },
      {
        title: '每層兩次 all-reduce', description: 'attention 結束（o_proj 之後）一次、MLP 結束（down 之後）一次。custom AR 只支援 2／4／6／8／16 卡，超過 2 卡需要 NVLink 全互連；<code>--disable-custom-all-reduce</code> 可關閉。',
        do(stage) { stage.on(['bus', ...rows.map(rank => 'arrowBus' + rank), ...rows.map(rank => 'arrowFullOutput' + rank)], false); stage.highlight(['operation3', 'operation8']); stage.ping(['operation3', 'operation8'], 'warning'); }
      },
      {
        title: 'AR + RMSNorm 融成一個 kernel', description: '預設的 <code>-O2</code> 下，TP > 1 且為 Hopper／Blackwell 加 FlashInfer（或 ROCm AITER）時，all-reduce 會和後面的 residual add、RMSNorm 融成一個 kernel，少一次 kernel 啟動與記憶體往返。',
        milliseconds: 2600,
        do(stage) {
          stage.highlight([]);
          stage.move('operation4', [[SEQUENCE_X(3), 360]], 700); stage.hide('operation4');
          stage.after(720, () => { stage.label('operation3', 'AR +\nRMSNorm'); stage.paint('operation3', 'tint', 'success'); stage.shift(['operation5', 'operation6', 'operation7', 'operation8', 'operation9'], -77, 0); });
          stage.after(1600, () => { stage.move('operation9', [[SEQUENCE_X(7), 360]], 700); stage.hide('operation9'); });
          stage.after(2320, () => { stage.label('operation8', 'AR +\nRMSNorm'); stage.paint('operation8', 'tint', 'success'); });
        }
      }
    ]
  });
}
