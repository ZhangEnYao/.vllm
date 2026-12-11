{
  // [token text, destination]: reasoning = reasoning text, content = content, toolCall = tool-call text, REASONING_MARKER/TOOL_MARKER (upper case) = markers consumed by the reasoning/tool parser
  const TOKENS = [['<think>', 'REASONING_MARKER'], ['查天氣', 'reasoning'], ['</think>', 'REASONING_MARKER'], ['好，', 'content'], ['<tool_call>', 'TOOL_MARKER'], ['{"name":"weather"', 'toolCall'], [',"args":{…}}', 'toolCall'], ['</tool_call>', 'TOOL_MARKER']];
  const DESTINATION_COLOR = { reasoning: 'series-2', content: 'series-1', toolCall: 'series-3', REASONING_MARKER: 'grey', TOOL_MARKER: 'grey' };
  const PARSER_X = { REASONING_MARKER: 295, reasoning: 295, TOOL_MARKER: 505, toolCall: 505, content: 400 };
  const LANE_X = { reasoning: 135, content: 400, toolCall: 665 };
  const MONOSPACE_FONT = '"JetBrains Mono", ui-monospace, Consolas, monospace';
  const layout = []; let x = 24;
  const ascii = text => !/[^\x00-\x7f…]/.test(text);
  for (const [text] of TOKENS) { const width = Animations.measure(text, 12.5) + (ascii(text) ? 16 : 22); layout.push([x, width]); x += width + 8; }
  const centerX = index => layout[index][0] + layout[index][1] / 2;
  function feed(stage, index, delay, then) {
    const [, destination] = TOKENS[index];
    stage.after(delay, () => {
      stage.paint('token' + index, destination === destination.toUpperCase() ? 'ghost' : 'tint', DESTINATION_COLOR[destination]); stage.show('tokenChip' + index);
      const points = destination === destination.toUpperCase() ? [[centerX(index), 125], [PARSER_X[destination], 176]] : [[centerX(index), 125], [PARSER_X[destination], 176], [LANE_X[destination], 300]];
      stage.move('tokenChip' + index, points, 1100);
      stage.after(1150, () => { stage.hide('tokenChip' + index); if (then) then(); });
    });
  }
  Animations.add({
    chapter: 'chapter-structured-output', id: 'parser', height: 410,
    title: '串流輸出怎麼拆成思考、回覆與 tool call',
    lead: '模型吐出的是一條 token 流；<code>DelegatingParser</code> 逐段判斷每個 token 屬於哪一欄，再以 SSE delta 送出。標記格式依模型而定，這裡以 Qwen3 式的 <code>&lt;think&gt;</code> 與 hermes 式的 <code>&lt;tool_call&gt;</code> 示意。',
    alternativeText: '一列 token 依序流進 reasoning parser 或 tool parser，分別落到 reasoning、content、tool_calls 三個輸出欄位',
    versions: [['reasoning parser', 'v0.7.1'], ['tool_choice=required', 'v0.8.3'], ['Renderer 層', 'v0.15.0'], ['統一 Parser', 'v0.16.0'], ['strict tool calling', 'v0.21.0']],
    build(stage) {
      stage.text('tokenRowLabel', 24, 22, '模型輸出的 token（示意）', { size: 12, className: 'text-bold text-muted' });
      stage.box('strict', layout[4][0] - 5, 35, layout[7][0] + layout[7][1] - layout[4][0] + 10, 40, '', { variant: 'ghost', opacity: 0 });
      stage.text('strictLabel', (layout[4][0] + layout[7][0] + layout[7][1]) / 2, 22, 'strict：structural tag 約束整段 call', { anchor: 'middle', size: 12, color: 'cobalt', opacity: 0 });
      TOKENS.forEach(([text], index) => {
        stage.box('token' + index, layout[index][0], 40, layout[index][1], 30, text, { size: 12.5 });
        if (ascii(text)) stage.elements['token' + index].textElement.style.fontFamily = MONOSPACE_FONT;
      });
      stage.zone('zoneParser', 180, 108, 440, 124, 'DelegatingParser：parse_delta', 'zone-plain', { size: 12.5 });
      stage.box('reasoningParser', 200, 140, 190, 70, 'reasoning parser\n--reasoning-parser', { size: 12.5 });
      stage.box('toolParser', 410, 140, 190, 70, 'tool parser\n--tool-call-parser', { size: 12.5 });
      stage.box('api1', 636, 120, 150, 30, 'Chat Completions', { size: 12, opacity: 0 });
      stage.box('api2', 636, 158, 150, 30, 'Responses', { size: 12, opacity: 0 });
      stage.box('api3', 636, 196, 150, 30, 'Anthropic Messages', { size: 12, opacity: 0 });
      stage.text('apiLabel', 711, 104, '共用同一套 Parser', { anchor: 'middle', size: 12, className: 'text-muted', opacity: 0 });
      stage.arrow('arrowReasoning', [[295, 210], [135, 258]]);
      stage.arrow('arrowContent', [[400, 232], [400, 258]]);
      stage.arrow('arrowToolCall', [[505, 210], [665, 258]]);
      stage.zone('lane0', 10, 260, 250, 140, 'delta.reasoning', 'zone-orange', { size: 12.5 });
      stage.zone('lane1', 275, 260, 250, 140, 'delta.content', 'zone-blue', { size: 12.5 });
      stage.zone('lane2', 540, 260, 250, 140, 'delta.tool_calls', 'zone-green', { size: 12.5 });
      stage.text('reasoningLaneText', 26, 304, '', { size: 14 });
      stage.text('contentLaneText', 291, 304, '', { size: 14 });
      ['toolCallLaneText0', 'toolCallLaneText1', 'toolCallLaneText2'].forEach((id, row) => { stage.text(id, 556, 304 + row * 28, '', { size: 13 }); stage.elements[id].textElement.style.fontFamily = MONOSPACE_FONT; });
      TOKENS.forEach(([text, destination], index) => { stage.chip('tokenChip' + index, centerX(index), 55, text, { opacity: 0, color: DESTINATION_COLOR[destination] }); if (ascii(text)) stage.elements['tokenChip' + index].textElement.style.fontFamily = MONOSPACE_FONT; });
    },
    steps: [
      { title: '同一條 token 流裡混了三種內容', description: '思考、給使用者的回覆與 tool call 都在同一串 token 裡。parser 依 <code>--reasoning-parser</code> 與 <code>--tool-call-parser</code> 指定的格式切開，標記本身不會輸出。' },
      {
        title: '先處理 reasoning 段', description: '<code>parse_delta</code> 先看 reasoning：<code>&lt;think&gt;</code> 之後的文字放進 <code>reasoning</code> 欄位（v0.11.1 起由 <code>reasoning_content</code> 改名）。',
        milliseconds: 2200,
        do(stage) { stage.highlight(['reasoningParser']); stage.on('arrowReasoning'); feed(stage, 0, 0); feed(stage, 1, 600, () => stage.label('reasoningLaneText', '查天氣')); }
      },
      {
        title: '偵測到思考結束', description: '看到 <code>&lt;/think&gt;</code> 就切換到下一段；之後的一般文字進 <code>content</code>，直接串流給使用者。',
        milliseconds: 2200,
        do(stage) { stage.on('arrowReasoning', false); stage.on('arrowContent'); feed(stage, 2, 0, () => { stage.label('reasoningParser', 'reasoning parser\n思考已結束'); stage.dim('reasoningParser'); }); feed(stage, 3, 600, () => stage.label('contentLaneText', '好，')); }
      },
      {
        title: '切到 tool-call 段', description: '<code>&lt;tool_call&gt;</code> 開啟一個 call，tool parser 逐段解析其中的 JSON，以 <code>delta.tool_calls</code> 先送出 function name。',
        milliseconds: 2200,
        do(stage) { stage.on('arrowContent', false); stage.on('arrowToolCall'); stage.highlight(['toolParser']); feed(stage, 4, 0, () => stage.label('toolCallLaneText0', 'tool_calls[0]')); feed(stage, 5, 600, () => stage.label('toolCallLaneText1', 'name: "weather"')); }
      },
      {
        title: '參數增量串流，call 結束', description: 'arguments 以增量字串送出，<code>&lt;/tool_call&gt;</code> 收尾。<code>parallel_tool_calls=false</code> 時只允許一個 call。',
        milliseconds: 2200,
        do(stage) { feed(stage, 6, 0, () => stage.label('toolCallLaneText2', 'arguments: "{…}"')); feed(stage, 7, 600, () => stage.label('toolCallLaneText0', 'tool_calls[0] 完成')); }
      },
      {
        title: 'required 與 strict：事前約束', description: '<code>tool_choice=auto</code> 只做事後解析；<code>required</code> 與指定 function 會改寫成 JSON schema 約束。Strict tool calling 在 parser 提供 structural tag 時，用 xgrammar 約束整段 call envelope 與參數 schema。',
        do(stage) { stage.on('arrowToolCall', false); stage.highlight([]); stage.show(['strict', 'strictLabel']); stage.ping('strict'); }
      },
      {
        title: '各家 API 共用同一套 Parser', description: '<code>ParserManager</code> 把 reasoning 與 tool parser 組成 <code>DelegatingParser</code>，Chat、Responses、Anthropic API 共用 <code>parse</code>、<code>parse_delta</code>、<code>adjust_request</code>；<code>parser/engine/</code> 的宣告式串流解析引擎已接上 20 多個 parser（見 <code>registered_adapters.py</code>）。',
        do(stage) { stage.show(['api1', 'api2', 'api3', 'apiLabel']); stage.highlight(['api1', 'api2', 'api3']); }
      }
    ]
  });
}
