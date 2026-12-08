/* 引擎冒烟测试：node --test 风格的简单断言，直接 node tests/engine.test.js 运行 */
const assert = require('assert');
const E = require('../js/engine.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('  ok - ' + name);
}

// 1. 基础动作链：远席先印 → 隐纹保留；近席后印 → 残缺
test('远席取纸、沾水、换纸、压印全链路', () => {
  let s = E.createGame(E.DEFAULT_CONFIG, { source: '单元测试' });
  assert.equal(s.paper.holder, null);
  assert.equal(E.dispatch(s, { type: 'stamp', moldId: 'M-F1', cellIndex: 0 }).ok, false, '纸在岸边不能印');
  assert.equal(E.dispatch(s, { type: 'takePaper', seat: 'far' }).ok, true);
  assert.equal(E.dispatch(s, { type: 'passPaper', toSeat: 'near' }).ok, false, '干纸不能过潮沟');
  assert.equal(E.dispatch(s, { type: 'dipWater' }).ok, true);
  assert.equal(E.dispatch(s, { type: 'passPaper', toSeat: 'near' }).ok, true, '湿纸可过潮沟');
  assert.equal(s.paper.holder, 'near');
  assert.equal(E.dispatch(s, { type: 'stamp', moldId: 'M-N1', cellIndex: 0 }).ok, true);
  assert.equal(s.cells[0].quality, 'full', '全纸第一印且为近席 → 完整拓片');
  assert.equal(s.hiddenErased, true, '近席先印 → 隐纹被抹去');
  // 换回远席再印，隐纹不应出现
  assert.equal(E.dispatch(s, { type: 'dipWater' }).ok, true);
  assert.equal(E.dispatch(s, { type: 'passPaper', toSeat: 'far' }).ok, true);
  assert.equal(E.dispatch(s, { type: 'stamp', moldId: 'M-F1', cellIndex: 1 }).ok, true);
  assert.equal(s.cells[1].quality, 'partial');
  assert.equal(s.cells[1].hiddenCaptured, null, '隐纹已被近席首印抹去');
  assert.equal(s.paper.wetness, 0);
});

// 2. 远席首印保留隐纹，再交近席
test('远席先印保留隐纹', () => {
  let s = E.createGame(E.DEFAULT_CONFIG);
  E.dispatch(s, { type: 'takePaper', seat: 'far' });
  E.dispatch(s, { type: 'dipWater' });
  const r = E.dispatch(s, { type: 'stamp', moldId: 'M-F1', cellIndex: 0 });
  assert.equal(r.ok, true);
  assert.equal(s.cells[0].quality, 'partial', '远席首印是残缺拓片');
  assert.equal(s.cells[0].hiddenCaptured, 'h-dotring', '远席隐纹入纸');
  assert.equal(s.hiddenErased, false);
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'passPaper', toSeat: 'near' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-N2', cellIndex: 1 });
  assert.equal(s.cells[1].hiddenCaptured, null, '近席印不出隐纹');
  assert.equal(s.cells[0].hiddenCaptured, 'h-dotring', '已入纸的隐纹保留');
});

// 3. 成对足迹委托：正确/错误指认与相邻限制
test('足迹委托结算', () => {
  let s = E.createGame(E.DEFAULT_CONFIG);
  E.dispatch(s, { type: 'takePaper', seat: 'far' });
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-F1', cellIndex: 0 });
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'passPaper', toSeat: 'near' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-N1', cellIndex: 1 }); // 与 0 相邻且配对
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'passPaper', toSeat: 'far' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-F2', cellIndex: 2 });
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'passPaper', toSeat: 'near' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-N3', cellIndex: 3 }); // 与 2 相邻但不配对
  const good = E.dispatch(s, { type: 'claimPair', cellA: 0, cellB: 1 });
  const bad = E.dispatch(s, { type: 'claimPair', cellA: 2, cellB: 3 });
  assert.equal(good.event.correct, true);
  assert.equal(bad.event.correct, false);
  // 同席不能配对的限制已由引擎保证（此处直接退潮结算）
  const r = E.dispatch(s, { type: 'tideOut' });
  assert.equal(r.ok, true);
  const st = r.state.settlement;
  assert.equal(st.commission, 'pairs');
  assert.equal(st.pairScore, 3, '5 - 2 = 3');
  assert.equal(st.printedCount, 4);
  assert.equal(st.hiddenCount, 2, '两次远席压印的隐纹均计分');
  // 留样核对
  const checks = E.verifyWithSamples(r.state);
  assert.equal(checks.length, 4);
  assert.equal(checks.every(c => c.glyphMatch === true), true);
});

