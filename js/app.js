/*
 * 主应用：路由 / 入口台 / 分屏海滩游戏界面 / 退潮结算 / 试映台
 */
(function (root) {
  'use strict';

  var E = root.TideEngine, S = root.TideStorage, G = root.TideGlyph, Safe = root.TideSafe;

  var viewRoot = document.getElementById('view-root');
  var state = null;
  var selectedMold = null;
  var claimPick = null; // 足迹委托：第一次点选的格位
  var previewConfig = null; // 非 null 时为试映台模式
  var toastTimer = null;

  // ---------- DOM 工具 ----------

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

  function toast(msg, kind) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2800);
  }

  function act(action, successMsg) {
    var res = E.dispatch(state, action);
    if (!res.ok) {
      toast(res.error, 'error');
      pushErrorLog(res.error);
      return null;
    }
    state = res.state;
    if (successMsg) toast(successMsg, 'success');
    if (state.tideState === 'out') {
      S.closeGame(state);
      route('play');
    } else {
      route('play', true);
    }
    return res;
  }

  function pushErrorLog(msg) {
    if (!state) return;
    state.log.push({ seq: state.log.length + 1, turn: state.turn, type: 'ui:reject', data: { message: msg }, at: Date.now() });
  }

  // ---------- 路由 ----------

  function route(name, keepSelection) {
    document.querySelectorAll('.nav-btn').forEach(function (b) {
      if (b.getAttribute('data-route') === name) b.classList.add('active');
      else b.classList.remove('active');
    });
    viewRoot.innerHTML = '';
    if (!keepSelection) {
      selectedMold = null;
      claimPick = null;
    }
    if (name === 'lobby') renderLobby();
    if (name === 'play') renderPlay();
    if (name === 'safe') {
      Safe.mount(viewRoot, {
        onPreview: function (cfg) {
          previewConfig = cfg;
          route('play');
        }
      });
    }
  }

  document.querySelectorAll('.nav-btn').forEach(function (b) {
    b.addEventListener('click', function () { route(b.getAttribute('data-route')); });
  });

  // ---------- 入口台 ----------

  function renderLobby() {
    var record = S.loadSample(E.DEFAULT_CONFIG);
    var cfg = record.config;
    var ledgerCount = S.listLedger().length;

    var hero = h('div', { class: 'lobby-hero' }, [
      h('h2', null, '潮池盖印 · 两席共纸的图形入口'),
      h('p', null, '两名玩家分立涨潮线两侧：远席在水面之上拾取海螺印模，纹路经折射晃动；近席在滩涂上拾取石刻印模，凿痕与海螺纹极为相像。全场只有一张吸水纸，唯有沾水后才能带过潮沟。'),
      h('p', null, '把纸先交给近席可留下完整拓片，却会抹去远席才看得见的紫色隐纹；先交给远席则拓片残缺、隐纹得以入纸。委托可能在中途更换：辨成对足迹，或保留最大连续图案。退潮后展开纸，对照岸边漏印的独立留样结算。')
    ]);

    var grid = h('div', { class: 'lobby-grid' });
    var info = h('div', { class: 'card' }, [
      h('h2', null, '当前现场样本'),
      h('div', { class: 'lobby-meta', html:
        '<div><b>样本：</b>' + cfg.name + '（' + cfg.id + '）</div>' +
        '<div><b>委托：</b>' + E.COMMISSION_LABELS[cfg.commission] + '</div>' +
        '<div><b>潮时：</b>' + cfg.tideTurns + ' 次压印　<b>纸面：</b>' + cfg.paperCapacity + ' 格（' + cfg.columns + '×' + cfg.rows + '）</div>' +
        '<div><b>印模：</b>' + cfg.molds.length + ' 件（远席 ' + cfg.molds.filter(function (m) { return m.seat === 'far'; }).length +
        ' / 近席 ' + cfg.molds.filter(function (m) { return m.seat === 'near'; }).length + '）</div>' +
        '<div><b>独立留样：</b>' + (cfg.samples ? cfg.samples.length : 0) + ' 份　<b>台账对局：</b>' + ledgerCount + ' 场</div>' +
        '<div class="muted">样本最近更新：' + (record.updatedAt ? new Date(record.updatedAt).toLocaleString('zh-CN', { hour12: false }) : '内置默认') + '</div>'
      }),
      h('div', { class: 'lobby-actions' }, [
        h('button', {
          class: 'btn', onclick: startNewGame
        }, '开启新一局（登记材料）'),
        h('button', {
          class: 'btn secondary', onclick: function () {
            if (state && state.tideState === 'in') {
              toast('回到进行中的对局', 'success');
              route('play');
            } else {
              toast('当前没有进行中的对局', 'error');
            }
          }
        }, '回到进行中对局'),
        h('button', { class: 'btn ghost', onclick: function () { route('safe'); } }, '前往分屏安全区')
      ])
    ]);

    var rules = h('div', { class: 'card' }, [
      h('h3', null, '操作与结算规则'),
      h('ul', { class: 'rule-list' }, [
        h('li', { html: '全场<b>仅一张吸水纸</b>，起始在岸边；任一席拾取后，另一席需等待换纸。' }),
        h('li', { html: '干纸不能过潮沟：换纸前必须先<b>沾水</b>，每次压印消耗一层湿度。' }),
        h('li', { html: '<b>近席先印</b>得到完整拓片（+2 质量分），但会抹去整张纸的隐纹。' }),
        h('li', { html: '<b>远席先印</b>拓片残缺，但可留下仅远席可见的隐纹（每份 +3）。' }),
        h('li', { html: '足迹委托：指认相邻且跨席的一对，配对正确 +5，错误 −2。' }),
        h('li', { html: '连续委托：按最大同纹连通区域计分，每格 +4。' }),
        h('li', { html: '退潮后展开纸张，与岸边<b>独立留样</b>逐格核对纹路与隐纹。' })
      ])
    ]);

    grid.appendChild(info);
    grid.appendChild(rules);
    viewRoot.appendChild(hero);
    viewRoot.appendChild(grid);
  }

  function startNewGame() {
    var cfg = E.clone(S.loadSample(E.DEFAULT_CONFIG).config);
    var err = E.validateConfig(cfg);
    if (err) { toast('样本配置有误：' + err, 'error'); return; }
    try {
      state = E.createGame(cfg, { source: previewConfig ? '试映台' : '入口台开局', paperBatch: '岸边标准吸水纸·批次A' });
      S.registerGame(state);
      previewConfig = null;
      selectedMold = null;
      claimPick = null;
      toast('材料已登记，对局开始', 'success');
      route('play');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  // ---------- 游戏界面 ----------

  function renderPlay() {
    if (previewConfig) return renderPreview();
    if (!state) {
      viewRoot.appendChild(h('div', { class: 'card' }, [
        h('h2', null, '还没有进行中的对局'),
        h('p', { class: 'muted' }, '从入口台开启新一局，或先到分屏安全区编辑样本。'),
        h('div', { class: 'lobby-actions' }, [
          h('button', { class: 'btn', onclick: startNewGame }, '开启新一局'),
          h('button', { class: 'btn ghost', onclick: function () { route('safe'); } }, '分屏安全区')
        ])
      ]));
      return;
    }

    // 顶部状态条
    var head = h('div', { class: 'play-head' }, [
      h('div', null, [
        h('h2', { style: 'margin:0 0 4px' }, state.configName + (state.tideState === 'out' ? ' · 已退潮' : '')),
        h('div', { class: 'muted', style: 'font-size:12px' },
          '对局 ' + state.sessionId + ' · 吸水纸 ' + state.paper.id)
      ]),
      commissionBlock()
    ]);
    viewRoot.appendChild(head);

    var strip = h('div', { class: 'status-strip' }, [
      stat('潮时', (state.tideState === 'out' ? '已退潮' : (state.turn - 1) + ' / ' + state.tideTurns)),
      stat('纸面余量', E.availableCapacity(state) + ' 格'),
      stat('湿度', state.paper.wetness + ' / ' + state.paper.wetnessMax),
      stat('纸张位置', state.paper.holder === null ? '岸边' : (state.paper.holder === 'far' ? '远席手中' : '近席手中')),
      stat('隐纹', state.hiddenErased ? '已被抹去' : (state.settlement ? state.settlement.hiddenCount + ' 份入纸' : '未抹去')),
      h('div', { style: 'flex:1' }),
      h('button', {
        class: 'btn warn', disabled: state.tideState === 'out',
        onclick: function () {
          if (!confirm('现在退潮结算？未用完的潮时将作废。')) return;
          act({ type: 'tideOut' }, '退潮，开始结算');
        }
      }, '退潮结算')
    ]);
    viewRoot.appendChild(strip);

    if (state.tideState === 'out') {
      viewRoot.appendChild(renderSettlement());
      return;
    }

    var beach = h('div', { class: 'beach' });
    beach.appendChild(seatPanel('far'));
    beach.appendChild(channelPanel());
    beach.appendChild(seatPanel('near'));
    viewRoot.appendChild(beach);

    var cols = h('div', { class: 'play-cols' }, [
      hintPanel(),
      logPanel()
    ]);
    viewRoot.appendChild(cols);
  }

  function stat(label, value) {
    return h('div', { class: 'stat' }, [h('span', { class: 'muted' }, label + '：'), h('b', null, value)]);
  }

  function commissionBlock() {
    var box = h('div', { class: 'commission-switch' }, [
      h('span', { class: 'muted', style: 'font-size:13px' }, '委托：'),
      h('div', { class: 'seg' }, E.COMMISSIONS.map(function (c) {
        return h('button', {
          class: state.commission === c ? 'active' : '',
          disabled: state.tideState === 'out',
          onclick: function () {
            if (c === state.commission) return;
            var res = act({ type: 'changeCommission', commission: c }, '委托已更换为「' + E.COMMISSION_LABELS[c] + '」');
            if (res && c === 'continuity') toast('原足迹指认记录保留但不再计分', 'success');
          }
        }, E.COMMISSION_LABELS[c]);
      }))
    ]);
    return box;
  }

  function seatPanel(seat) {
    var panel = h('div', { class: 'seat ' + seat });
    var holder = state.paper.holder === seat;
    var left = h('div');
    left.appendChild(h('div', { class: 'seat-title' }, [
      h('h3', null, seat === 'far' ? '上屏 · 远席（涨潮线外 · 海螺）' : '下屏 · 近席（潮沟内 · 石刻）'),
      h('span', { class: 'holder-badge' + (holder ? ' active' : '') },
        holder ? '持纸中' : '未持纸')
    ]));

    var grid = h('div', { class: 'mold-grid' });
    E.moldsAt(state, seat).forEach(function (m) {
      var card = h('div', {
        class: 'mold-card' + (m.used ? ' used' : '') + (selectedMold === m.id ? ' selected' : ''),
        onclick: function () {
          if (m.used) return toast('印模 ' + m.id + ' 已压印过', 'error');
          if (!holder) return toast('吸水纸不在本席，请先换纸', 'error');
          selectedMold = selectedMold === m.id ? null : m.id;
          claimPick = null;
          route('play', true);
        }
      });
      card.appendChild(h('div', { class: 'mold-id' }, m.id));
      card.appendChild(h('div', { html: G.render(m.glyph, seat, 56) }));
      card.appendChild(h('div', { class: 'mold-glyph-name' }, G.names[m.glyph]));
      if (seat === 'far') {
        card.appendChild(h('div', { class: 'hidden-hint' },
          state.hiddenErased ? '隐纹已抹' : (m.hidden ? '暗记：' + G.names[m.hidden] : '无暗记')));
      } else {
        card.appendChild(h('div', { class: 'muted', style: 'font-size:11px' },
          m.pairWith ? '配对 ' + m.pairWith : '未设配对'));
      }
      if (m.used) card.appendChild(h('div', { class: 'stamp-done' }, '已盖印'));
      grid.appendChild(card);
    });
    left.appendChild(grid);

    var right = paperPanel(seat);
    panel.appendChild(left);
    panel.appendChild(right);
    return panel;
  }

  function paperPanel(seat) {
    var box = h('div', { class: 'paper-panel' });
    var holder = state.paper.holder === seat;
    box.appendChild(h('h4', null, [
      h('span', null, '吸水纸纸面（' + state.columns + '×' + state.rows + '）'),
      h('span', { class: holder ? 'tag ok-tag' : 'tag' }, holder ? '本席可压印' : '旁观')
    ]));
    var grid = h('div', {
      class: 'paper-grid',
      style: 'grid-template-columns:repeat(' + state.columns + ',1fr)'
    });
    state.cells.forEach(function (cell) {
      grid.appendChild(paperCell(cell, seat));
    });
    box.appendChild(grid);

    if (state.commission === 'pairs' && state.tideState === 'in') {
      box.appendChild(h('p', { class: 'muted', style: 'font-size:11px;margin:8px 0 0' },
        claimPick === null
          ? '足迹委托：点两张相邻且跨席的拓片进行配对指认'
          : '已选第 ' + claimPick + ' 格，再点一格完成指认（点同一格取消）'));
    }
    return box;
  }

  function paperCell(cell, seat) {
    var el = h('div', { class: 'paper-cell' + (cell.impression ? ' filled' : '') + (claimPick === cell.index ? ' in-claim' : '') });
    el.appendChild(h('span', { class: 'cell-no' }, '#' + cell.index));
    if (!cell.impression) {
      if (selectedMold && state.paper.holder === seat) el.classList.add('claimable');
      el.addEventListener('click', function () {
        if (!selectedMold) return toast('先在本席选择一个印模', 'error');
        if (state.paper.holder !== seat) return toast('纸不在本席', 'error');
        var res = act({ type: 'stamp', moldId: selectedMold, cellIndex: cell.index }, '压印完成');
        if (res) {
          selectedMold = null;
          if (res.event.quality === 'full') toast('完整拓片！但隐纹已被近席首印抹去', 'success');
          if (res.event.hiddenCaptured) toast('隐纹「' + G.names[res.event.hiddenCaptured] + '」已入纸', 'success');
        }
      });
      el.appendChild(h('span', { class: 'muted', style: 'font-size:11px' }, '空格'));
      return el;
    }
    el.appendChild(h('div', { html: G.render(cell.glyph, cell.seat, 48) }));
    el.appendChild(h('div', {
      class: 'quality-flag ' + (cell.quality === 'full' ? 'quality-full' : 'quality-partial')
    }, cell.quality === 'full' ? '完整' : '残缺'));
    if (cell.hiddenCaptured) {
      el.appendChild(h('div', { class: 'hidden-mark', html: '◌ ' + G.names[cell.hiddenCaptured] }));
    }
    var claim = claimOf(cell.index);
    if (claim) {
      el.appendChild(h('div', { class: 'pair-line ' + (claim.correct ? 'pair-ok' : 'pair-bad') },
        (claim.correct ? '✓ 配对' : '✗ 误配') + ' #' + claim.cells.filter(function (c) { return c !== cell.index; })[0]));
    }
    if (state.commission === 'pairs' && state.tideState === 'in') {
      el.addEventListener('click', function () {
        if (claimPick === null) { claimPick = cell.index; route('play', true); return; }
        if (claimPick === cell.index) { claimPick = null; route('play', true); return; }
        var res = act({ type: 'claimPair', cellA: claimPick, cellB: cell.index });
        claimPick = null;
        if (res) toast(res.event.correct ? '指认正确，配对成立（+5）' : '指认错误（−2），记录在案', res.event.correct ? 'success' : 'error');
      });
    }
    return el;
  }

  function claimOf(index) {
    for (var i = 0; i < state.pairClaims.length; i++) {
      if (state.pairClaims[i].cells.includes(index)) return state.pairClaims[i];
    }
    return null;
  }

  function channelPanel() {
    var p = state.paper;
    var channel = h('div', { class: 'tide-channel' });
    var dots = h('div', { class: 'wet-dots' });
    for (var i = 0; i < p.wetnessMax; i++) {
      dots.appendChild(h('i', { class: i < p.wetness ? 'on' : '' }));
    }
    var sheet = h('div', { class: 'paper-sheet' + (p.wetness > 0 ? ' wet' : '') }, [
      h('div', null, p.id),
      dots
    ]);
    channel.appendChild(h('span', { class: 'channel-label' }, '潮沟 · 吸水纸托盘'));
    channel.appendChild(h('div', { class: 'paper-tray' }, [
      sheet,
      h('div', { style: 'font-size:12px;line-height:1.7' }, [
        h('div', null, '位置：' + (p.holder === null ? '岸边' : (p.holder === 'far' ? '远席' : '近席'))),
        h('div', null, '湿度：' + p.wetness + ' / ' + p.wetnessMax + '（每次压印 −1，干纸不能过沟）')
      ])
    ]));

    var actions = h('div', { class: 'channel-actions' });
    actions.appendChild(h('button', {
      class: 'btn small', disabled: p.holder !== null || state.tideState === 'out',
      onclick: function () { act({ type: 'takePaper', seat: 'far' }, '远席拾取吸水纸'); }
    }, '远席取纸'));
    actions.appendChild(h('button', {
      class: 'btn small', disabled: p.holder !== null || state.tideState === 'out',
      onclick: function () { act({ type: 'takePaper', seat: 'near' }, '近席拾取吸水纸'); }
    }, '近席取纸'));
    actions.appendChild(h('button', {
      class: 'btn small secondary', disabled: p.holder === null || p.wetness <= 0 || state.tideState === 'out',
      onclick: function () {
        var to = p.holder === 'far' ? 'near' : 'far';
        act({ type: 'passPaper', toSeat: to }, '湿纸带过潮沟，交至' + (to === 'far' ? '远席' : '近席'));
      }
    }, '换纸过沟 →'));
    actions.appendChild(h('button', {
      class: 'btn small secondary', disabled: p.holder === null || p.wetness >= p.wetnessMax || state.tideState === 'out',
      onclick: function () { act({ type: 'dipWater' }, '纸面沾水，湿度 +1'); }
    }, '沾水'));
    actions.appendChild(h('button', {
      class: 'btn small ghost', disabled: p.holder === null || state.tideState === 'out',
      onclick: function () { act({ type: 'returnPaper' }, '纸已放回岸边'); }
    }, '放回岸边'));
    channel.appendChild(actions);
    return channel;
  }

  function hintPanel() {
    var seat = state.paper.holder;
    var hints = [];
    if (seat === null) hints.push('纸在岸边：由远席或近席先取纸。');
    if (seat && state.paper.wetness === 0) hints.push('纸面干燥：先沾水才能压印或过潮沟。');
    if (seat === 'far' && !state.nearFirstPrinted && !state.farFirstPrinted) {
      hints.push('这是全纸第一印：远席先印将留下隐纹，但拓片残缺。');
    }
    if (seat === 'near' && !state.nearFirstPrinted && !state.farFirstPrinted) {
      hints.push('这是全纸第一印：近席先印得完整拓片，但整纸隐纹会被抹去。');
    }
    if (state.commission === 'pairs') hints.push('足迹委托：压印后在纸面点选相邻跨席的两格指认配对。');
    if (state.commission === 'continuity') hints.push('连续委托：同纹路相邻格位组成连通区域，退潮时取最大区域。');
    return h('div', { class: 'card' }, [
      h('h3', null, '当下提示'),
      h('ul', { class: 'rule-list' }, hints.map(function (t) { return h('li', null, t); }))
    ]);
  }

  function logPanel() {
    var box = h('div', { class: 'card log-panel' });
    box.appendChild(h('h3', { style: 'position:sticky;top:0;background:#fff;padding-bottom:6px' }, '操作流水'));
    var typeName = {
      'game:start': '开局', 'paper:take': '取纸', 'paper:pass': '换纸过沟',
      'paper:return': '纸回岸边', 'paper:dip': '沾水', 'mold:stamp': '压印',
      'pair:claim': '配对指认', 'commission:change': '更换委托',
      'tide:out': '退潮', 'settlement': '结算', 'ui:reject': '操作被拒'
    };
    state.log.slice().reverse().forEach(function (l) {
      var d = l.data;
      var text = typeName[l.type] || l.type;
      if (l.type === 'mold:stamp') text += '：' + d.moldId + ' → 格#' + d.cell + '（' + (d.quality === 'full' ? '完整' : '残缺') + (d.hiddenCaptured ? '，隐纹入纸' : '') + '）';
      if (l.type === 'paper:pass') text += '：' + d.from + ' → ' + d.to;
      if (l.type === 'paper:take') text += '：' + d.seat;
      if (l.type === 'pair:claim') text += '：格#' + d.cells.join(' 与 #') + (d.correct ? '（正确）' : '（错误）');
      if (l.type === 'commission:change') text += '：' + E.COMMISSION_LABELS[d.from] + ' → ' + E.COMMISSION_LABELS[d.to];
      if (l.type === 'ui:reject') text += '：' + d.message;
      box.appendChild(h('div', { class: 'log-line' + (l.type === 'ui:reject' ? ' error-line' : '') }, [
        h('span', { class: 'log-seq' }, 'T' + l.turn + ' #' + l.seq),
        document.createTextNode(text)
      ]));
    });
    return box;
  }

  // ---------- 退潮结算：展开纸 + 独立留样核对 ----------

  function renderSettlement() {
    var st = state.settlement;
    var wrap = h('div', null);
    var banner = h('div', { class: 'preview-banner' }, [
      h('div', null, [
        h('strong', { style: 'font-size:16px' }, '退潮 · 展开交回的吸水纸'),
        h('div', { style: 'font-size:12px;opacity:.9' },
          '委托：' + E.COMMISSION_LABELS[st.commission] + ' · 吸水纸 ' + state.paper.id)
      ]),
      h('div', null, [
        h('button', { class: 'btn small secondary', style: 'margin-right:8px', onclick: function () { route('safe'); } }, '查材料台账'),
        h('button', { class: 'btn small', onclick: startNewGame }, '再来一局')
      ])
    ]);
    wrap.appendChild(banner);

    var grid = h('div', { class: 'settle-wrap' });

    // 左：展开的纸
    var paper = h('div', { class: 'unfold-paper' });
    paper.appendChild(h('h3', { style: 'margin-top:0' }, '纸面拓片展开图'));
    var pg = h('div', { class: 'paper-grid', style: 'grid-template-columns:repeat(' + state.columns + ',1fr);margin-bottom:14px' });
    state.cells.forEach(function (cell) {
      var el = h('div', { class: 'paper-cell filled' });
      el.appendChild(h('span', { class: 'cell-no' }, '#' + cell.index));
      if (cell.impression) {
        el.appendChild(h('div', { html: G.render(cell.glyph, cell.seat, 52) }));
        el.appendChild(h('div', { class: 'quality-flag ' + (cell.quality === 'full' ? 'quality-full' : 'quality-partial') },
          cell.quality === 'full' ? '完整' : '残缺'));
        if (cell.hiddenCaptured) el.appendChild(h('div', { class: 'hidden-mark' }, '◌ ' + G.names[cell.hiddenCaptured]));
        var claim = claimOf(cell.index);
        if (claim) el.appendChild(h('div', { class: 'pair-line ' + (claim.correct ? 'pair-ok' : 'pair-bad') },
          (claim.correct ? '✓' : '✗') + ' 配对 #' + claim.cells.filter(function (c) { return c !== cell.index; })[0]));
      } else {
        el.appendChild(h('span', { class: 'muted', style: 'font-size:11px' }, '未盖印'));
      }
      pg.appendChild(el);
    });
    paper.appendChild(pg);

    // 分数明细
    paper.appendChild(h('h4', null, '结算明细'));
    paper.appendChild(scoreRow('完整拓片 × ' + st.fullCount, st.qualityBonus, '每份 +2'));
    paper.appendChild(scoreRow('隐纹入纸 × ' + st.hiddenCount, st.hiddenBonus, '每份 +3' + (st.hiddenErased ? '（近席首印曾抹隐纹）' : '')));
    if (st.commission === 'pairs') {
      var correct = st.pairResults.filter(function (p) { return p.correct; }).length;
      var wrong = st.pairResults.length - correct;
      paper.appendChild(scoreRow('配对正确 × ' + correct, correct * 5, '每对 +5'));
      paper.appendChild(scoreRow('配对错误 × ' + wrong, wrong * -2, '每对 −2'));
    } else {
      paper.appendChild(scoreRow('最大连续「' + (st.continuity.glyph ? G.names[st.continuity.glyph] : '—') + '」× ' + st.continuity.runLength,
        st.continuityScore, '每格 +4，格位 #' + st.continuity.cells.join('、#')));
    }
    paper.appendChild(h('div', { class: 'score-row total' }, [
      h('span', null, '总分'), h('span', null, st.score + ' 分')
    ]));
    grid.appendChild(paper);

    // 右：岸边独立留样核对
    var checkCard = h('div', { class: 'card' });
    checkCard.appendChild(h('h3', { style: 'margin-top:0' }, '岸边漏印 · 独立留样核对'));
    var checks = E.verifyWithSamples(state);
    if (!checks.length) {
      checkCard.appendChild(h('p', { class: 'muted' }, '本样本没有独立留样。'));
    } else {
      checks.forEach(function (c) {
        var sample = state.samples.filter(function (s) { return s.moldId === c.moldId; })[0];
        var glyphOk = c.glyphMatch === true, hiddenOk = c.hiddenMatch === true;
        checkCard.appendChild(h('div', { class: 'sample-check-row' }, [
          h('div', { html: G.render(c.glyphMatch === null ? null : sample.glyph, sample ? sample.seat : 'far', 46) }),
          h('div', { style: 'flex:1' }, [
            h('div', null, [h('strong', null, (sample ? sample.id : '?') + ' / 格#' + c.cell), ' ',
              h('span', { class: 'tag ' + (sample && sample.seat === 'near' ? 'near-tag' : '') }, sample ? (sample.seat === 'far' ? '远席留样' : '近席留样') : '—')]),
            h('div', { style: 'font-size:12px' }, [
              h('span', { class: glyphOk ? 'match-ok' : 'match-bad' }, glyphOk ? '✓ 纹路相符' : '✗ 纹路不符'),
              document.createTextNode('　'),
              h('span', { class: hiddenOk ? 'match-ok' : (c.hiddenExpected ? 'match-bad' : 'match-na') },
                !c.hiddenExpected ? '— 留样无隐纹' : (hiddenOk ? '✓ 隐纹相符' : '✗ 隐纹缺失（期望 ' + G.names[c.hiddenExpected] + '）'))
            ]),
            h('div', { class: 'muted', style: 'font-size:11px' }, sample ? sample.note : '')
          ])
        ]));
      });
    }
    checkCard.appendChild(h('div', { class: 'lobby-actions', style: 'margin-top:10px' }, [
      h('button', {
        class: 'btn secondary small', onclick: function () {
          var report = {
            sessionId: state.sessionId, paperId: state.paper.id,
            commission: state.commission, settlement: st,
            sampleCheck: checks, log: state.log
          };
          var blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = state.sessionId + '-settlement.json';
          a.click();
          URL.revokeObjectURL(a.href);
        }
      }, '下载结算报告 JSON')
    ]));
    grid.appendChild(checkCard);
    wrap.appendChild(grid);
    return wrap;
  }

  function scoreRow(label, value, note) {
    return h('div', { class: 'score-row' }, [
      h('span', null, label + (note ? '　' : '')),
      h('span', { class: value >= 0 ? 'plus' : 'minus' },
        (value >= 0 ? '+' : '') + value + (note ? ' 分　' + note : ' 分'))
    ]);
  }

  // ---------- 试映台 ----------

  function renderPreview() {
    var cfg = previewConfig;
    var banner = h('div', { class: 'preview-banner' }, [
      h('div', null, [
        h('strong', { style: 'font-size:16px' }, '试映台 · 检验安全区样本'),
        h('div', { style: 'font-size:12px;opacity:.9' },
          '样本 ' + cfg.id + ' 尚未登记为正式材料；点「正式开局」才写入材料台账。')
      ]),
      h('div', null, [
        h('button', {
          class: 'btn small', style: 'margin-right:8px',
          onclick: function () { previewConfig = null; route('safe'); }
        }, '← 返回安全区'),
        h('button', {
          class: 'btn small secondary', onclick: function () {
            state = E.createGame(E.clone(cfg), { source: '试映台转正式开局' });
            S.registerGame(state);
            previewConfig = null;
            toast('试映样本已转为正式对局并登记台账', 'success');
            route('play');
          }
        }, '正式开局（登记台账）')
      ])
    ]);
    viewRoot.appendChild(banner);

    // 试映台用临时 state 渲染海滩，不写台账、不污染进行中的对局
    var previewState = E.createGame(E.clone(cfg), { source: '试映台临时预览' });
    viewRoot.appendChild(buildPreviewBeach(previewState));
  }

  function buildPreviewBeach(ps) {
    var beach = h('div', { class: 'beach' });
    ['far', 'near'].forEach(function (seat) {
      var panel = h('div', { class: 'seat ' + seat });
      var left = h('div');
      left.appendChild(h('div', { class: 'seat-title' }, [
        h('h3', null, seat === 'far' ? '上屏 · 远席印模（折射预览）' : '下屏 · 近席印模（石刻预览）')
      ]));
      var grid = h('div', { class: 'mold-grid' });
      E.moldsAt(ps, seat).forEach(function (m) {
        var card = h('div', { class: 'mold-card' });
        card.appendChild(h('div', { class: 'mold-id' }, m.id));
        card.appendChild(h('div', { html: G.render(m.glyph, seat, 56) }));
        card.appendChild(h('div', { class: 'mold-glyph-name' }, G.names[m.glyph]));
        card.appendChild(h('div', { class: 'muted', style: 'font-size:11px' },
          (m.pairWith ? '配对 ' + m.pairWith : '无配对') + (seat === 'far' && m.hidden ? ' · 暗记 ' + G.names[m.hidden] : '')));
        grid.appendChild(card);
      });
      left.appendChild(grid);

      var paperBox = h('div', { class: 'paper-panel' });
      paperBox.appendChild(h('h4', null, '空白纸面规格（' + ps.columns + '×' + ps.rows + '，' + ps.paperCapacity + ' 格）'));
      var pg = h('div', { class: 'paper-grid', style: 'grid-template-columns:repeat(' + ps.columns + ',1fr)' });
      ps.cells.forEach(function (c) {
        pg.appendChild(h('div', { class: 'paper-cell' }, h('span', { class: 'cell-no' }, '#' + c.index)));
      });
      paperBox.appendChild(pg);
      panel.appendChild(left);
      panel.appendChild(paperBox);
      beach.appendChild(panel);
      if (seat === 'far') {
        beach.appendChild(h('div', { class: 'tide-channel' }, [
          h('span', { class: 'channel-label' }, '潮沟（试映）'),
          h('span', { style: 'font-size:12px' },
            '湿纸上限 ' + ps.paperWetnessMax + ' · 潮时 ' + ps.tideTurns +
            ' 次压印 · 委托 ' + E.COMMISSION_LABELS[ps.commission])
        ]));
      }
    });
    return beach;
  }

  // ---------- 启动 ----------
  route('lobby');
})(typeof self !== 'undefined' ? self : this);
