{
  // a tiny vocabulary slice and three rounds of (illustrative) logits
  const TOKENS = ['{', '}', '"name"', ':', '"', 'Ada', 'hi', '42', ',', 'EOS'];
  const LOGITS_1 = [0.35, 0.9, 0.3, 0.25, 0.55, 0.7, 0.5, 0.2, 0.4, 0.6];
  const LOGITS_2 = [0.2, 0.75, 0.15, 0.3, 0.85, 0.35, 0.25, 0.1, 0.5, 0.45];
  const LOGITS_3 = [0.3, 0.8, 0.2, 0.25, 0.4, 0.3, 0.2, 0.15, 0.6, 0.5];
  const MASK_STRING = [4, 5, 6, 7], MASK_CLOSE = [1];
  const BOX_X = tokenIndex => 24 + tokenIndex * 75, BAR_BOTTOM = 362, BAR_HEIGHT = 88;
  const MONOSPACE_FONT = '"JetBrains Mono", ui-monospace, Consolas, monospace';
  const OUTPUT_X = 64, CHARACTER_WIDTH = 8.4;
  function verticalBar(stage, tokenIndex, fraction) {
    const group = stage.group('logitBar' + tokenIndex, BOX_X(tokenIndex) + 13, BAR_BOTTOM - BAR_HEIGHT);
    const rectangle = Animations.makeElement('rect', { width: 40, height: BAR_HEIGHT, rx: 3 }, group);
    Object.assign(rectangle.style, { transformBox: 'fill-box', transformOrigin: '50% 100%', transform: `scaleY(${fraction})`, transition: 'transform .8s cubic-bezier(.45,0,.2,1), fill .4s', fill: 'var(--grey)' });
    group.fillRectangle = rectangle;
  }
  function bars(stage, logits, mask, winner) {
    logits.forEach((fraction, tokenIndex) => {
      const allowed = !mask || mask.includes(tokenIndex), rectangle = stage.elements['logitBar' + tokenIndex].fillRectangle;
      rectangle.style.transform = `scaleY(${allowed ? fraction : 0})`;
      rectangle.style.fill = tokenIndex === winner ? 'var(--cobalt)' : 'var(--grey)';
      stage.show('negativeInfinity' + tokenIndex, !allowed);
    });
  }
  const mask = (stage, allowedIndices) => TOKENS.forEach((_, tokenIndex) => stage.paint('tokenBox' + tokenIndex, 'tint', allowedIndices.includes(tokenIndex) ? 'success' : 'hot'));
  function emit(stage, id, tokenIndex, text) {
    stage.show(id);
    stage.move(id, [[BOX_X(tokenIndex) + 33, 330], [OUTPUT_X + text.length * CHARACTER_WIDTH, 252]], 1000);
    stage.after(1050, () => { stage.hide(id); stage.label('output', text); });
  }
  Animations.add({
    chapter: 'chapter-structured-output', id: 'structured', height: 430,
    title: 'Grammar bitmask：每一步只放行合法的 token',
    lead: '以 JSON schema <code>{"name": string}</code> 為例，看 grammar 在哪個行程編譯、bitmask 何時計算、在哪裡套用，以及取樣結果怎麼推進狀態機。圖下方是一小段 vocabulary，logits 為示意。',
    alternativeText: 'API server 改寫請求、EngineCore 編譯 grammar 並與 forward 平行計算 bitmask、GPU worker 把不合法 token 的 logits 設成負無限大後取樣',
    versions: [['xgrammar（V1）', 'v0.8.0'], ['guidance', 'v0.8.2'], ['outlines（V1）', 'v0.10.0'], ['spec decode + grammar', 'v0.9.0'], ['reasoning 結束才約束', 'v0.9.0']],
    build(stage) {
      stage.zone('zoneApiServer', 10, 10, 240, 190, 'API server', 'zone-blue');
      stage.zone('zoneEngineCore', 260, 10, 270, 190, 'EngineCore', 'zone-orange');
      stage.zone('zoneGpuWorker', 540, 10, 250, 190, 'GPU worker', 'zone-green');
      stage.box('apiResponseFormat', 30, 40, 200, 50, 'response_format\nJSON schema', { size: 13 });
      stage.arrow('arrowApi', [[130, 90], [130, 118]]);
      stage.box('apiStructuredOutputsParameters', 30, 120, 200, 50, 'StructuredOutputsParams', { size: 12.5 });
      stage.arrow('arrowToEngineCore', [[230, 145], [255, 145], [255, 65], [278, 65]]);
      stage.box('engineCoreCompile', 280, 40, 230, 50, 'grammar_init\n編譯（thread pool）', { size: 12.5 });
      stage.arrow('arrowCompileMask', [[395, 90], [395, 118]]);
      stage.box('engineCoreMask', 280, 120, 230, 50, 'get_grammar_bitmask\nCPU 與 forward 平行', { size: 12.5 });
      stage.box('gpuWorkerForward', 560, 40, 210, 50, 'forward', { size: 13 });
      stage.arrow('arrowForwardApply', [[665, 90], [665, 118]]);
      stage.box('gpuWorkerApply', 560, 120, 210, 50, '套 bitmask（Triton）\nlogits → −inf', { size: 12.5 });
      stage.arrow('arrowMaskApply', [[510, 145], [558, 145]]);
      stage.arrow('arrowBack', [[665, 170], [665, 188], [395, 188], [395, 172]], { label: 'accept_tokens', at: [530, 188] });
      stage.text('outputLabel', 24, 232, '輸出', { size: 13, className: 'text-bold' });
      stage.text('output', OUTPUT_X, 232, '（尚未開始）', { size: 14 });
      stage.elements.output.textElement.style.fontFamily = MONOSPACE_FONT;
      stage.text('stateMachine', 776, 232, 'FSM：—', { anchor: 'end', size: 13, className: 'text-bold' });
      stage.text('requestStatus', 24, 256, '', { size: 12, className: 'text-muted' });
      TOKENS.forEach((token, tokenIndex) => {
        verticalBar(stage, tokenIndex, LOGITS_1[tokenIndex]);
        stage.text('negativeInfinity' + tokenIndex, BOX_X(tokenIndex) + 33, 350, '−inf', { anchor: 'middle', size: 12, color: 'hot', opacity: 0 });
        stage.box('tokenBox' + tokenIndex, BOX_X(tokenIndex), 368, 66, 30, token, { size: 13 });
        stage.elements['tokenBox' + tokenIndex].textElement.style.fontFamily = MONOSPACE_FONT;
      });
      stage.text('vocabularyLabel', 24, 414, 'vocabulary 的一小段與模型給的 logits（示意）', { size: 12, className: 'text-muted' });
      stage.chip('schema', 130, 90, 'schema', { opacity: 0 });
      stage.chip('bitmask', 548, 145, 'bitmask', { opacity: 0 });
      stage.chip('acceptedToken', 665, 170, 'Ada', { opacity: 0 });
      [['sampledToken1', 5], ['sampledToken2', 4], ['sampledToken3', 1]].forEach(([id, tokenIndex]) => { stage.chip(id, BOX_X(tokenIndex) + 33, 383, TOKENS[tokenIndex], { opacity: 0 }); stage.elements[id].textElement.style.fontFamily = MONOSPACE_FONT; });
    },
    steps: [
      { title: '一個要求 JSON 的請求', description: '請求帶 <code>response_format</code>（JSON schema）。結構化輸出的工作分在三個行程：API server 改寫參數、EngineCore 編譯 grammar 與算 bitmask、worker 套用 bitmask。' },
      {
        title: 'API server 改寫成約束參數', description: 'Renderer tokenize 後，<code>Parser.adjust_request</code> 把 <code>tool_choice</code>、<code>response_format</code> 改寫成 <code>StructuredOutputsParams</code>；<code>SamplingParams</code> 驗證並決定 backend（預設 <code>auto</code>：先試 xgrammar，不支援再改 guidance）。',
        do(stage) { stage.show('schema'); stage.highlight(['apiResponseFormat', 'apiStructuredOutputsParameters']); stage.on('arrowApi'); stage.move('schema', [[130, 170]], 900); }
      },
      {
        title: 'EngineCore 編譯 grammar，請求先等', description: '<code>StructuredOutputManager.grammar_init</code> 把編譯丟進 thread pool。編好之前，請求停在 <code>WAITING_FOR_STRUCTURED_OUTPUT_GRAMMAR</code>，不佔 batch。',
        milliseconds: 2000,
        do(stage) {
          stage.on('arrowApi', false); stage.on('arrowToEngineCore'); stage.highlight(['engineCoreCompile']);
          stage.move('schema', [[240, 145], [255, 145], [255, 100], [395, 100]], 1100);
          stage.label('requestStatus', '請求狀態：WAITING_FOR_STRUCTURED_OUTPUT_GRAMMAR');
          stage.after(1600, () => { stage.hide('schema'); stage.label('requestStatus', '請求狀態：grammar 編好，進入排程'); });
        }
      },
      {
        title: 'Forward 與 bitmask 同時進行', description: '快轉到已輸出 <code>{"name": "</code> 的時候。每一步 forward 送出後，CPU 同時以 <code>Scheduler.get_grammar_bitmask</code> 算出哪些 token 合法（綠），再隨 <code>sample_tokens</code> 送到 worker。',
        milliseconds: 1800,
        do(stage) {
          stage.on('arrowToEngineCore', false); stage.label('requestStatus', ''); stage.label('output', '{"name": "'); stage.label('stateMachine', 'FSM：字串值內');
          stage.highlight(['gpuWorkerForward', 'engineCoreMask']); stage.ping(['gpuWorkerForward', 'engineCoreMask']); mask(stage, MASK_STRING);
          stage.after(900, () => { stage.show('bitmask'); stage.on('arrowMaskApply'); stage.move('bitmask', [[548, 145]], 300); });
        }
      },
      {
        title: 'Worker 把不合法的 logits 設成 −inf', description: 'MRV2 的 <code>StructuredOutputsWorker</code> 以 UVA 上傳 bitmask、Triton kernel 套用。模型原本最想輸出 <code>}</code>，但字串還沒結束，被遮掉後由 <code>Ada</code> 勝出。',
        do(stage) { stage.hide('bitmask'); stage.on('arrowMaskApply', false); stage.highlight(['gpuWorkerApply']); bars(stage, LOGITS_1, MASK_STRING, 5); }
      },
      {
        title: '取樣後推進 grammar 狀態', description: '取樣結果回到 EngineCore 的 <code>update_from_output</code>，<code>accept_tokens</code> 把狀態機推進一格；下一步的 bitmask 依新狀態計算。',
        milliseconds: 2000,
        do(stage) {
          stage.highlight([]); emit(stage, 'sampledToken1', 5, '{"name": "Ada');
          stage.show('acceptedToken'); stage.on('arrowBack'); stage.move('acceptedToken', [[665, 188], [395, 188], [395, 172]], 1200);
          stage.after(1300, () => { stage.hide('acceptedToken'); stage.highlight(['engineCoreMask']); stage.label('stateMachine', 'FSM：字串值內，可續寫或收尾'); });
        }
      },
      {
        title: '字串收尾', description: '下一步仍在字串內，合法集合不變；這次 <code>"</code> 分數最高，字串結束，狀態機進入「物件內」。',
        do(stage) { stage.on('arrowBack', false); stage.highlight(['gpuWorkerApply']); bars(stage, LOGITS_2, MASK_STRING, 4); emit(stage, 'sampledToken2', 4, '{"name": "Ada"'); stage.after(1100, () => stage.label('stateMachine', 'FSM：物件內，只剩 }')); }
      },
      {
        title: '只剩 } 合法', description: 'schema 只有一個欄位，新的 bitmask 只放行 <code>}</code>，其餘全部變成 −inf。輸出完成後，狀態機只允許 EOS。',
        do(stage) { mask(stage, MASK_CLOSE); bars(stage, LOGITS_3, MASK_CLOSE, 1); emit(stage, 'sampledToken3', 1, '{"name": "Ada"}'); stage.after(1100, () => stage.label('stateMachine', 'FSM：完成，只允許 EOS')); }
      },
      {
        title: '與 reasoning、spec decode 的互動', description: '開 reasoning parser 時，engine 偵測到思考結束才開始套 mask（<code>enable_in_reasoning=True</code> 可連思考段一起約束）。有 draft token 時，每個請求配 1 + K 列 mask 逐一驗證，grammar 不接受的 draft 直接截掉。',
        do(stage) { stage.highlight(['engineCoreMask']); stage.label('engineCoreMask', 'get_grammar_bitmask\n每個請求 1 + K 列 mask'); stage.label('requestStatus', 'reasoning：思考結束後才套 mask；spec decode：每個 draft 位置各一列 mask'); }
      }
    ]
  });
}
