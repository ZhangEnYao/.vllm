{
  // GPU allocations by tag: [id, x, width, label, colour]
  const SEG = [['w', 30, 250, 'weights', 'cob'], ['r', 280, 70, 'runtime', 'r3'], ['k', 350, 290, 'kv_cache', 'r2'], ['s', 640, 70, 'workspace', 'r4']];
  const G = k => 'g' + k, O = k => 'o' + k;
  const cmd = (S, s) => S.label('cmd', s);
  VA.add({
    ch: 'ch-startup', id: 'sleep', h: 432,
    title: 'Sleep mode：不重啟就讓出 GPU 記憶體',
    lead: '開啟 <code>--enable-sleep-mode</code> 後，worker 的每筆 GPU 配置都帶著 tag。Sleep 時依 tag 決定備份到 CPU 或直接丟棄，醒來時在原本的虛擬位址重新 map，所以 tensor 指標與 CUDA graph 都不必重建。',
    alt: 'GPU 記憶體依 weights、runtime、kv_cache、workspace 分段；sleep 時前兩者拷到 pinned CPU、後兩者丟棄，wake_up 時在原位址重新 map；level 2 只丟參數，醒來後由 trainer 寫入新權重',
    ver: [['--enable-sleep-mode', 'v0.7.0', '，HTTP 與 V1 v0.7.3'], ['依 tag 分段喚醒', 'v0.8.3'], ['Level 0', 'v0.17.0'], ['--enable-nccl-comm-suspend', 'v0.30.0'], ['--sleep-mode-offload-cudagraph', 'v0.32.0'], ['Level 2 其餘狀態照常備份', 'v0.34.0']],
    build(S) {
      S.zone('zg', 10, 10, 780, 180, 'GPU 記憶體（CuMemAllocator 依 tag 管理）', 'zC');
      S.text('cmd', 778, 26, '', { anchor: 'end', size: 12.5, cls: 't-k', c: 'cob' });
      SEG.forEach(([k, x, w]) => S.box(O(k), x, 60, w, 64, '', { v: 'g' }));
      SEG.forEach(([k, x, w, l, c]) => S.box(G(k), x, 60, w, 64, l, { v: 's', c, size: 12.5 }));
      S.box('gf', 710, 60, 60, 64, '空閒', { v: 'g', size: 12 });
      S.box('other', 30, 60, 740, 64, '訓練或另一個模型正在用這段 GPU 記憶體', { v: 't', c: 'grey', op: 0, size: 13 });
      S.text('freeT', 400, 150, '實體記憶體交還 driver（文件：可釋放九成以上），虛線是仍保留的虛擬位址', { size: 12.5, anchor: 'middle', op: 0 });
      S.zone('zc', 10, 206, 780, 110, 'pinned CPU 記憶體', 'zB');
      S.box('ct', 30, 238, 740, 56, '', { v: 'g' });
      S.box('cw', 30, 238, 250, 56, 'weights 備份', { v: 's', c: 'cob', op: 0, size: 12.5 });
      S.box('cr', 280, 238, 70, 56, 'runtime', { v: 's', c: 'r3', op: 0, size: 12 });
      S.zone('zx', 10, 332, 780, 92, '控制面', 'zA');
      S.box('api', 24, 356, 210, 52, 'POST /sleep、/wake_up\n需 VLLM_SERVER_DEV_MODE=1', { size: 12 });
      S.arrow('a_api', [[234, 382], [248, 382]]);
      S.box('eng', 250, 356, 170, 52, 'EngineCore\n排程中', { size: 12 });
      S.box('trn', 560, 356, 210, 52, 'Trainer／checkpoint\nreload_weights', { size: 12, op: 0.35 });
      S.chip('mw', 155, 92, 'weights', { op: 0 });
      S.chip('mr', 315, 92, 'runtime', { op: 0, c: 'r3' });
      S.chip('nw', 665, 356, '新權重', { op: 0 });
    },
    steps: [
      { t: '醒著：每筆配置都有 tag', d: 'Worker 以 <code>CuMemAllocator</code>（CUDA VMM 實作的 PyTorch pluggable allocator）配置記憶體，每筆標上 weights、kv_cache、runtime、workspace 等 tag。' },
      {
        t: 'Sleep level 1：先暫停，再備份', d: '<code>POST /sleep</code> 經 <code>EngineCore.sleep</code> 先暫停排程（mode 可選 abort、wait、keep），再把 weights 與 runtime 狀態拷到 pinned CPU，所以 CPU RAM 要夠大。',
        do(S) {
          cmd(S, 'sleep(level=1)'); S.label('eng', 'EngineCore\n暫停排程'); S.hl(['api', 'eng']);
          S.show(['mw', 'mr']); S.move('mw', [[155, 266]], 1000); S.move('mr', [[315, 266]], 1000, 150);
          S.after(1200, () => { S.hide(['mw', 'mr']); S.show(['cw', 'cr']); });
        }
      },
      {
        t: 'KV cache 與 workspace 直接丟棄', d: 'KV cache 與 workspace 不備份。所有實體記憶體交還 driver，但虛擬位址保留著，這是醒來後指標不變的關鍵。',
        do(S) { S.hl([]); S.paint([G('k'), G('s')], 's', 'hot'); S.after(700, () => { S.hide([G('w'), G('r'), G('k'), G('s')]); S.show('freeT'); }); }
      },
      {
        t: 'GPU 讓給其他工作', d: '例如 RLHF 的訓練步驟，或輪替上線的另一個模型；vLLM server 不必停掉。',
        do(S) { S.show('other'); }
      },
      {
        t: 'wake_up：在原位址重新 map', d: '<code>wake_up</code> 在保留的虛擬位址重新配置實體記憶體、拷回備份，tensor 指標與 CUDA graph 都不必重建；KV cache 醒來時是空的，排程恢復。',
        ms: 1800,
        do(S) {
          cmd(S, 'wake_up()'); S.hide(['other', 'freeT']);
          S.show(['mw', 'mr']); S.hide(['cw', 'cr']); S.move('mw', [[155, 92]], 1000); S.move('mr', [[315, 92]], 1000, 150);
          S.after(1150, () => {
            S.hide(['mw', 'mr']); S.show([G('w'), G('r'), G('k'), G('s')]);
            S.paint(G('k'), 't', 'r2'); S.paint(G('s'), 't', 'r4'); S.label('eng', 'EngineCore\n排程中');
          });
        }
      },
      {
        t: 'Sleep level 2：只丟要被覆寫的參數', d: 'Level 2 不備份接下來會被重寫的參數，省下 CPU RAM，適合緊接著更新權重的 RL 流程；v0.34.0 起其餘狀態照常備份。',
        ms: 1800,
        do(S) {
          cmd(S, 'sleep(level=2)'); S.label('eng', 'EngineCore\n暫停排程'); S.show('trn');
          S.show('mr'); S.move('mr', [[315, 266]], 1000);
          S.paint([G('w'), G('k'), G('s')], 's', 'hot');
          S.after(1150, () => { S.hide(['mr', G('w'), G('r'), G('k'), G('s')]); S.show(['cr', 'freeT']); });
        }
      },
      {
        t: '先喚醒 weights，寫入新權重', d: '<code>wake_up(tags=["weights"])</code> 只 map 權重與其他非延後的 tag（runtime 從 CPU 拷回），KV cache 先不配置；再用 <code>collective_rpc("reload_weights")</code> 或 weight transfer 寫入新權重，峰值記憶體較低。',
        ms: 2200,
        do(S) {
          cmd(S, 'wake_up(tags=["weights"])'); S.hide('freeT');
          S.paint(G('w'), 't', 'cob'); S.paint(G('s'), 't', 'r4'); S.show([G('w'), G('s')]);
          S.show('mr'); S.hide('cr'); S.move('mr', [[315, 92]], 900); S.after(950, () => { S.hide('mr'); S.show(G('r')); });
          S.show('nw'); S.move('nw', [[665, 330], [155, 150], [155, 92]], 1300, 600);
          S.after(2000, () => { S.hide('nw'); S.paint(G('w'), 's', 'cob'); S.ping(G('w')); });
        }
      },
      {
        t: '再喚醒 kv_cache，恢復服務', d: '<code>wake_up(tags=["kv_cache"])</code> 配回 KV cache（內容是空的），排程恢復。若有設定 KV connector，它也必須支援 sleep。',
        do(S) { cmd(S, 'wake_up(tags=["kv_cache"])'); S.paint(G('k'), 't', 'r2'); S.show(G('k')); S.ping(G('k')); S.label('eng', 'EngineCore\n排程中'); S.show('trn', 0.35); }
      }
    ]
  });
}