// 4. 连续图案委托与中途换委托
test('连续图案委托与换委托', () => {
  let s = E.createGame(E.DEFAULT_CONFIG);
  E.dispatch(s, { type: 'changeCommission', commission: 'continuity' });
  assert.equal(s.commission, 'continuity');
  E.dispatch(s, { type: 'takePaper', seat: 'far' });
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-F1', cellIndex: 0 }); // spiral
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'passPaper', toSeat: 'near' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-N1', cellIndex: 1 }); // spiral 相邻 → 连续 2
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'passPaper', toSeat: 'far' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-F3', cellIndex: 2 }); // fan
  const r = E.dispatch(s, { type: 'tideOut' });
  const st = r.state.settlement;
  assert.equal(st.continuity.glyph, 'spiral');
  assert.equal(st.continuity.runLength, 2);
  assert.equal(st.continuityScore, 8);
  assert.ok(st.score >= 8);
});

// 5. 容量、重复压印、潮时用尽自动退潮
test('容量与自动退潮', () => {
  let s = E.createGame(E.DEFAULT_CONFIG);
  s.tideTurns = 2; // 只允许两次压印
  E.dispatch(s, { type: 'takePaper', seat: 'far' });
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-F1', cellIndex: 0 });
  E.dispatch(s, { type: 'dipWater' });
  const r = E.dispatch(s, { type: 'stamp', moldId: 'M-F2', cellIndex: 1 });
  assert.equal(r.event.type, 'tide:out', '第二次压印用尽潮时自动退潮');
  assert.equal(r.state.tideState, 'out');
  assert.equal(E.dispatch(r.state, { type: 'dipWater' }).ok, false, '退潮后不可操作');
});

// 6. 配置校验
test('配置校验', () => {
  assert.equal(E.validateConfig(null), '配置缺失');
  const bad = E.clone(E.DEFAULT_CONFIG);
  bad.molds[0].id = bad.molds[1].id;
  assert.ok(E.validateConfig(bad).includes('重复'));
  assert.equal(E.validateConfig(E.DEFAULT_CONFIG), null);
});

// 7. 近席先印：完整拓片 + 整纸隐纹抹除，之后远席也无隐纹
test('近席先印抹除整纸隐纹', () => {
  let s = E.createGame(E.DEFAULT_CONFIG);
  E.dispatch(s, { type: 'takePaper', seat: 'near' });
  E.dispatch(s, { type: 'dipWater' });
  const r = E.dispatch(s, { type: 'stamp', moldId: 'M-N1', cellIndex: 0 });
  assert.equal(r.event.quality, 'full');
  assert.equal(s.hiddenErased, true);
  assert.equal(s.cells[0].hiddenCaptured, null);
  // 远席后印同样拿不到隐纹
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'passPaper', toSeat: 'far' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-F1', cellIndex: 1 });
  assert.equal(s.cells[1].hiddenCaptured, null);
  const out = E.dispatch(s, { type: 'tideOut' });
  assert.equal(out.state.settlement.hiddenCount, 0);
  assert.equal(out.state.settlement.fullCount, 1);
  assert.equal(out.state.settlement.qualityBonus, 2);
});

// 8. 同纹不相邻：连续区域只算连通分量，不累计总数
test('连续区域只计连通分量', () => {
  let s = E.createGame(E.DEFAULT_CONFIG);
  E.dispatch(s, { type: 'changeCommission', commission: 'continuity' });
  // 布局 4 列：spiral 放 0 与 2（不相邻），中间 1 放别的纹
  E.dispatch(s, { type: 'takePaper', seat: 'far' });
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-F1', cellIndex: 0 }); // spiral
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'passPaper', toSeat: 'near' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-N2', cellIndex: 1 }); // rib
  E.dispatch(s, { type: 'dipWater' });
  E.dispatch(s, { type: 'passPaper', toSeat: 'far' });
  E.dispatch(s, { type: 'stamp', moldId: 'M-F2', cellIndex: 2 }); // rib（与 1 相邻）
  const out = E.dispatch(s, { type: 'tideOut' });
  const st = out.state.settlement;
  // rib 连通 2 格 > spiral 单格
  assert.equal(st.continuity.glyph, 'rib');
  assert.equal(st.continuity.runLength, 2);
  assert.deepEqual(st.continuity.cells, [1, 2]);
});

console.log('\n全部 ' + passed + ' 组引擎测试通过');
