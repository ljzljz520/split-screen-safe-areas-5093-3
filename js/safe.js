/*
 * 分屏安全区：样本编辑 / 现场证据换证 / 材料台账 / 审计
 * 对外暴露 TideSafe.mount(root, { onPreview })
 */
(function (root) {
  'use strict';

  var E = root.TideEngine, S = root.TideStorage, G = root.TideGlyph;
  var draft = null;
  var activeTab = 'sample';

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') el.className = attrs[k];
        else if (k === 'html') el.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on' && typeof attrs[k] === 'function') {
          el.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        } else if (attrs[k] !== false && attrs[k] != null) {
          el.setAttribute(k, attrs[k]);
        }
      });
    }
    (Array.isArray(children) ? children : [children]).forEach(function (c) {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  function fmtTime(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    return d.toLocaleString('zh-CN', { hour12: false });
  }

  function mount(root, options) {
    options = options || {};
    window.__safeOptions = options;
    var container = document.getElementById('safe-view');
    if (!container) {
      container = document.createElement('div');
      container.id = 'safe-view';
      root.innerHTML = '';
      root.appendChild(container);
    }
    container.innerHTML = '';
    root = container;
    draft = E.clone(S.loadSample(E.DEFAULT_CONFIG).config);

    var tabs = h('div', { class: 'safe-tabs' }, [
      tabBtn('sample', '可编辑样本 · 第一幕'),
      tabBtn('evidence', '现场证据换证'),
      tabBtn('ledger', '材料台账追查'),
      tabBtn('audit', '安全区审计')
    ]);
    root.appendChild(tabs);
    var body = h('div', { id: 'safe-body' });
    root.appendChild(body);

    function tabBtn(id, label) {
      return h('button', {
        class: 'safe-tab' + (activeTab === id ? ' active' : ''),
        onclick: function () { activeTab = id; mount(root, options); }
      }, label);
    }

    if (activeTab === 'sample') renderSample(body, options);
    if (activeTab === 'evidence') renderEvidence(body);
    if (activeTab === 'ledger') renderLedger(body);
    if (activeTab === 'audit') renderAudit(body);
  }

  // ---------- 可编辑样本 ----------

  function renderSample(body, options) {
    var record = S.loadSample(E.DEFAULT_CONFIG);
    var grid = h('div', { class: 'safe-grid' });

    var left = h('div', { class: 'card' });
    left.appendChild(h('h2', null, '第一幕 · 可编辑样本'));
    left.appendChild(h('p', { class: 'muted' },
      '最近保存：' + fmtTime(record.updatedAt) + '（' + record.updatedFrom + '）。修改后保存即更新分屏安全区里的现场样本，再从游戏界面/试映台检验。'));

    var meta = h('div', null);
    meta.appendChild(row('样本编号', textInput('cfg-id', draft.id)));
    meta.appendChild(row('样本名称', textInput('cfg-name', draft.name)));
    meta.appendChild(row('潮时（压印次数）', numberInput('cfg-turns', draft.tideTurns, 1, 20)));
    meta.appendChild(row('纸面容量（格）', numberInput('cfg-cap', draft.paperCapacity, 1, 24)));
    meta.appendChild(row('每轮沾水上限', numberInput('cfg-wet', draft.paperWetnessMax, 1, 6)));
    meta.appendChild(row('纸面列数', numberInput('cfg-cols', draft.columns, 1, 8)));
    meta.appendChild(row('纸面行数', numberInput('cfg-rows', draft.rows, 1, 6)));
    var commSel = h('select', { id: 'cfg-commission' }, E.COMMISSIONS.map(function (c) {
      return h('option', { value: c, selected: draft.commission === c }, E.COMMISSION_LABELS[c]);
    }));
    meta.appendChild(row('委托类型', commSel));
    left.appendChild(meta);

    left.appendChild(h('h3', null, '印模清单（' + draft.molds.length + ' 件）'));
    var moldList = h('div', null);
    draft.molds.forEach(function (m, idx) { moldList.appendChild(moldEditor(m, idx)); });
    left.appendChild(moldList);

    var addBtn = h('button', {
      class: 'btn secondary small',
      onclick: function () {
        var seat = draft.molds.filter(function (m) { return m.seat === 'far'; }).length <=
                   draft.molds.filter(function (m) { return m.seat === 'near'; }).length ? 'far' : 'near';
        draft.molds.push({
          id: 'M-X' + (draft.molds.length + 1), seat: seat,
          glyph: E.GLYPHS[0], hidden: E.HIDDEN_GLYPHS[0], pairWith: ''
        });
        refresh();
      }
    }, '＋ 新增印模');
    left.appendChild(addBtn);

    var actions = h('div', { class: 'lobby-actions', style: 'margin-top:16px' }, [
      h('button', {
        class: 'btn', onclick: function () {
          bindDraftValues();
          var err = E.validateConfig(draft);
          if (err) return toast(err, 'error');
          if (draft.molds.length > draft.paperCapacity) {
            return toast('印模数超过纸面容量，无法完整盖印', 'error');
          }
          S.saveSample(E.clone(draft), '分屏安全区样本编辑');
          toast('样本已保存，可前往试映台检验', 'success');
          refresh();
        }
      }, '保存样本'),
      h('button', {
        class: 'btn secondary', onclick: function () {
          if (!confirm('恢复为内置第一幕默认样本？当前编辑将被覆盖。')) return;
          S.resetSample(E.DEFAULT_CONFIG);
          draft = E.clone(E.DEFAULT_CONFIG);
          refresh();
          toast('已恢复默认样本', 'success');
        }
      }, '恢复默认'),
      h('button', {
        class: 'btn ghost', onclick: function () {
          bindDraftValues();
          var err = E.validateConfig(draft);
          if (err) return toast(err, 'error');
          if (options.onPreview) options.onPreview(E.clone(draft));
        }
      }, '试映台检验 →')
    ]);
    left.appendChild(actions);

    var right = h('div', null, [
      previewCard(),
      samplesCard()
    ]);

    grid.appendChild(left);
    grid.appendChild(right);
    body.appendChild(grid);

    function refresh() { mount(root, options); }
  }

  function row(label, control) {
    return h('div', { class: 'editor-row' }, [h('label', null, label), control]);
  }
  function textInput(id, val) {
    return h('input', { id: id, value: val || '', oninput: function (e) { bindDraftValues(); } });
  }
  function numberInput(id, val, min, max) {
    return h('input', { id: id, type: 'number', value: val, min: min, max: max, oninput: bindDraftValues });
  }

  function moldEditor(m, idx) {
    var box = h('div', { class: 'mold-editor' });
    box.appendChild(h('div', { class: 'me-head' }, [
      h('strong', null, '印模 ' + (idx + 1)),
      h('button', {
        class: 'btn danger small',
        onclick: function () { draft.molds.splice(idx, 1); mount(document.getElementById('safe-view'), window.__safeOptions); }
      }, '删除')
    ]));
    var grid = h('div', { class: 'me-grid' });
    grid.appendChild(field('编号', h('input', { value: m.id, 'data-bind': 'molds.' + idx + '.id' })));
    grid.appendChild(field('席别', selectInput(['far', 'near'], m.seat, 'molds.' + idx + '.seat',
      [{ v: 'far', t: '远席（海螺）' }, { v: 'near', t: '近席（石刻）' }])));
    grid.appendChild(field('可见纹', selectInput(E.GLYPHS, m.glyph, 'molds.' + idx + '.glyph',
      E.GLYPHS.map(function (g) { return { v: g, t: G.names[g] }; }))));
    grid.appendChild(field('隐纹', selectInput([''].concat(E.HIDDEN_GLYPHS), m.hidden || '', 'molds.' + idx + '.hidden',
      [{ v: '', t: '无隐纹' }].concat(E.HIDDEN_GLYPHS.map(function (g) { return { v: g, t: G.names[g] }; })))));
    grid.appendChild(field('配对印模', h('input', { value: m.pairWith || '', 'data-bind': 'molds.' + idx + '.pairWith', placeholder: '如 M-N1' })));
    box.appendChild(grid);
    return box;
  }

  function field(label, control) {
    return h('div', null, [h('label', null, label), control]);
  }

  function selectInput(_values, selected, bind, options) {
    var sel = h('select', { 'data-bind': bind }, options.map(function (o) {
      return h('option', { value: o.v, selected: o.v === selected }, o.t);
    }));
    return sel;
  }

  // 把编辑器里所有 data-bind 控件写回 draft
  function bindDraftValues() {
    var idEl = document.getElementById('cfg-id');
    if (idEl) {
      draft.id = idEl.value;
      draft.name = document.getElementById('cfg-name').value;
      draft.tideTurns = parseInt(document.getElementById('cfg-turns').value, 10) || 8;
      draft.paperCapacity = parseInt(document.getElementById('cfg-cap').value, 10) || 8;
      draft.paperWetnessMax = parseInt(document.getElementById('cfg-wet').value, 10) || 3;
      draft.columns = parseInt(document.getElementById('cfg-cols').value, 10) || 4;
      draft.rows = parseInt(document.getElementById('cfg-rows').value, 10) || 2;
      draft.commission = document.getElementById('cfg-commission').value;
    }
    document.querySelectorAll('[data-bind]').forEach(function (el) {
      var path = el.getAttribute('data-bind').split('.');
      var target = draft;
      for (var i = 0; i < path.length - 1; i++) target = target[path[i]];
      var key = path[path.length - 1];
      target[key] = el.value === '' && key === 'hidden' ? null : el.value;
    });
  }

  function previewCard() {
    var card = h('div', { class: 'card' });
    card.appendChild(h('h3', null, '纹路对照预览'));
    var wrap = h('div', { style: 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px' });
    E.GLYPHS.forEach(function (g) {
      wrap.appendChild(h('div', { style: 'text-align:center;font-size:11px', html: G.render(g, 'far', 52) + G.names[g] }));
    });
    card.appendChild(wrap);
    card.appendChild(h('p', { class: 'muted', style: 'font-size:12px;margin-top:10px' },
      '蓝色带波纹为远席水面折射效果；褐色为近席石刻凿边；紫色虚线为仅远席可见的隐纹。'));
    var hidden = h('div', { style: 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px' });
    E.HIDDEN_GLYPHS.forEach(function (g) {
      hidden.appendChild(h('div', { style: 'text-align:center;font-size:11px', html: G.render(g, 'hidden', 52) + G.names[g] }));
    });
    card.appendChild(hidden);
    return card;
  }

  function samplesCard() {
    var card = h('div', { class: 'card', style: 'margin-top:14px' });
    card.appendChild(h('h3', null, '岸边独立留样（' + (draft.samples ? draft.samples.length : 0) + ' 份）'));
    if (!draft.samples || !draft.samples.length) {
      card.appendChild(h('p', { class: 'muted' }, '当前样本没有独立留样，退潮后将无法核对。'));
      return card;
    }
    var list = h('div', null);
    draft.samples.forEach(function (smp) {
      list.appendChild(h('div', { class: 'sample-check-row' }, [
        h('div', { html: G.render(smp.glyph, smp.seat, 44) }),
        h('div', null, [
          h('div', null, [h('strong', null, smp.id + ' '), h('span', { class: 'tag ' + (smp.seat === 'far' ? '' : 'near-tag') },
            smp.seat === 'far' ? '远席' : '近席')]),
          h('div', { class: 'muted', style: 'font-size:12px' },
            '印模 ' + smp.moldId + ' · ' + G.names[smp.glyph] + (smp.hidden ? ' · 隐纹 ' + G.names[smp.hidden] : ''))
        ])
      ]));
    });
    card.appendChild(list);
    return card;
  }

  // ---------- 现场证据换证 ----------

  function renderEvidence(body) {
    var record = S.loadSample(E.DEFAULT_CONFIG);
    var cfg = record.config;
    var wrap = h('div', { class: 'safe-grid' });
    var bay = h('div', { class: 'evidence-bay' });
    bay.appendChild(h('h2', { style: 'color:var(--danger);margin-top:0' }, '现场证据换证区'));
    bay.appendChild(h('p', { class: 'muted' },
      '在分屏安全区内替换当前样本中的印模或独立留样。换证不直接改写历史对局，只影响此后从试映台/游戏界面开启的新局，全过程写入安全区审计。'));

    var moldPick = h('select', null, cfg.molds.map(function (m) {
      return h('option', { value: m.id }, m.id + '（' + (m.seat === 'far' ? '远席' : '近席') + '·' + G.names[m.glyph] + '）');
    }));
    var glyphPick = h('select', null, E.GLYPHS.map(function (g) {
      return h('option', { value: g }, G.names[g]);
    }));
    var hiddenPick = h('select', null, [{ v: '', t: '清除隐纹' }].concat(
      E.HIDDEN_GLYPHS.map(function (g) { return { v: g, t: G.names[g] }; })
    ).map(function (o) { return h('option', { value: o.v }, o.t); }));
    var reason = h('input', { placeholder: '换证事由（必填，留档）' });

    bay.appendChild(h('div', { class: 'swap-row' }, [h('label', null, '目标印模'), moldPick]));
    bay.appendChild(h('div', { class: 'swap-row' }, [h('label', null, '换成可见纹'), glyphPick]));
    bay.appendChild(h('div', { class: 'swap-row' }, [h('label', null, '换成隐纹'), hiddenPick]));
    bay.appendChild(h('div', { class: 'swap-row' }, [h('label', null, '事由'), reason]));

    var live = record.config;
    var preview = h('div', { id: 'evidence-preview', class: 'card' });
    function drawPreview() {
      var m = live.molds.filter(function (x) { return x.id === moldPick.value; })[0];
      if (!m) return;
      preview.innerHTML = '';
      preview.appendChild(h('h3', null, '换证后预览'));
      preview.appendChild(h('div', { html: G.render(glyphPick.value, m.seat, 72) }));
      preview.appendChild(h('p', { style: 'text-align:center;font-size:12px' },
        m.id + ' · ' + G.names[glyphPick.value] + (hiddenPick.value ? ' · ' + G.names[hiddenPick.value] : ' · 无隐纹')));
    }
    moldPick.addEventListener('change', drawPreview);
    glyphPick.addEventListener('change', drawPreview);
    hiddenPick.addEventListener('change', drawPreview);
    drawPreview();

    bay.appendChild(h('button', {
      class: 'btn danger', style: 'margin-top:8px',
      onclick: function () {
        if (!reason.value.trim()) return toast('请填写换证事由', 'error');
        var latest = S.loadSample(E.DEFAULT_CONFIG).config;
        var target = latest.molds.filter(function (x) { return x.id === moldPick.value; })[0];
        if (!target) return toast('目标印模已不存在', 'error');
        var changes = [{
          moldId: target.id,
          from: { glyph: target.glyph, hidden: target.hidden },
          to: { glyph: glyphPick.value, hidden: hiddenPick.value || null }
        }];
        target.glyph = glyphPick.value;
        target.hidden = hiddenPick.value || null;
        if (latest.samples) {
          latest.samples.forEach(function (smp) {
            if (smp.moldId === target.id) {
              smp.glyph = target.glyph;
              smp.hidden = target.hidden;
              changes.push({ sampleId: smp.id, synced: true });
            }
          });
        }
        S.saveSample(latest, '安全区现场证据换证');
        S.swapEvidence(changes, reason.value.trim());
        draft = E.clone(latest);
        toast('证据已替换并留档', 'success');
        mount(root, window.__safeOptions);
      }
    }, '执行换证并留档'));

    var side = h('div', null, [preview, quickAudit()]);
    wrap.appendChild(bay);
    wrap.appendChild(side);
    body.appendChild(wrap);
  }

  function quickAudit() {
    var card = h('div', { class: 'card', style: 'margin-top:14px' });
    card.appendChild(h('h3', null, '最近换证记录'));
    var list = h('div', { class: 'audit-list' });
    var items = S.listAudit().filter(function (a) { return a.action === 'evidence:swap'; }).slice(0, 5);
    if (!items.length) {
      card.appendChild(h('p', { class: 'muted' }, '暂无换证记录。'));
    } else {
      items.forEach(function (a) {
        list.appendChild(h('div', { class: 'audit-item evidence:swap' }, [
          h('div', null, '事由：' + a.reason),
          h('div', { class: 'audit-time' }, fmtTime(a.at))
        ]));
      });
      card.appendChild(list);
    }
    return card;
  }

  // ---------- 材料台账 ----------

  function renderLedger(body) {
    var card = h('div', { class: 'card' });
    card.appendChild(h('h2', null, '材料台账 · 追查每场盖印用过哪份材料'));
    var rows = S.listLedger();
    if (!rows.length) {
      card.appendChild(h('p', { class: 'muted' }, '还没有对局记录。从入口台或试映台开启一局后，材料会自动登记在此。'));
      body.appendChild(card);
      return;
    }
    var table = h('table', { class: 'ledger-table' });
    table.appendChild(h('thead', null, h('tr', null, [
      h('th', null, '对局'), h('th', null, '吸水纸'), h('th', null, '印模'),
      h('th', null, '留样'), h('th', null, '委托/得分'), h('th', null, '来源与时间')
    ])));
    var tb = h('tbody');
    rows.forEach(function (r) {
      tb.appendChild(h('tr', null, [
        h('td', null, [h('strong', null, r.configName), h('div', { class: 'muted' }, r.sessionId)]),
        h('td', null, [h('div', null, r.paperId), h('div', { class: 'muted' }, r.paperBatch)]),
        h('td', null, r.moldIds.join(', ')),
        h('td', null, (r.sampleIds || []).join(', ') || '—'),
        h('td', null, E.COMMISSION_LABELS[r.commission] + (r.score != null ? ' / ' + r.score + ' 分' : ' / 进行中')),
        h('td', null, [h('div', null, r.source || '—'), h('div', { class: 'muted' }, fmtTime(r.startedAt))])
      ]));
    });
    table.appendChild(tb);
    card.appendChild(table);
    card.appendChild(h('div', { class: 'lobby-actions' }, [
      h('button', {
        class: 'btn secondary small', onclick: function () {
          var blob = new Blob([JSON.stringify(S.exportAll(), null, 2)], { type: 'application/json' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'tidepool-material-ledger.json';
          a.click();
          URL.revokeObjectURL(a.href);
        }
      }, '导出台账 JSON')
    ]));
    body.appendChild(card);
  }

  // ---------- 审计 ----------

  function renderAudit(body) {
    var card = h('div', { class: 'card' });
    card.appendChild(h('h2', null, '分屏安全区审计流'));
    var items = S.listAudit();
    if (!items.length) {
      card.appendChild(h('p', { class: 'muted' }, '暂无审计事件。'));
    } else {
      var list = h('div', { class: 'audit-list' });
      items.forEach(function (a) {
        list.appendChild(h('div', { class: 'audit-item ' + a.action }, [
          h('div', null, [h('strong', null, a.action), ' — ' + (a.reason || a.source || a.configId || a.sessionId || '')]),
          h('div', { class: 'audit-time' }, fmtTime(a.at)),
          h('pre', { style: 'margin:6px 0 0;font-size:11px;white-space:pre-wrap;color:var(--muted)' },
            JSON.stringify(a.changes || a, null, 0))
        ]));
      });
      card.appendChild(list);
    }
    body.appendChild(card);
  }

  // ---------- 提示 ----------

  var toastTimer = null;
  function toast(msg, kind) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2600);
  }

  root.TideSafe = { mount: mount };
})(typeof self !== 'undefined' ? self : this);
