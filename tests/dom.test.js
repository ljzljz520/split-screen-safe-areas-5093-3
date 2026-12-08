/* DOM 级端到端冒烟：jsdom 加载完整 index.html，模拟真实点击 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('../.testtools/node_modules/jsdom');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

const dom = new JSDOM(html, {
  url: 'http://localhost/index.html',
  runScripts: 'outside-only',
  pretendToBeVisual: true
});
const { window } = dom;
// localStorage 在 jsdom 中默认可用
window.confirm = () => true;

function loadScript(rel) {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  window.eval(code);
}
['js/engine.js', 'js/storage.js', 'js/glyphs.js', 'js/safe.js', 'js/app.js'].forEach(loadScript);

const doc = window.document;
let passed = 0;
function check(name, cond) {
  if (!cond) throw new Error('断言失败：' + name);
  passed += 1;
  console.log('  ok - ' + name);
}
function clickText(selector, text) {
  const els = Array.from(doc.querySelectorAll(selector));
  const el = els.find(e => (e.textContent || '').trim() === text ||
    (e.textContent || '').includes(text));
  if (!el) throw new Error('找不到按钮：' + text);
  el.dispatchEvent(new window.Event('click', { bubbles: true }));
  return el;
}
function clickEl(el) { el.dispatchEvent(new window.Event('click', { bubbles: true })); }
function sleep(ms) {
  return new Promise(r => {
    const t = window.setTimeout(r, ms);
    if (t && t.unref) t.unref();
  });
}

(async function run() {
  // 1. 入口台渲染
  check('入口台标题渲染', doc.body.textContent.includes('潮池盖印'));
  check('导航有三个入口', doc.querySelectorAll('.nav-btn').length === 3);

  // 2. 开启新一局
  clickText('.btn', '开启新一局（登记材料）');
  check('进入海滩分屏', doc.querySelectorAll('.seat.far').length === 1 && doc.querySelectorAll('.seat.near').length === 1);
  check('潮沟托盘存在', doc.querySelectorAll('.tide-channel').length === 1);
  check('纸面两屏各渲染 8 格（共 16）', doc.querySelectorAll('.paper-cell').length === 16);
  check('远席 4 个印模', doc.querySelectorAll('.seat.far .mold-card').length === 4);
  check('近席 4 个印模', doc.querySelectorAll('.seat.near .mold-card').length === 4);

  // 3. 远席取纸 → 干纸换沟被拒
  clickText('.channel-actions .btn', '远席取纸');
  check('取纸后持席徽章亮起', doc.querySelectorAll('.holder-badge.active').length === 1);
  clickText('.channel-actions .btn', '换纸过沟 →');
  check('干纸被拒后仍在远席', doc.body.textContent.includes('干纸无法带过潮沟'));

  // 4. 沾水 → 选印模 → 压印（远席首印，隐纹入纸）
  clickText('.channel-actions .btn', '沾水');
  const firstFarMold = doc.querySelector('.seat.far .mold-card');
  const farMoldId = firstFarMold.querySelector('.mold-id').textContent;
  clickEl(firstFarMold);
  const selectedFarMold = Array.from(doc.querySelectorAll('.seat.far .mold-card'))
    .find(c => c.querySelector('.mold-id').textContent === farMoldId);
  check('印模选中态', selectedFarMold.classList.contains('selected'));
  const emptyCell = doc.querySelector('.seat.far .paper-cell:not(.filled)');
  clickEl(emptyCell);
  check('压印后出现残缺标记', doc.body.textContent.includes('残缺'));
  check('隐纹入纸提示', doc.body.textContent.includes('隐纹') );
  check('两屏各显示 1 格已填（共 2）', doc.querySelectorAll('.paper-cell.filled').length === 2);
  const usedFarMold = Array.from(doc.querySelectorAll('.seat.far .mold-card'))
    .find(c => c.querySelector('.mold-id').textContent === farMoldId);
  check('该印模变为已用', usedFarMold.classList.contains('used'));

  // 5. 沾水换纸到近席，近席压印（此时应为残缺，因远席已先印）
  clickText('.channel-actions .btn', '沾水');
  clickText('.channel-actions .btn', '换纸过沟 →');
  check('换纸后近席持纸', doc.querySelectorAll('.seat.near .holder-badge.active').length === 1);
  const nearMoldId = doc.querySelector('.seat.near .mold-card .mold-id').textContent;
  clickEl(doc.querySelector('.seat.near .mold-card'));
  clickEl(doc.querySelector('.seat.near .paper-cell:not(.filled)'));
  check('两屏均显示残缺标记（每屏 2 枚，共 4）', doc.querySelectorAll('.quality-partial').length === 4);
  const usedNearMold = Array.from(doc.querySelectorAll('.seat.near .mold-card'))
    .find(c => c.querySelector('.mold-id').textContent === nearMoldId);
  check('近席印模变为已用', usedNearMold.classList.contains('used'));

  // 6. 切换委托为连续图案，再切回足迹
  const segBtns = doc.querySelectorAll('.commission-switch .seg button');
  clickEl(segBtns[1]); // 连续
  check('委托切换成功', doc.body.textContent.includes('保留最大连续图案'));
  clickEl(segBtns[0]); // 切回足迹
  check('切回足迹委托', doc.body.textContent.includes('辨成对足迹'));

  // 7. 配对指认：点相邻两格（格0 与 格1，跨席且配对 M-F1/M-N1）
  const cells = doc.querySelectorAll('.paper-cell.filled');
  clickEl(cells[0]);
  clickEl(cells[1]);
  check('出现配对结果标记', doc.body.textContent.includes('配对'));

  // 8. 退潮结算
  clickText('.btn', '退潮结算');
  await sleep(10); // confirm 同步，路由同步
  check('结算页出现总分', doc.body.textContent.includes('总分'));
  check('结算页有独立留样核对', doc.body.textContent.includes('独立留样核对'));
  check('留样核对出现相符结论', doc.body.textContent.includes('纹路相符'));
  check('结算明细含隐纹分', doc.body.textContent.includes('隐纹入纸'));

  // 9. 材料台账已登记且回写
  const ledger = window.TideStorage.listLedger();
  check('台账有 1 场对局', ledger.length === 1);
  check('台账记录吸水纸编号', typeof ledger[0].paperId === 'string' && ledger[0].paperId.indexOf('PAPER') === 0);
  check('台账回写得分', typeof ledger[0].score === 'number');
  check('台账含 8 个印模编号', ledger[0].moldIds.length === 8);

  // 10. 分屏安全区渲染四个页签
  clickText('.nav-btn', '分屏安全区');
  check('安全区样本编辑器', doc.body.textContent.includes('第一幕 · 可编辑样本'));
  check('印模编辑器渲染', doc.querySelectorAll('.mold-editor').length >= 8);

  // 11. 安全区编辑样本并保存
  const nameInput = doc.getElementById('cfg-name');
  nameInput.value = '第一幕 · 安全区改版';
  nameInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  clickText('.btn', '保存样本');
  const saved = window.TideStorage.loadSample(window.TideEngine.DEFAULT_CONFIG);
  check('样本名保存到 localStorage', saved.config.name === '第一幕 · 安全区改版');
  check('审计流记录保存动作', window.TideStorage.listAudit().some(a => a.action === 'sample:save'));

  // 12. 证据换证
  clickText('.safe-tab', '现场证据换证');
  check('换证区渲染', doc.body.textContent.includes('现场证据换证区'));
  const reasonInput = doc.querySelector('.evidence-bay input[placeholder*="事由"]');
  reasonInput.value = '测试换证事由';
  reasonInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  clickText('.evidence-bay .btn', '执行换证并留档');
  check('换证写入审计', window.TideStorage.listAudit().some(a => a.action === 'evidence:swap'));

  // 13. 从安全区进入试映台
  clickText('.safe-tab', '可编辑样本 · 第一幕');
  clickText('.btn', '试映台检验 →');
  check('试映台横幅', doc.body.textContent.includes('试映台 · 检验安全区样本'));
  check('试映台展示印模', doc.querySelectorAll('.mold-card').length === 8);
  check('试映台未登记新台账', window.TideStorage.listLedger().length === 1);
  clickText('.btn', '正式开局（登记台账）');
  check('试映转正式后台账 +1', window.TideStorage.listLedger().length === 2);

  // 14. 台账页与导出按钮
  clickText('.nav-btn', '分屏安全区');
  clickText('.safe-tab', '材料台账追查');
  check('台账表格两行', doc.querySelectorAll('.ledger-table tbody tr').length === 2);
  check('审计页可打开', (clickText('.safe-tab', '安全区审计'), doc.body.textContent.includes('安全区审计流')));

  console.log('\n全部 ' + passed + ' 项 DOM 端到端断言通过');
})().catch(e => { console.error('测试失败：', e); process.exit(1); });
