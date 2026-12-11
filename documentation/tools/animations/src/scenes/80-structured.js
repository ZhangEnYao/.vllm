{
  // a tiny vocabulary slice and three rounds of (illustrative) logits
  const TK = ['{', '}', '"name"', ':', '"', 'Ada', 'hi', '42', ',', 'EOS'];
  const L1 = [0.35, 0.9, 0.3, 0.25, 0.55, 0.7, 0.5, 0.2, 0.4, 0.6];
  const L2 = [0.2, 0.75, 0.15, 0.3, 0.85, 0.35, 0.25, 0.1, 0.5, 0.45];
  const L3 = [0.3, 0.8, 0.2, 0.25, 0.4, 0.3, 0.2, 0.15, 0.6, 0.5];
  const M_STR = [4, 5, 6, 7], M_CLOSE = [1];
  const BX = i => 24 + i * 75, BB = 362, BH = 88;
  const MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace';
  const OUTX = 64, CW = 8.4;
  function vbar(S, i, f) {
    const g = S.group('lb' + i, BX(i) + 13, BB - BH);
    const r = VA.mk('rect', { width: 40, height: BH, rx: 3 }, g);
    Object.assign(r.style, { transformBox: 'fill-box', transformOrigin: '50% 100%', transform: `scaleY(${f})`, transition: 'transform .8s cubic-bezier(.45,0,.2,1), fill .4s', fill: 'var(--grey)' });
    g.fl = r;
  }
  function bars(S, L, mask, win) {
    L.forEach((f, i) => {
      const ok = !mask || mask.includes(i), r = S.el['lb' + i].fl;
      r.style.transform = `scaleY(${ok ? f : 0})`;
      r.style.fill = i === win ? 'var(--cob)' : 'var(--grey)';
      S.show('inf' + i, !ok);
    });
  }
  const mask = (S, m) => TK.forEach((_, i) => S.paint('tk' + i, 't', m.includes(i) ? 'ok' : 'hot'));
  function emit(S, id, i, text) {
    S.show(id);
    S.move(id, [[BX(i) + 33, 330], [OUTX + text.length * CW, 252]], 1000);
    S.after(1050, () => { S.hide(id); S.label('out', text); });
  }
  VA.add({
    ch: 'ch-so', id: 'structured', h: 430,
    title: 'Grammar bitmask：每一步只放行合法的 token',
    lead: '以 JSON schema <code>{"name": string}</code> 為例，看 grammar 在哪個行程編譯、bitmask 何時計算、在哪裡套用，以及取樣結果怎麼推進狀態機。圖下方是一小段 vocabulary，logits 為示意。',
    alt: 'API server 改寫請求、EngineCore 編譯 grammar 並與 forward 平行計算 bitmask、GPU worker 把不合法 token 的 logits 設成負無限大後取樣',
    ver: [['xgrammar（V1）', 'v0.8.0'], ['guidance', 'v0.8.2'], ['outlines（V1）', 'v0.10.0'], ['spec decode + grammar', 'v0.9.0'], ['reasoning 結束才約束', 'v0.9.0']],
    build(S) {
      S.zone('zA', 10, 10, 240, 190, 'API server', 'zA');
      S.zone('zB', 260, 10, 270, 190, 'EngineCore', 'zB');
      S.zone('zC', 540, 10, 250, 190, 'GPU worker', 'zC');
      S.box('api_rf', 30, 40, 200, 50, 'response_format\nJSON schema', { size: 13 });
      S.arrow('a_api', [[130, 90], [130, 118]]);
      S.box('api_sp', 30, 120, 200, 50, 'StructuredOutputsParams', { size: 12.5 });
      S.arrow('a_toec', [[230, 145], [255, 145], [255, 65], [278, 65]]);
      S.box('ec_comp', 280, 40, 230, 50, 'grammar_init\n編譯（thread pool）', { size: 12.5 });
      S.arrow('a_cm', [[395, 90], [395, 118]]);
      S.box('ec_mask', 280, 120, 230, 50, 'get_grammar_bitmask\nCPU 與 forward 平行', { size: 12.5 });
      S.box('gw_fwd', 560, 40, 210, 50, 'forward', { size: 13 });
      S.arrow('a_fa', [[665, 90], [665, 118]]);
      S.box('gw_apply', 560, 120, 210, 50, '套 bitmask（Triton）\nlogits → −inf', { size: 12.5 });
      S.arrow('a_ma', [[510, 145], [558, 145]]);
      S.arrow('a_back', [[665, 170], [665, 188], [395, 188], [395, 172]], { label: 'accept_tokens', at: [530, 188] });
      S.text('outl', 24, 232, '輸出', { size: 13, cls: 't-b' });
      S.text('out', OUTX, 232, '（尚未開始）', { size: 14 });
      S.el.out.txt.style.fontFamily = MONO;
      S.text('fsm', 776, 232, 'FSM：—', { anchor: 'end', size: 13, cls: 't-b' });
      S.text('st', 24, 256, '', { size: 12, cls: 't-mute' });
      TK.forEach((t, i) => {
        vbar(S, i, L1[i]);
        S.text('inf' + i, BX(i) + 33, 350, '−inf', { anchor: 'middle', size: 12, c: 'hot', op: 0 });
        S.box('tk' + i, BX(i), 368, 66, 30, t, { size: 13 });
        S.el['tk' + i].txt.style.fontFamily = MONO;
      });
      S.text('vl', 24, 414, 'vocabulary 的一小段與模型給的 logits（示意）', { size: 12, cls: 't-mute' });
      S.chip('sch', 130, 90, 'schema', { op: 0 });
      S.chip('bmk', 548, 145, 'bitmask', { op: 0 });
      S.chip('acc', 665, 170, 'Ada', { op: 0 });
      [['p1', 5], ['p2', 4], ['p3', 1]].forEach(([id, i]) => { S.chip(id, BX(i) + 33, 383, TK[i], { op: 0 }); S.el[id].txt.style.fontFamily = MONO; });
    },
    steps: [
      { t: '一個要求 JSON 的請求', d: '請求帶 <code>response_format</code>（JSON schema）。結構化輸出的工作分在三個行程：API server 改寫參數、EngineCore 編譯 grammar 與算 bitmask、worker 套用 bitmask。' },
      {
        t: 'API server 改寫成約束參數', d: 'Renderer tokenize 後，<code>Parser.adjust_request</code> 把 <code>tool_choice</code>、<code>response_format</code> 改寫成 <code>StructuredOutputsParams</code>；<code>SamplingParams</code> 驗證並決定 backend（預設 <code>auto</code>：先試 xgrammar，不支援再改 guidance）。',
        do(S) { S.show('sch'); S.hl(['api_rf', 'api_sp']); S.on('a_api'); S.move('sch', [[130, 170]], 900); }
      },
      {
        t: 'EngineCore 編譯 grammar，請求先等', d: '<code>StructuredOutputManager.grammar_init</code> 把編譯丟進 thread pool。編好之前，請求停在 <code>WAITING_FOR_STRUCTURED_OUTPUT_GRAMMAR</code>，不佔 batch。',
        ms: 2000,
        do(S) {
          S.on('a_api', false); S.on('a_toec'); S.hl(['ec_comp']);
          S.move('sch', [[240, 145], [255, 145], [255, 100], [395, 100]], 1100);
          S.label('st', '請求狀態：WAITING_FOR_STRUCTURED_OUTPUT_GRAMMAR');
          S.after(1600, () => { S.hide('sch'); S.label('st', '請求狀態：grammar 編好，進入排程'); });
        }
      },
      {
        t: 'Forward 與 bitmask 同時進行', d: '快轉到已輸出 <code>{"name": "</code> 的時候。每一步 forward 送出後，CPU 同時以 <code>Scheduler.get_grammar_bitmask</code> 算出哪些 token 合法（綠），再隨 <code>sample_tokens</code> 送到 worker。',
        ms: 1800,
        do(S) {
          S.on('a_toec', false); S.label('st', ''); S.label('out', '{"name": "'); S.label('fsm', 'FSM：字串值內');
          S.hl(['gw_fwd', 'ec_mask']); S.ping(['gw_fwd', 'ec_mask']); mask(S, M_STR);
          S.after(900, () => { S.show('bmk'); S.on('a_ma'); S.move('bmk', [[548, 145]], 300); });
        }
      },
      {
        t: 'Worker 把不合法的 logits 設成 −inf', d: 'MRV2 的 <code>StructuredOutputsWorker</code> 以 UVA 上傳 bitmask、Triton kernel 套用。模型原本最想輸出 <code>}</code>，但字串還沒結束，被遮掉後由 <code>Ada</code> 勝出。',
        do(S) { S.hide('bmk'); S.on('a_ma', false); S.hl(['gw_apply']); bars(S, L1, M_STR, 5); }
      },
      {
        t: '取樣後推進 grammar 狀態', d: '取樣結果回到 EngineCore 的 <code>update_from_output</code>，<code>accept_tokens</code> 把狀態機推進一格；下一步的 bitmask 依新狀態計算。',
        ms: 2000,
        do(S) {
          S.hl([]); emit(S, 'p1', 5, '{"name": "Ada');
          S.show('acc'); S.on('a_back'); S.move('acc', [[665, 188], [395, 188], [395, 172]], 1200);
          S.after(1300, () => { S.hide('acc'); S.hl(['ec_mask']); S.label('fsm', 'FSM：字串值內，可續寫或收尾'); });
        }
      },
      {
        t: '字串收尾', d: '下一步仍在字串內，合法集合不變；這次 <code>"</code> 分數最高，字串結束，狀態機進入「物件內」。',
        do(S) { S.on('a_back', false); S.hl(['gw_apply']); bars(S, L2, M_STR, 4); emit(S, 'p2', 4, '{"name": "Ada"'); S.after(1100, () => S.label('fsm', 'FSM：物件內，只剩 }')); }
      },
      {
        t: '只剩 } 合法', d: 'schema 只有一個欄位，新的 bitmask 只放行 <code>}</code>，其餘全部變成 −inf。輸出完成後，狀態機只允許 EOS。',
        do(S) { mask(S, M_CLOSE); bars(S, L3, M_CLOSE, 1); emit(S, 'p3', 1, '{"name": "Ada"}'); S.after(1100, () => S.label('fsm', 'FSM：完成，只允許 EOS')); }
      },
      {
        t: '與 reasoning、spec decode 的互動', d: '開 reasoning parser 時，engine 偵測到思考結束才開始套 mask（<code>enable_in_reasoning=True</code> 可連思考段一起約束）。有 draft token 時，每個請求配 1 + K 列 mask 逐一驗證，grammar 不接受的 draft 直接截掉。',
        do(S) { S.hl(['ec_mask']); S.label('ec_mask', 'get_grammar_bitmask\n每個請求 1 + K 列 mask'); S.label('st', 'reasoning：思考結束後才套 mask；spec decode：每個 draft 位置各一列 mask'); }
      }
    ]
  });
}
