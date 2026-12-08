/*
 * 分屏海滩的潮池盖印 —— 纯逻辑引擎
 * 不依赖 DOM / 存储，可在 Node 与浏览器中运行。
 * UMD 导出：浏览器挂到 window.TideEngine，Node 下 module.exports。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TideEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.0.0';

  var GLYPHS = ['spiral', 'rib', 'fan', 'scale', 'whorl', 'ridge', 'dotring', 'crescent'];
  var HIDDEN_GLYPHS = ['h-dotring', 'h-spiral', 'h-fan', 'h-crescent'];
  var SEATS = ['far', 'near'];
  var COMMISSIONS = ['pairs', 'continuity'];
  var COMMISSION_LABELS = { pairs: '辨成对足迹', continuity: '保留最大连续图案' };

  var DEFAULT_CONFIG = Object.freeze({
    id: 'act-1',
    name: '第一幕 · 潮池初印',
    tideTurns: 8,
    paperCapacity: 8,
    paperWetnessMax: 3,
    columns: 4,
    rows: 2,
    commission: 'pairs',
    molds: [
      { id: 'M-F1', seat: 'far',  glyph: 'spiral',  hidden: 'h-dotring', pairWith: 'M-N1' },
      { id: 'M-F2', seat: 'far',  glyph: 'rib',     hidden: 'h-fan',     pairWith: 'M-N2' },
      { id: 'M-F3', seat: 'far',  glyph: 'fan',     hidden: 'h-spiral',  pairWith: 'M-N3' },
      { id: 'M-F4', seat: 'far',  glyph: 'scale',   hidden: 'h-crescent',pairWith: 'M-N4' },
      { id: 'M-N1', seat: 'near', glyph: 'spiral',  hidden: 'h-dotring', pairWith: 'M-F1' },
      { id: 'M-N2', seat: 'near', glyph: 'rib',     hidden: 'h-fan',     pairWith: 'M-F2' },
      { id: 'M-N3', seat: 'near', glyph: 'fan',     hidden: 'h-spiral',  pairWith: 'M-F3' },
      { id: 'M-N4', seat: 'near', glyph: 'ridge',   hidden: 'h-crescent',pairWith: 'M-F4' }
    ],
    samples: [
      { id: 'S-01', moldId: 'M-F1', glyph: 'spiral',  hidden: 'h-dotring', seat: 'far',  note: '远席 · 海螺 · 折射留样' },
      { id: 'S-02', moldId: 'M-F2', glyph: 'rib',     hidden: 'h-fan',     seat: 'far',  note: '远席 · 海螺 · 折射留样' },
      { id: 'S-03', moldId: 'M-F3', glyph: 'fan',     hidden: 'h-spiral',  seat: 'far',  note: '远席 · 海螺 · 折射留样' },
      { id: 'S-04', moldId: 'M-F4', glyph: 'scale',   hidden: 'h-crescent',seat: 'far',  note: '远席 · 海螺 · 折射留样' },
      { id: 'S-05', moldId: 'M-N1', glyph: 'spiral',  hidden: 'h-dotring', seat: 'near', note: '近席 · 石刻 · 漏印留样' },
      { id: 'S-06', moldId: 'M-N2', glyph: 'rib',     hidden: 'h-fan',     seat: 'near', note: '近席 · 石刻 · 漏印留样' },
      { id: 'S-07', moldId: 'M-N3', glyph: 'fan',     hidden: 'h-spiral',  seat: 'near', note: '近席 · 石刻 · 漏印留样' },
      { id: 'S-08', moldId: 'M-N4', glyph: 'ridge',   hidden: 'h-crescent',seat: 'near', note: '近席 · 石刻 · 漏印留样' }
    ]
  });

  // ---------- 基础工具 ----------

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function uid(prefix) {
    return prefix + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }

  function fail(state, message) {
    return { ok: false, error: message, state: state };
  }

  function ok(state, event) {
    return { ok: true, state: state, event: event };
  }

  function validateConfig(config) {
    if (!config || typeof config !== 'object') return '配置缺失';
    if (!Array.isArray(config.molds) || config.molds.length === 0) return '配置中没有印模';
    if (!SEATS.includes(config.commission === undefined ? 'pairs' : config.commission) &&
        !COMMISSIONS.includes(config.commission)) {
      return '委托类型无效';
    }
    var seen = {};
    for (var i = 0; i < config.molds.length; i++) {
      var m = config.molds[i];
      if (!m.id) return '存在没有编号的印模';
      if (seen[m.id]) return '印模编号重复：' + m.id;
      seen[m.id] = true;
      if (!SEATS.includes(m.seat)) return '印模 ' + m.id + ' 的席别无效';
      if (!GLYPHS.includes(m.glyph)) return '印模 ' + m.id + ' 的纹路无效';
    }
    if (config.commission && !COMMISSIONS.includes(config.commission)) return '委托类型无效';
    return null;
  }

  // ---------- 开局 ----------

  function createGame(inputConfig, materialInfo) {
    var config = clone(inputConfig || DEFAULT_CONFIG);
    var err = validateConfig(config);
    if (err) throw new Error(err);
    if (!config.commission) config.commission = 'pairs';
    config.tideTurns = config.tideTurns || 8;
    config.paperCapacity = config.paperCapacity || 8;
    config.paperWetnessMax = config.paperWetnessMax || 3;
    config.columns = config.columns || 4;
    config.rows = config.rows || 2;

    var now = Date.now();
    var paperId = (materialInfo && materialInfo.paperId) || uid('PAPER');
    var state = {
      version: VERSION,
      sessionId: uid('SESSION'),
      configId: config.id || 'custom',
      configName: config.name || '自定义样本',
      material: {
        paperId: paperId,
        paperBatch: (materialInfo && materialInfo.paperBatch) || '岸边标准吸水纸',
        moldIds: config.molds.map(function (m) { return m.id; }),
        sampleIds: (config.samples || []).map(function (s) { return s.id; }),
        source: (materialInfo && materialInfo.source) || '试映台开局'
      },
      commission: config.commission,
      columns: config.columns,
      rows: config.rows,
      samples: clone(config.samples || []),
      turn: 1,
      tideTurns: config.tideTurns,
      tideState: 'in', // in 涨潮 | out 退潮
      paper: {
        id: paperId,
        wetness: 0,
        wetnessMax: config.paperWetnessMax,
        capacity: config.paperCapacity,
        holder: null, // null 在岸边 | far | near
      },
      molds: config.molds.map(function (m) {
        return {
          id: m.id, seat: m.seat, glyph: m.glyph,
          hidden: m.hidden || null, pairWith: m.pairWith || null, used: false
        };
      }),
      cells: [],
      pairClaims: [],
      hiddenErased: false,
      nearFirstPrinted: false,
      farFirstPrinted: false,
      log: [],
      settlement: null,
      createdAt: now
    };
    for (var c = 0; c < config.paperCapacity; c++) {
      state.cells.push({
        index: c,
        impression: null,
        moldId: null,
        seat: null,
        glyph: null,
        hiddenCaptured: null,
        quality: null
      });
    }
    pushLog(state, 'game:start', {
      configId: state.configId, paperId: paperId,
      commission: state.commission, source: state.material.source
    });
    return state;
  }

  function pushLog(state, type, data) {
    state.log.push({ seq: state.log.length + 1, turn: state.turn, type: type, data: data || {}, at: Date.now() });
  }

  function findMold(state, moldId) {
    for (var i = 0; i < state.molds.length; i++) {
      if (state.molds[i].id === moldId) return state.molds[i];
    }
    return null;
  }

  // ---------- 动作派发 ----------

  function dispatch(state, action) {
    if (!action || typeof action.type !== 'string') return fail(state, '动作格式无效');
    if (state.tideState === 'out') return fail(state, '已经退潮，本局已结算');
    switch (action.type) {
      case 'takePaper': return takePaper(state, action.seat);
      case 'passPaper': return passPaper(state, action.toSeat);
      case 'returnPaper': return returnPaper(state);
      case 'dipWater': return dipWater(state);
      case 'stamp': return stamp(state, action.moldId, action.cellIndex);
      case 'claimPair': return claimPair(state, action.cellA, action.cellB);
      case 'changeCommission': return changeCommission(state, action.commission);
      case 'tideOut': return tideOut(state);
      default: return fail(state, '未知动作：' + action.type);
    }
  }

  // 把纸从岸边取到某一席
  function takePaper(state, seat) {
    if (!SEATS.includes(seat)) return fail(state, '席别无效');
    if (state.paper.holder !== null) return fail(state, '吸水纸不在岸边，无法拾取');
    state.paper.holder = seat;
    pushLog(state, 'paper:take', { seat: seat, paperId: state.paper.id });
    return ok(state, { type: 'paper:take', seat: seat });
  }

  // 两席之间实际换纸（过潮沟）：必须湿纸才能带过潮沟
  function passPaper(state, toSeat) {
    if (!SEATS.includes(toSeat)) return fail(state, '目标席别无效');
    if (state.paper.holder === null) return fail(state, '吸水纸还在岸边，请先拾取');
    if (state.paper.holder === toSeat) return fail(state, '吸水纸已经在该席');
    if (state.paper.wetness <= 0) return fail(state, '干纸无法带过潮沟，请先沾水');
    var from = state.paper.holder;
    state.paper.holder = toSeat;
    pushLog(state, 'paper:pass', { from: from, to: toSeat, paperId: state.paper.id, wetness: state.paper.wetness });
    return ok(state, { type: 'paper:pass', from: from, to: toSeat });
  }

  function returnPaper(state) {
    if (state.paper.holder === null) return fail(state, '吸水纸已在岸边');
    var from = state.paper.holder;
    state.paper.holder = null;
    pushLog(state, 'paper:return', { from: from, paperId: state.paper.id });
    return ok(state, { type: 'paper:return', from: from });
  }

  function dipWater(state) {
    if (state.paper.holder === null) return fail(state, '纸在岸边，无法沾水');
    if (state.paper.wetness >= state.paper.wetnessMax) return fail(state, '纸面已浸透，无需再沾水');
    state.paper.wetness += 1;
    pushLog(state, 'paper:dip', { seat: state.paper.holder, wetness: state.paper.wetness });
    return ok(state, { type: 'paper:dip', wetness: state.paper.wetness });
  }

  function stamp(state, moldId, cellIndex) {
    if (state.paper.holder === null) return fail(state, '吸水纸还在岸边，无法压印');
    var mold = findMold(state, moldId);
    if (!mold) return fail(state, '印模不存在：' + moldId);
    if (mold.seat !== state.paper.holder) {
      return fail(state, '印模 ' + moldId + ' 不在持纸的这一席，请先换纸');
    }
    if (mold.used) return fail(state, '印模 ' + moldId + ' 已经压印过');
    if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= state.cells.length) {
      return fail(state, '纸面格位无效');
    }
    var cell = state.cells[cellIndex];
    if (cell.impression) return fail(state, '该格位已经有拓片');
    if (state.paper.wetness <= 0) return fail(state, '纸面干燥，压印前请先沾水');

    var seat = mold.seat;
    var firstFar = !state.nearFirstPrinted && !state.farFirstPrinted;

    // 完整拓片：近席先印；否则为残缺
    var quality = seat === 'near' && firstFar ? 'full' : 'partial';

    // 隐纹规则：近席先印会抹去整纸隐纹；远席先印则远席隐纹可留
    var hiddenCaptured = null;
    if (seat === 'near' && firstFar) {
      state.hiddenErased = true;
      wipeHiddenFromCells(state);
    } else if (seat === 'far' && !state.hiddenErased) {
      hiddenCaptured = mold.hidden;
    }

    cell.impression = 'print';
    cell.moldId = mold.id;
    cell.seat = seat;
    cell.glyph = mold.glyph;
    cell.hiddenCaptured = hiddenCaptured;
    cell.quality = quality;
    mold.used = true;
    state.paper.wetness -= 1;

    if (seat === 'near') state.nearFirstPrinted = true;
    if (seat === 'far') state.farFirstPrinted = true;

    state.turn += 1;
    pushLog(state, 'mold:stamp', {
      moldId: mold.id, seat: seat, cell: cellIndex,
      quality: quality, hiddenCaptured: hiddenCaptured,
      hiddenErased: state.hiddenErased, wetnessLeft: state.paper.wetness
    });

    if (state.turn > state.tideTurns) {
      // 潮时用尽，自动退潮结算
      return tideOut(state, { auto: true, reason: '潮时用尽' });
    }
    return ok(state, { type: 'mold:stamp', moldId: mold.id, cell: cellIndex, quality: quality });
  }

  function wipeHiddenFromCells(state) {
    for (var i = 0; i < state.cells.length; i++) {
      if (state.cells[i].hiddenCaptured) state.cells[i].hiddenCaptured = null;
    }
  }

  // 委托：指认两格为一对足迹
  function claimPair(state, cellA, cellB) {
    if (state.commission !== 'pairs') return fail(state, '当前委托不是「辨成对足迹」');
    if (!Number.isInteger(cellA) || !Number.isInteger(cellB)) return fail(state, '格位无效');
    if (cellA === cellB) return fail(state, '不能把同一格指认为一对');
    var a = state.cells[cellA], b = state.cells[cellB];
    if (!a || !b) return fail(state, '格位越界');
    if (!a.impression || !b.impression) return fail(state, '指认的格位必须都已有拓片');
    if (a.seat === b.seat) return fail(state, '成对足迹必须分属涨潮线两侧');
    if (!areAdjacent(state, cellA, cellB)) return fail(state, '两张拓片在纸面上不相邻');
    for (var i = 0; i < state.pairClaims.length; i++) {
      var pc = state.pairClaims[i];
      if (pc.cells.includes(cellA) || pc.cells.includes(cellB)) {
        return fail(state, '其中一格已经被指认过');
      }
    }
    var ma = findMold(state, a.moldId), mb = findMold(state, b.moldId);
    var correct = !!ma && !!mb && (ma.pairWith === mb.id || mb.pairWith === ma.id);
    var claim = { id: uid('CLAIM'), cells: [cellA, cellB], correct: correct, atTurn: state.turn };
    state.pairClaims.push(claim);
    pushLog(state, 'pair:claim', { cells: [cellA, cellB], correct: correct });
    return ok(state, { type: 'pair:claim', correct: correct, claim: claim });
  }

  function areAdjacent(state, x, y) {
    var cols = state.columns;
    var ax = x % cols, ay = Math.floor(x / cols);
    var bx = y % cols, by = Math.floor(y / cols);
    return Math.abs(ax - bx) + Math.abs(ay - by) === 1;
  }

  function changeCommission(state, commission) {
    if (!COMMISSIONS.includes(commission)) return fail(state, '委托类型无效');
    if (commission === state.commission) return fail(state, '委托没有变化');
    var previous = state.commission;
    state.commission = commission;
    // 换委托后，旧委托下的指认不再参与结算但保留记录
    pushLog(state, 'commission:change', { from: previous, to: commission });
    return ok(state, { type: 'commission:change', from: previous, to: commission });
  }

  // ---------- 退潮结算 ----------

  function tideOut(state, meta) {
    if (state.tideState === 'out') return fail(state, '已经退潮');
    state.tideState = 'out';
    state.turn = Math.min(state.turn, state.tideTurns);
    var settlement = settle(state);
    state.settlement = settlement;
    pushLog(state, 'tide:out', Object.assign({ commission: state.commission }, meta || {}));
    pushLog(state, 'settlement', { score: settlement.score, commission: state.commission });
    var event = Object.assign({ type: 'tide:out' }, meta || {});
    event.settlement = settlement;
    return ok(state, event);
  }

  function settle(state) {
    var printed = state.cells.filter(function (c) { return c.impression; });
    var fullCount = printed.filter(function (c) { return c.quality === 'full'; }).length;
    var hiddenCount = printed.filter(function (c) { return !!c.hiddenCaptured; }).length;
    var qualityBonus = fullCount * 2;
    var hiddenBonus = hiddenCount * 3;

    var result = {
      commission: state.commission,
      printedCount: printed.length,
      fullCount: fullCount,
      partialCount: printed.length - fullCount,
      hiddenCount: hiddenCount,
      hiddenErased: state.hiddenErased,
      qualityBonus: qualityBonus,
      hiddenBonus: hiddenBonus,
      pairResults: [],
      pairScore: 0,
      continuity: null,
      continuityScore: 0,
      score: 0
    };

    if (state.commission === 'pairs') {
      result.pairResults = evaluatePairs(state);
      result.pairScore = result.pairResults.reduce(function (sum, p) {
        return sum + (p.correct ? 5 : -2);
      }, 0);
      result.score = result.pairScore + qualityBonus + hiddenBonus;
    } else {
      result.continuity = longestRun(state);
      result.continuityScore = result.continuity.runLength * 4;
      result.score = result.continuityScore + qualityBonus + hiddenBonus;
    }
    return result;
  }

  function evaluatePairs(state) {
    return state.pairClaims.map(function (claim) {
      return {
        id: claim.id,
        cells: claim.cells.slice(),
        correct: claim.correct,
        delta: claim.correct ? 5 : -2
      };
    });
  }

  // 最大连续同纹图案（按纸面格序，相邻才算连续）
  function longestRun(state) {
    var cols = state.columns;
    var best = { glyph: null, runLength: 0, cells: [] };
    var rows = state.rows;
    var visited = {};
    for (var i = 0; i < state.cells.length; i++) {
      if (visited[i] || !state.cells[i].impression) continue;
      var glyph = state.cells[i].glyph;
      var stack = [i];
      var run = [];
      while (stack.length) {
        var idx = stack.pop();
        if (visited[idx]) continue;
        var cell = state.cells[idx];
        if (!cell.impression || cell.glyph !== glyph) continue;
        visited[idx] = true;
        run.push(idx);
        var neighbors = neighborIndices(idx, cols, rows);
        for (var n = 0; n < neighbors.length; n++) {
          var ni = neighbors[n];
          if (!visited[ni] && state.cells[ni].impression && state.cells[ni].glyph === glyph) {
            stack.push(ni);
          }
        }
      }
      if (run.length > best.runLength) {
        best = { glyph: glyph, runLength: run.length, cells: run.sort(function (a, b) { return a - b; }) };
      }
    }
    return best;
  }

  function neighborIndices(index, cols, rows) {
    var x = index % cols, y = Math.floor(index / cols);
    var out = [];
    if (x > 0) out.push(index - 1);
    if (x < cols - 1) out.push(index + 1);
    if (y > 0) out.push(index - cols);
    if (y < rows - 1) out.push(index + cols);
    return out;
  }

  // 岸边独立留样核对
  function verifyWithSamples(state) {
    var samples = state.samples || [];
    return state.cells
      .filter(function (c) { return c.impression; })
      .map(function (c) {
        var sample = null;
        for (var i = 0; i < samples.length; i++) {
          if (samples[i].moldId === c.moldId) { sample = samples[i]; break; }
        }
        return {
          cell: c.index,
          moldId: c.moldId,
          glyphMatch: sample ? sample.glyph === c.glyph : null,
          hiddenExpected: sample ? sample.hidden : null,
          hiddenCaptured: c.hiddenCaptured,
          hiddenMatch: sample ? sample.hidden === c.hiddenCaptured : null,
          quality: c.quality
        };
      });
  }

  // ---------- 选择器辅助 ----------

  function printedCells(state) {
    return state.cells.filter(function (c) { return c.impression; });
  }

  function availableCapacity(state) {
    return state.cells.filter(function (c) { return !c.impression; }).length;
  }

  function moldsAt(state, seat) {
    return state.molds.filter(function (m) { return m.seat === seat; });
  }

  return {
    VERSION: VERSION,
    GLYPHS: GLYPHS,
    HIDDEN_GLYPHS: HIDDEN_GLYPHS,
    SEATS: SEATS,
    COMMISSIONS: COMMISSIONS,
    COMMISSION_LABELS: COMMISSION_LABELS,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    validateConfig: validateConfig,
    createGame: createGame,
    dispatch: dispatch,
    settle: settle,
    verifyWithSamples: verifyWithSamples,
    longestRun: longestRun,
    areAdjacent: areAdjacent,
    printedCells: printedCells,
    availableCapacity: availableCapacity,
    moldsAt: moldsAt,
    clone: clone,
    uid: uid
  };
});
