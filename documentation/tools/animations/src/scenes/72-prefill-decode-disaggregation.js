{
  const PX = i => 24 + i * 44, DX = i => 424 + i * 44, BY = 252;
  const R5 = [0, 1, 2, 3, 4];
  const pb = R5.map(i => 'pb' + i), db = R5.map(i => 'db' + i);
  const CLI = [79, 41], PROXY = [400, 41], PTOP = [195, 106], DTOP = [605, 106];
  VA.add({
    ch: 'ch-kv', id: 'pd', h: 410,
    title: 'PD 分離：NIXL 把 KV 從 P 拉到 D',
    lead: 'Prefill 與 decode 拆到不同 instance，各自調校 TP／EP 與 batch 大小，KV 由 NixlConnector 以 RDMA 從 P 搬到 D。文件仍標示 experimental，並明說它不會提升 throughput。',
    alt: 'Proxy 先把請求送到 P 做 prefill，再把 P 回傳的 kv_transfer_params 轉給 D；D 以 NIXL READ 從 P 的 GPU 拉 KV，讀完通知 P 釋放，接著開始 decode',
    ver: [['NixlConnector', 'v0.9.0'], ['P、D 使用不同 TP', 'v0.9.1'], ['lease 取代固定 timeout', 'v0.22.0'], ['push 模式', 'v0.24.0']],
    build(S) {
      S.box('cli', 24, 18, 110, 46, 'Client', { v: 'g' });
      S.arrow('a_cp', [[134, 41], [298, 41]], { label: 'HTTP', at: [216, 30] });
      S.box('proxy', 300, 14, 200, 54, 'Proxy／router\nvLLM 未內建', { size: 12.5 });
      S.zone('zP', 10, 96, 380, 300, 'Prefill instance（P）', 'zB', { lx: 368, ly: 284, anchor: 'end' });
      S.zone('zD', 410, 96, 380, 300, 'Decode instance（D）', 'zC', { lx: 368, ly: 284, anchor: 'end' });
      S.arrow('pxP', [[350, 68], [350, 80], [195, 80], [195, 95]]);
      S.arrow('pxD', [[450, 68], [450, 80], [605, 80], [605, 95]]);
      S.box('pS', 24, 126, 160, 44, 'Scheduler');
      S.box('pC', 200, 126, 176, 44, 'NixlConnector', { v: 't', c: 'cob' });
      S.box('dS', 424, 126, 160, 44, 'Scheduler');
      S.box('dC', 600, 126, 176, 44, 'NixlConnector', { v: 't', c: 'cob' });
      S.text('pst', 24, 192, 'R：尚未到達', { size: 12, cls: 't-b' });
      S.text('dst', 424, 192, 'R：尚未到達', { size: 12, cls: 't-b' });
      S.arrow('hb', [[688, 172], [688, 214], [288, 214], [288, 174]], { cls: 'dash', label: 'lease 心跳（每 lease／6）', at: [488, 214], op: 0 });
      S.text('pkl', 24, 238, 'GPU KV cache', { size: 12, cls: 't-mute' });
      S.text('dkl', 424, 238, 'GPU KV cache', { size: 12, cls: 't-mute' });
      for (let i = 0; i < 8; i++) {
        S.box('pb' + i, PX(i), BY, 38, 34, '', i === 5 || i === 6 ? { v: 's', c: 'r2', rx: 4 } : { rx: 4 });
        S.box('db' + i, DX(i), BY, 38, 34, '', i === 5 || i === 6 ? { v: 's', c: 'r3', rx: 4 } : { rx: 4 });
      }
      S.arrow('nixl', [[372, 269], [422, 269]], { label: 'NIXL READ（RDMA）', at: [400, 312] });
      S.text('legend', 24, 350, '格子是 KV block；橘色、青色是其他請求', { size: 12, cls: 't-mute' });
      S.chip('q', ...CLI, 'do_remote_decode', { op: 0 });
      R5.forEach(i => S.chip('x' + i, PX(i) + 19, BY + 17, '', { op: 0, c: 'r1', w: 22, h: 22 }));
      S.chip('tk', DTOP[0], DTOP[1], 'token', { op: 0, c: 'ok' });
    },
    steps: [
      { t: 'P、D 兩個 instance 與一個 proxy', d: '兩邊都是完整的 vLLM instance，都設定 NixlConnector。vLLM 沒有內建 PD router（Python 與 Rust frontend 都沒有），要用 <code>examples/disaggregated/</code> 的 proxy 或外部 router 串起兩邊。' },
      {
        t: '先送 P：只做 prefill', d: 'Proxy 把請求送到 P，帶上 <code>kv_transfer_params={"do_remote_decode": true}</code> 與 <code>max_tokens=1</code>。',
        ms: 1800,
        do(S) { S.hl(['pS']); S.show('q'); S.on(['a_cp', 'pxP']); S.move('q', [PROXY, [350, 80], [195, 80], PTOP], 1500); }
      },
      {
        t: 'P 算完 prompt，block 先不放', d: 'P 照常 prefill，把 KV 寫進自己的 block；<code>request_finished</code> 延後釋放這些 block，回傳 block id、host／port、<code>tp_size</code> 與 lease 期限。',
        ms: 1900,
        do(S) {
          S.on(['a_cp'], false); R5.forEach(i => S.after(i * 180, () => S.paint(pb[i], 's', 'r1')));
          S.label('pst', 'R：prefill 完成，block 保留'); S.hl(['pC']);
          S.after(950, () => { S.label('q', 'block ids＋lease'); S.move('q', [[195, 80], [350, 80], [400, 82]], 1100); });
        }
      },
      {
        t: '轉給 D', d: 'Proxy 把 P 回傳的 <code>kv_transfer_params</code>（含 <code>do_remote_prefill</code>）連同原請求送到 D。',
        ms: 1600,
        do(S) { S.on('pxP', false); S.on('pxD'); S.hl(['dS']); S.label('q', 'do_remote_prefill'); S.move('q', [[450, 80], [605, 80], DTOP], 1300); }
      },
      {
        t: 'D 把整段 prompt 當外部命中', d: 'D 的 <code>get_num_new_matched_tokens</code> 回傳「prompt 長度 − 本地命中」並標記為非同步；配好 block 後，請求進入 <code>WAITING_FOR_REMOTE_KVS</code>，不佔 batch。',
        do(S) { S.on('pxD', false); S.hide('q'); S.paint(db, 't', 'warn'); S.label('dst', 'R：WAITING_FOR_REMOTE_KVS'); }
      },
      {
        t: 'NIXL READ 直接拉 KV', d: 'D 的 <code>start_load_kv</code> 發出 NIXL READ（預設 UCX backend），以 RDMA 從 P 的 GPU 記憶體讀進自己預留的 block。D 第一次遇到某個 P 時，會先在背景握手並驗證 compatibility hash。',
        ms: 2000,
        do(S) {
          S.hl(['pC', 'dC']); S.on('nixl'); S.flow('nixl');
          R5.forEach(i => { S.show('x' + i); S.move('x' + i, [[PX(i) + 19, BY - 12], [DX(i) + 19, BY - 12], [DX(i) + 19, BY + 17]], 1200, i * 150); });
          S.after(1200 + 4 * 150 + 60, () => { S.hide(R5.map(i => 'x' + i)); S.paint(db, 's', 'r1'); });
        }
      },
      {
        t: '讀完通知 P 釋放', d: '讀完後 D 送出 notification，P 收到 <code>finished_sending</code> 才釋放 block。lease（v0.22.0）預設 30 秒，D 每 lease／6 送一次心跳續約，逾期 P 會自行回收。',
        do(S) { S.on('nixl', false); S.hl(['pC', 'dC']); S.show('hb'); S.on('hb'); S.v(pb, 'n'); S.label('pst', 'R：finished_sending，block 已釋放'); }
      },
      {
        t: 'D 重算最後一個 token，開始 decode', d: 'D 收到 <code>finished_recving</code> 後把這些 block 納入 prefix cache，<code>num_computed_tokens</code> 設為 prompt 長度 − 1，重算最後一個 token 以便取樣，接著進入 decode。',
        ms: 1900,
        do(S) {
          S.on('hb', false); S.hl(['dS', 'db4']); S.label('dst', 'R：RUNNING（decode）');
          S.show('tk'); S.on(['pxD', 'a_cp']); S.move('tk', [[605, 80], [450, 80], PROXY, [134, 41], CLI], 1500);
          S.after(1550, () => S.hide('tk'));
        }
      },
      {
        t: 'Push 模式與異質部署', d: 'Push 模式（v0.24.0，<code>NixlPushConnector</code> 或 <code>transfer_mode:"push"</code>）由 proxy 同時送 P 與 D，D 先登記預留的 block，P 算完主動 WRITE 過去。P、D 的 TP 可以不同（v0.9.1），D 依 TP 比例讀取對應的 KV head 切片。',
        do(S) { S.on(['pxD', 'a_cp'], false); S.hl(['pC']); S.label('nixl_l', 'push 模式：P 主動 WRITE'); S.on('nixl'); }
      }
    ]
  });
}
