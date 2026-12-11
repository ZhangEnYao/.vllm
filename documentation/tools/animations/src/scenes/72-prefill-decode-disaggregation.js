{
  const PREFILL_BLOCK_X = column => 24 + column * 44, DECODE_BLOCK_X = column => 424 + column * 44, BLOCK_Y = 252;
  const REQUEST_BLOCKS = [0, 1, 2, 3, 4];
  const prefillBlocks = REQUEST_BLOCKS.map(column => 'prefillBlock' + column), decodeBlocks = REQUEST_BLOCKS.map(column => 'decodeBlock' + column);
  const CLIENT = [79, 41], PROXY = [400, 41], PREFILL_TOP = [195, 106], DECODE_TOP = [605, 106];
  Animations.add({
    chapter: 'chapter-key-value-connector', id: 'prefill-decode-disaggregation', height: 410,
    title: 'PD 分離：NIXL 把 KV 從 P 拉到 D',
    lead: 'Prefill 與 decode 拆到不同 instance，各自調校 TP／EP 與 batch 大小，KV 由 NixlConnector 以 RDMA 從 P 搬到 D。文件仍標示 experimental，並明說它不會提升 throughput。',
    alternativeText: 'Proxy 先把請求送到 P 做 prefill，再把 P 回傳的 kv_transfer_params 轉給 D；D 以 NIXL READ 從 P 的 GPU 拉 KV，讀完通知 P 釋放，接著開始 decode',
    versions: [['NixlConnector', 'v0.9.0'], ['P、D 使用不同 TP', 'v0.9.1'], ['lease 取代固定 timeout', 'v0.22.0'], ['push 模式', 'v0.24.0']],
    build(stage) {
      stage.box('client', 24, 18, 110, 46, 'Client', { variant: 'ghost' });
      stage.arrow('arrowClientProxy', [[134, 41], [298, 41]], { label: 'HTTP', at: [216, 30] });
      stage.box('proxy', 300, 14, 200, 54, 'Proxy／router\nvLLM 未內建', { size: 12.5 });
      stage.zone('zonePrefill', 10, 96, 380, 300, 'Prefill instance（P）', 'zone-orange', { labelX: 368, labelY: 284, anchor: 'end' });
      stage.zone('zoneDecode', 410, 96, 380, 300, 'Decode instance（D）', 'zone-green', { labelX: 368, labelY: 284, anchor: 'end' });
      stage.arrow('arrowProxyPrefill', [[350, 68], [350, 80], [195, 80], [195, 95]]);
      stage.arrow('arrowProxyDecode', [[450, 68], [450, 80], [605, 80], [605, 95]]);
      stage.box('prefillScheduler', 24, 126, 160, 44, 'Scheduler');
      stage.box('prefillConnector', 200, 126, 176, 44, 'NixlConnector', { variant: 'tint', color: 'cobalt' });
      stage.box('decodeScheduler', 424, 126, 160, 44, 'Scheduler');
      stage.box('decodeConnector', 600, 126, 176, 44, 'NixlConnector', { variant: 'tint', color: 'cobalt' });
      stage.text('prefillStatus', 24, 192, 'R：尚未到達', { size: 12, className: 'text-bold' });
      stage.text('decodeStatus', 424, 192, 'R：尚未到達', { size: 12, className: 'text-bold' });
      stage.arrow('heartbeat', [[688, 172], [688, 214], [288, 214], [288, 174]], { className: 'dashed', label: 'lease 心跳（每 lease／6）', at: [488, 214], opacity: 0 });
      stage.text('prefillCacheLabel', 24, 238, 'GPU KV cache', { size: 12, className: 'text-muted' });
      stage.text('decodeCacheLabel', 424, 238, 'GPU KV cache', { size: 12, className: 'text-muted' });
      for (let column = 0; column < 8; column++) {
        stage.box('prefillBlock' + column, PREFILL_BLOCK_X(column), BLOCK_Y, 38, 34, '', column === 5 || column === 6 ? { variant: 'solid', color: 'series-2', rx: 4 } : { rx: 4 });
        stage.box('decodeBlock' + column, DECODE_BLOCK_X(column), BLOCK_Y, 38, 34, '', column === 5 || column === 6 ? { variant: 'solid', color: 'series-3', rx: 4 } : { rx: 4 });
      }
      stage.arrow('nixl', [[372, 269], [422, 269]], { label: 'NIXL READ（RDMA）', at: [400, 312] });
      stage.text('legend', 24, 350, '格子是 KV block；橘色、青色是其他請求', { size: 12, className: 'text-muted' });
      stage.chip('request', ...CLIENT, 'do_remote_decode', { opacity: 0 });
      REQUEST_BLOCKS.forEach(column => stage.chip('transferChip' + column, PREFILL_BLOCK_X(column) + 19, BLOCK_Y + 17, '', { opacity: 0, color: 'series-1', width: 22, height: 22 }));
      stage.chip('token', DECODE_TOP[0], DECODE_TOP[1], 'token', { opacity: 0, color: 'success' });
    },
    steps: [
      { title: 'P、D 兩個 instance 與一個 proxy', description: '兩邊都是完整的 vLLM instance，都設定 NixlConnector。vLLM 沒有內建 PD router（Python 與 Rust frontend 都沒有），要用 <code>examples/disaggregated/</code> 的 proxy 或外部 router 串起兩邊。' },
      {
        title: '先送 P：只做 prefill', description: 'Proxy 把請求送到 P，帶上 <code>kv_transfer_params={"do_remote_decode": true}</code> 與 <code>max_tokens=1</code>。',
        milliseconds: 1800,
        do(stage) { stage.highlight(['prefillScheduler']); stage.show('request'); stage.on(['arrowClientProxy', 'arrowProxyPrefill']); stage.move('request', [PROXY, [350, 80], [195, 80], PREFILL_TOP], 1500); }
      },
      {
        title: 'P 算完 prompt，block 先不放', description: 'P 照常 prefill，把 KV 寫進自己的 block；<code>request_finished</code> 延後釋放這些 block，回傳 block id、host／port、<code>tp_size</code> 與 lease 期限。',
        milliseconds: 1900,
        do(stage) {
          stage.on(['arrowClientProxy'], false); REQUEST_BLOCKS.forEach(column => stage.after(column * 180, () => stage.paint(prefillBlocks[column], 'solid', 'series-1')));
          stage.label('prefillStatus', 'R：prefill 完成，block 保留'); stage.highlight(['prefillConnector']);
          stage.after(950, () => { stage.label('request', 'block ids＋lease'); stage.move('request', [[195, 80], [350, 80], [400, 82]], 1100); });
        }
      },
      {
        title: '轉給 D', description: 'Proxy 把 P 回傳的 <code>kv_transfer_params</code>（含 <code>do_remote_prefill</code>）連同原請求送到 D。',
        milliseconds: 1600,
        do(stage) { stage.on('arrowProxyPrefill', false); stage.on('arrowProxyDecode'); stage.highlight(['decodeScheduler']); stage.label('request', 'do_remote_prefill'); stage.move('request', [[450, 80], [605, 80], DECODE_TOP], 1300); }
      },
      {
        title: 'D 把整段 prompt 當外部命中', description: 'D 的 <code>get_num_new_matched_tokens</code> 回傳「prompt 長度 − 本地命中」並標記為非同步；配好 block 後，請求進入 <code>WAITING_FOR_REMOTE_KVS</code>，不佔 batch。',
        do(stage) { stage.on('arrowProxyDecode', false); stage.hide('request'); stage.paint(decodeBlocks, 'tint', 'warning'); stage.label('decodeStatus', 'R：WAITING_FOR_REMOTE_KVS'); }
      },
      {
        title: 'NIXL READ 直接拉 KV', description: 'D 的 <code>start_load_kv</code> 發出 NIXL READ（預設 UCX backend），以 RDMA 從 P 的 GPU 記憶體讀進自己預留的 block。D 第一次遇到某個 P 時，會先在背景握手並驗證 compatibility hash。',
        milliseconds: 2000,
        do(stage) {
          stage.highlight(['prefillConnector', 'decodeConnector']); stage.on('nixl'); stage.flow('nixl');
          REQUEST_BLOCKS.forEach(column => { stage.show('transferChip' + column); stage.move('transferChip' + column, [[PREFILL_BLOCK_X(column) + 19, BLOCK_Y - 12], [DECODE_BLOCK_X(column) + 19, BLOCK_Y - 12], [DECODE_BLOCK_X(column) + 19, BLOCK_Y + 17]], 1200, column * 150); });
          stage.after(1200 + 4 * 150 + 60, () => { stage.hide(REQUEST_BLOCKS.map(column => 'transferChip' + column)); stage.paint(decodeBlocks, 'solid', 'series-1'); });
        }
      },
      {
        title: '讀完通知 P 釋放', description: '讀完後 D 送出 notification，P 收到 <code>finished_sending</code> 才釋放 block。lease（v0.22.0）預設 30 秒，D 每 lease／6 送一次心跳續約，逾期 P 會自行回收。',
        do(stage) { stage.on('nixl', false); stage.highlight(['prefillConnector', 'decodeConnector']); stage.show('heartbeat'); stage.on('heartbeat'); stage.variant(prefillBlocks, 'neutral'); stage.label('prefillStatus', 'R：finished_sending，block 已釋放'); }
      },
      {
        title: 'D 重算最後一個 token，開始 decode', description: 'D 收到 <code>finished_recving</code> 後把這些 block 納入 prefix cache，<code>num_computed_tokens</code> 設為 prompt 長度 − 1，重算最後一個 token 以便取樣，接著進入 decode。',
        milliseconds: 1900,
        do(stage) {
          stage.on('heartbeat', false); stage.highlight(['decodeScheduler', 'decodeBlock4']); stage.label('decodeStatus', 'R：RUNNING（decode）');
          stage.show('token'); stage.on(['arrowProxyDecode', 'arrowClientProxy']); stage.move('token', [[605, 80], [450, 80], PROXY, [134, 41], CLIENT], 1500);
          stage.after(1550, () => stage.hide('token'));
        }
      },
      {
        title: 'Push 模式與異質部署', description: 'Push 模式（v0.24.0，<code>NixlPushConnector</code> 或 <code>transfer_mode:"push"</code>）由 proxy 同時送 P 與 D，D 先登記預留的 block，P 算完主動 WRITE 過去。P、D 的 TP 可以不同（v0.9.1），D 依 TP 比例讀取對應的 KV head 切片。',
        do(stage) { stage.on(['arrowProxyDecode', 'arrowClientProxy'], false); stage.highlight(['prefillConnector']); stage.label('nixlLabel', 'push 模式：P 主動 WRITE'); stage.on('nixl'); }
      }
    ]
  });
}
