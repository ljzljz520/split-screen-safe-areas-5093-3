/*
 * 分屏安全区 · 存储层
 * - editable-sample：可编辑的「第一幕」样本
 * - material-ledger：材料台账（操作者可追查每场潮池盖印用过哪份材料）
 * - safe-audit：安全区里的换证/编辑审计
 */
(function (root) {
  'use strict';

  var KEYS = {
    sample: 'tidepool.safe.sample.v1',
    ledger: 'tidepool.material.ledger.v1',
    audit: 'tidepool.safe.audit.v1'
  };

  function read(key, fallback) {
    try {
      var raw = root.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      root.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadSample(defaultConfig) {
    var saved = read(KEYS.sample, null);
    if (saved && saved.config) return saved;
    return {
      config: JSON.parse(JSON.stringify(defaultConfig)),
      updatedAt: null,
      updatedFrom: '内置默认'
    };
  }

  function saveSample(config, source) {
    var record = {
      config: config,
      updatedAt: Date.now(),
      updatedFrom: source || '分屏安全区编辑'
    };
    write(KEYS.sample, record);
    appendAudit({
      action: 'sample:save',
      source: source || '分屏安全区编辑',
      configId: config.id,
      moldCount: (config.molds || []).length
    });
    return record;
  }

  function resetSample(defaultConfig) {
    var record = {
      config: JSON.parse(JSON.stringify(defaultConfig)),
      updatedAt: Date.now(),
      updatedFrom: '恢复内置默认'
    };
    write(KEYS.sample, record);
    appendAudit({ action: 'sample:reset', configId: defaultConfig.id });
    return record;
  }

  // 材料台账：每一局开局时登记
  function listLedger() {
    return read(KEYS.ledger, []);
  }

  function registerGame(state) {
    var ledger = listLedger();
    ledger.unshift({
      sessionId: state.sessionId,
      configId: state.configId,
      configName: state.configName,
      paperId: state.material.paperId,
      paperBatch: state.material.paperBatch,
      moldIds: state.material.moldIds.slice(),
      sampleIds: state.material.sampleIds.slice(),
      source: state.material.source,
      commission: state.commission,
      startedAt: state.createdAt
    });
    write(KEYS.ledger, ledger.slice(0, 50));
    appendAudit({ action: 'material:register', sessionId: state.sessionId, paperId: state.material.paperId });
    return ledger;
  }

  // 退潮结算后回写一局的结果，方便追查
  function closeGame(state) {
    var ledger = listLedger();
    for (var i = 0; i < ledger.length; i++) {
      if (ledger[i].sessionId === state.sessionId) {
        ledger[i].closedAt = Date.now();
        ledger[i].score = state.settlement ? state.settlement.score : null;
        ledger[i].printedCount = state.settlement ? state.settlement.printedCount : 0;
        break;
      }
    }
    write(KEYS.ledger, ledger);
    appendAudit({
      action: 'material:close',
      sessionId: state.sessionId,
      score: ledger[i] ? ledger[i].score : null
    });
  }

  // 安全区换证：替换留样/印模材料，留下审计
  function swapEvidence(changes, reason) {
    var entry = {
      id: 'AUDIT-' + Math.random().toString(36).slice(2, 8),
      action: 'evidence:swap',
      reason: reason || '未注明',
      changes: changes,
      at: Date.now()
    };
    appendAudit(entry);
    return entry;
  }

  function listAudit() {
    return read(KEYS.audit, []);
  }

  function appendAudit(entry) {
    var audit = listAudit();
    entry.at = entry.at || Date.now();
    audit.unshift(entry);
    write(KEYS.audit, audit.slice(0, 100));
    return audit;
  }

  function exportAll() {
    return {
      exportedAt: Date.now(),
      sample: read(KEYS.sample, null),
      ledger: listLedger(),
      audit: listAudit()
    };
  }

  root.TideStorage = {
    KEYS: KEYS,
    loadSample: loadSample,
    saveSample: saveSample,
    resetSample: resetSample,
    listLedger: listLedger,
    registerGame: registerGame,
    closeGame: closeGame,
    swapEvidence: swapEvidence,
    listAudit: listAudit,
    appendAudit: appendAudit,
    exportAll: exportAll
  };
})(typeof self !== 'undefined' ? self : this);
