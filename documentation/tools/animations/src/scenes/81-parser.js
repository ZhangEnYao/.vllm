{
  // [token text, destination]: r = reasoning text, c = content, t = tool-call text, R/T = markers consumed by the reasoning/tool parser
  const TOK = [['<think>', 'R'], ['查天氣', 'r'], ['</think>', 'R'], ['好，', 'c'], ['<tool_call>', 'T'], ['{"name":"weather"', 't'], [',"args":{…}}', 't'], ['</tool_call>', 'T']];
  const COL = { r: 'r2', c: 'r1', t: 'r3', R: 'grey', T: 'grey' };
  const PX = { R: 295, r: 295, T: 505, t: 505, c: 400 };
  const LX = { r: 135, c: 400, t: 665 };
  const MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace';
  const xs = []; let x = 24;
  const ascii = t => !/[^\x00-\x7f…]/.test(t);
  for (const [t] of TOK) { const w = VA.measure(t, 12.5) + (ascii(t) ? 16 : 22); xs.push([x, w]); x += w + 8; }
  const cx = i => xs[i][0] + xs[i][1] / 2;
  function feed(S, i, delay, then) {
    const [, d] = TOK[i];
    S.after(delay, () => {
      S.paint('t' + i, d === d.toUpperCase() ? 'g' : 't', COL[d]); S.show('c' + i);
      const pts = d === d.toUpperCase() ? [[cx(i), 125], [PX[d], 176]] : [[cx(i), 125], [PX[d], 176], [LX[d], 300]];
      S.move('c' + i, pts, 1100);
      S.after(1150, () => { S.hide('c' + i); if (then) then(); });
    });
  }
  VA.add({
    ch: 'ch-so', id: 'parser', h: 410,
    title: '串流輸出怎麼拆成思考、回覆與 tool call',
    lead: '模型吐出的是一條 token 流；<code>DelegatingParser</code> 逐段判斷每個 token 屬於哪一欄，再以 SSE delta 送出。標記格式依模型而定，這裡以 Qwen3 式的 <code>&lt;think&gt;</code> 與 hermes 式的 <code>&lt;tool_call&gt;</code> 示意。',
    alt: '一列 token 依序流進 reasoning parser 或 tool parser，分別落到 reasoning、content、tool_calls 三個輸出欄位',
    ver: [['reasoning parser', 'v0.7.1'], ['tool_choice=required', 'v0.8.3'], ['Renderer 層', 'v0.15.0'], ['統一 Parser', 'v0.16.0'], ['strict tool calling', 'v0.21.0']],
    build(S) {
      S.text('rowt', 24, 22, '模型輸出的 token（示意）', { size: 12, cls: 't-b t-mute' });
      S.box('strict', xs[4][0] - 5, 35, xs[7][0] + xs[7][1] - xs[4][0] + 10, 40, '', { v: 'g', op: 0 });
      S.text('strictl', (xs[4][0] + xs[7][0] + xs[7][1]) / 2, 22, 'strict：structural tag 約束整段 call', { anchor: 'middle', size: 12, c: 'cob', op: 0 });
      TOK.forEach(([t], i) => {
        S.box('t' + i, xs[i][0], 40, xs[i][1], 30, t, { size: 12.5 });
        if (ascii(t)) S.el['t' + i].txt.style.fontFamily = MONO;
      });
      S.zone('pz', 180, 108, 440, 124, 'DelegatingParser：parse_delta', 'zN', { size: 12.5 });
      S.box('rp', 200, 140, 190, 70, 'reasoning parser\n--reasoning-parser', { size: 12.5 });
      S.box('tp', 410, 140, 190, 70, 'tool parser\n--tool-call-parser', { size: 12.5 });
      S.box('api1', 636, 120, 150, 30, 'Chat Completions', { size: 12, op: 0 });
      S.box('api2', 636, 158, 150, 30, 'Responses', { size: 12, op: 0 });
      S.box('api3', 636, 196, 150, 30, 'Anthropic Messages', { size: 12, op: 0 });
      S.text('apil', 711, 104, '共用同一套 Parser', { anchor: 'middle', size: 12, cls: 't-mute', op: 0 });
      S.arrow('a_r', [[295, 210], [135, 258]]);
      S.arrow('a_c', [[400, 232], [400, 258]]);
      S.arrow('a_t', [[505, 210], [665, 258]]);
      S.zone('ln0', 10, 260, 250, 140, 'delta.reasoning', 'zB', { size: 12.5 });
      S.zone('ln1', 275, 260, 250, 140, 'delta.content', 'zA', { size: 12.5 });
      S.zone('ln2', 540, 260, 250, 140, 'delta.tool_calls', 'zC', { size: 12.5 });
      S.text('lr', 26, 304, '', { size: 14 });
      S.text('lc', 291, 304, '', { size: 14 });
      ['lt0', 'lt1', 'lt2'].forEach((id, k) => { S.text(id, 556, 304 + k * 28, '', { size: 13 }); S.el[id].txt.style.fontFamily = MONO; });
      TOK.forEach(([t, d], i) => { S.chip('c' + i, cx(i), 55, t, { op: 0, c: COL[d] }); if (ascii(t)) S.el['c' + i].txt.style.fontFamily = MONO; });
    },
    steps: [
      { t: '同一條 token 流裡混了三種內容', d: '思考、給使用者的回覆與 tool call 都在同一串 token 裡。parser 依 <code>--reasoning-parser</code> 與 <code>--tool-call-parser</code> 指定的格式切開，標記本身不會輸出。' },
      {
        t: '先處理 reasoning 段', d: '<code>parse_delta</code> 先看 reasoning：<code>&lt;think&gt;</code> 之後的文字放進 <code>reasoning</code> 欄位（v0.11.1 起由 <code>reasoning_content</code> 改名）。',
        ms: 2200,
        do(S) { S.hl(['rp']); S.on('a_r'); feed(S, 0, 0); feed(S, 1, 600, () => S.label('lr', '查天氣')); }
      },
      {
        t: '偵測到思考結束', d: '看到 <code>&lt;/think&gt;</code> 就切換到下一段；之後的一般文字進 <code>content</code>，直接串流給使用者。',
        ms: 2200,
        do(S) { S.on('a_r', false); S.on('a_c'); feed(S, 2, 0, () => { S.label('rp', 'reasoning parser\n思考已結束'); S.dim('rp'); }); feed(S, 3, 600, () => S.label('lc', '好，')); }
      },
      {
        t: '切到 tool-call 段', d: '<code>&lt;tool_call&gt;</code> 開啟一個 call，tool parser 逐段解析其中的 JSON，以 <code>delta.tool_calls</code> 先送出 function name。',
        ms: 2200,
        do(S) { S.on('a_c', false); S.on('a_t'); S.hl(['tp']); feed(S, 4, 0, () => S.label('lt0', 'tool_calls[0]')); feed(S, 5, 600, () => S.label('lt1', 'name: "weather"')); }
      },
      {
        t: '參數增量串流，call 結束', d: 'arguments 以增量字串送出，<code>&lt;/tool_call&gt;</code> 收尾。<code>parallel_tool_calls=false</code> 時只允許一個 call。',
        ms: 2200,
        do(S) { feed(S, 6, 0, () => S.label('lt2', 'arguments: "{…}"')); feed(S, 7, 600, () => S.label('lt0', 'tool_calls[0] 完成')); }
      },
      {
        t: 'required 與 strict：事前約束', d: '<code>tool_choice=auto</code> 只做事後解析；<code>required</code> 與指定 function 會改寫成 JSON schema 約束。Strict tool calling 在 parser 提供 structural tag 時，用 xgrammar 約束整段 call envelope 與參數 schema。',
        do(S) { S.on('a_t', false); S.hl([]); S.show(['strict', 'strictl']); S.ping('strict'); }
      },
      {
        t: '各家 API 共用同一套 Parser', d: '<code>ParserManager</code> 把 reasoning 與 tool parser 組成 <code>DelegatingParser</code>，Chat、Responses、Anthropic API 共用 <code>parse</code>、<code>parse_delta</code>、<code>adjust_request</code>；<code>parser/engine/</code> 的宣告式串流解析引擎已接上 20 多個 parser（見 <code>registered_adapters.py</code>）。',
        do(S) { S.show(['api1', 'api2', 'api3', 'apil']); S.hl(['api1', 'api2', 'api3']); }
      }
    ]
  });
}
