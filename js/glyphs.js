/*
 * 纹路图形库：把 glyph 名称渲染成内联 SVG。
 * 远席海螺纹（经水面折射）与近席石刻纹共用同一组基础字形，
 * 通过渲染参数（折射波纹 / 凿边）区分质感，呼应「非常相像」。
 */
(function (root) {
  'use strict';

  var PALETTE = {
    far: { stroke: '#1f6f8b', fill: 'rgba(31,111,139,0.10)', water: true },
    near: { stroke: '#6b4f35', fill: 'rgba(107,79,53,0.12)', water: false },
    hidden: { stroke: '#8a6cc0', fill: 'rgba(138,108,192,0.18)', water: false },
    faint: { stroke: '#9fb3bd', fill: 'rgba(159,179,189,0.08)', water: false }
  };

  function svgWrap(inner, palette, size) {
    size = size || 64;
    var filter = palette.water
      ? '<filter id="refract' + size + '"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.09" numOctaves="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6"/></filter>'
      : '';
    var waterLines = palette.water
      ? '<path d="M4 ' + (size * 0.18) + ' q ' + (size * 0.12) + ' -4 ' + (size * 0.24) + ' 0 t ' + (size * 0.24) + ' 0 t ' + (size * 0.24) + ' 0 t ' + (size * 0.24) + ' 0" fill="none" stroke="rgba(31,111,139,0.25)" stroke-width="1.2"/>' +
        '<path d="M4 ' + (size * 0.82) + ' q ' + (size * 0.12) + ' 4 ' + (size * 0.24) + ' 0 t ' + (size * 0.24) + ' 0 t ' + (size * 0.24) + ' 0 t ' + (size * 0.24) + ' 0" fill="none" stroke="rgba(31,111,139,0.25)" stroke-width="1.2"/>'
      : '';
    return '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" class="glyph-svg" role="img">' +
      '<defs>' + filter + '</defs>' +
      '<g ' + (palette.water ? 'filter="url(#refract' + size + ')"' : '') + '>' + inner + '</g>' +
      waterLines + '</svg>';
  }

  function shape(glyph, s, p) {
    var c = s / 2, stroke = 'stroke="' + p.stroke + '" stroke-width="2.2" fill="' + p.fill + '" stroke-linecap="round" stroke-linejoin="round"';
    switch (glyph) {
      case 'spiral':
        return '<path ' + stroke + ' d="M' + c + ' ' + c + ' m-3 0 a3 3 0 1 1 6 0 a7 7 0 1 1 -14 0 a12 12 0 1 1 24 0 a17 17 0 1 1 -34 0"/>';
      case 'rib': {
        var lines = '';
        for (var i = -2; i <= 2; i++) {
          var x = c + i * 9;
          lines += '<path ' + stroke + ' d="M' + x + ' ' + (s * 0.18) + ' Q ' + (c + i * 4) + ' ' + c + ' ' + x + ' ' + (s * 0.82) + '"/>';
        }
        return lines + '<line ' + stroke + ' x1="' + (s * 0.12) + '" y1="' + c + '" x2="' + (s * 0.88) + '" y2="' + c + '"/>';
      }
      case 'fan':
        return '<path ' + stroke + ' d="M' + c + ' ' + (s * 0.82) + ' L ' + (s * 0.16) + ' ' + (s * 0.3) + ' A ' + (s * 0.4) + ' ' + (s * 0.4) + ' 0 0 1 ' + (s * 0.84) + ' ' + (s * 0.3) + ' Z"/>' +
          '<line ' + stroke + ' x1="' + c + '" y1="' + (s * 0.82) + '" x2="' + c + '" y2="' + (s * 0.3) + '"/>' +
          '<line ' + stroke + ' x1="' + c + '" y1="' + (s * 0.82) + '" x2="' + (s * 0.3) + '" y2="' + (s * 0.4) + '"/>' +
          '<line ' + stroke + ' x1="' + c + '" y1="' + (s * 0.82) + '" x2="' + (s * 0.7) + '" y2="' + (s * 0.4) + '"/>';
      case 'scale': {
        var arcs = '';
        for (var r = 0; r < 3; r++) {
          for (var q = 0; q < 2; q++) {
            var cx = s * (0.32 + q * 0.36), cy = s * (0.3 + r * 0.22);
            arcs += '<path ' + stroke + ' d="M' + (cx - 11) + ' ' + (cy + 8) + ' Q ' + cx + ' ' + (cy - 10) + ' ' + (cx + 11) + ' ' + (cy + 8) + '"/>';
          }
        }
        return arcs;
      }
      case 'whorl':
        return '<circle ' + stroke + ' cx="' + c + '" cy="' + c + '" r="' + (s * 0.3) + '"/>' +
          '<circle ' + stroke + ' cx="' + c + '" cy="' + c + '" r="' + (s * 0.16) + '"/>' +
          '<line ' + stroke + ' x1="' + c + '" y1="' + (s * 0.12) + '" x2="' + c + '" y2="' + (s * 0.28) + '"/>' +
          '<line ' + stroke + ' x1="' + c + '" y1="' + (s * 0.72) + '" x2="' + c + '" y2="' + (s * 0.88) + '"/>';
      case 'ridge':
        return '<path ' + stroke + ' d="M' + (s * 0.14) + ' ' + (s * 0.7) + ' L ' + (s * 0.32) + ' ' + (s * 0.3) + ' L ' + (s * 0.5) + ' ' + (s * 0.62) + ' L ' + (s * 0.68) + ' ' + (s * 0.28) + ' L ' + (s * 0.86) + ' ' + (s * 0.7) + '"/>' +
          '<line ' + stroke + ' x1="' + (s * 0.12) + '" y1="' + (s * 0.78) + '" x2="' + (s * 0.88) + '" y2="' + (s * 0.78) + '"/>';
      case 'dotring':
        return '<circle ' + stroke + ' cx="' + c + '" cy="' + c + '" r="' + (s * 0.3) + '"/>' +
          [0, 60, 120, 180, 240, 300].map(function (deg) {
            var rad = deg * Math.PI / 180;
            var dx = c + Math.cos(rad) * s * 0.3, dy = c + Math.sin(rad) * s * 0.3;
            return '<circle cx="' + dx.toFixed(1) + '" cy="' + dy.toFixed(1) + '" r="2.6" fill="' + p.stroke + '"/>';
          }).join('');
      case 'crescent':
        return '<path ' + stroke + ' d="M' + (c + 6) + ' ' + (s * 0.16) + ' A ' + (s * 0.32) + ' ' + (s * 0.32) + ' 0 1 0 ' + (c + 6) + ' ' + (s * 0.84) + ' A ' + (s * 0.24) + ' ' + (s * 0.24) + ' 0 1 1 ' + (c + 6) + ' ' + (s * 0.16) + ' Z"/>';
      // 隐纹：只在远席可见的暗记，使用虚线 + 紫色调
      case 'h-dotring':
        return '<circle stroke-dasharray="4 3" ' + stroke.replace('stroke-width="2.2"', 'stroke-width="1.8"') + ' cx="' + c + '" cy="' + c + '" r="' + (s * 0.26) + '"/>' +
          '<circle cx="' + c + '" cy="' + c + '" r="3" fill="' + p.stroke + '"/>';
      case 'h-spiral':
        return '<path stroke-dasharray="3 4" ' + stroke.replace('stroke-width="2.2"', 'stroke-width="1.8"') + ' d="M' + c + ' ' + c + ' m-2 0 a2 2 0 1 1 4 0 a6 6 0 1 1 -12 0 a11 11 0 1 1 22 0"/>';
      case 'h-fan':
        return '<path stroke-dasharray="4 3" ' + stroke.replace('stroke-width="2.2"', 'stroke-width="1.8"') + ' d="M' + c + ' ' + (s * 0.8) + ' L ' + (s * 0.24) + ' ' + (s * 0.36) + ' A ' + (s * 0.34) + ' ' + (s * 0.34) + ' 0 0 1 ' + (s * 0.76) + ' ' + (s * 0.36) + ' Z"/>';
      case 'h-crescent':
        return '<path stroke-dasharray="3 4" ' + stroke.replace('stroke-width="2.2"', 'stroke-width="1.8"') + ' d="M' + (c + 5) + ' ' + (s * 0.22) + ' A ' + (s * 0.26) + ' ' + (s * 0.26) + ' 0 1 0 ' + (c + 5) + ' ' + (s * 0.78) + ' A ' + (s * 0.19) + ' ' + (s * 0.19) + ' 0 1 1 ' + (c + 5) + ' ' + (s * 0.22) + ' Z"/>';
      default:
        return '<circle ' + stroke + ' cx="' + c + '" cy="' + c + '" r="' + (s * 0.25) + '"/>';
    }
  }

  function renderGlyph(glyph, mode, size) {
    var palette = PALETTE[mode] || PALETTE.faint;
    if (!glyph) {
      return svgWrap('<text x="' + (size || 64) / 2 + '" y="' + ((size || 64) / 2 + 5) + '" text-anchor="middle" font-size="12" fill="#b8c4ca">空</text>', PALETTE.faint, size);
    }
    return svgWrap(shape(glyph, size || 64, palette), palette, size);
  }

  var GLYPH_NAMES = {
    spiral: '螺旋纹', rib: '肋棱纹', fan: '扇贝纹', scale: '鳞瓣纹',
    whorl: '涡心纹', ridge: '脊折线', dotring: '点环纹', crescent: '月芽纹',
    'h-dotring': '隐·点环', 'h-spiral': '隐·螺旋', 'h-fan': '隐·扇贝', 'h-crescent': '隐·月芽'
  };

  root.TideGlyph = {
    render: renderGlyph,
    names: GLYPH_NAMES,
    palette: PALETTE
  };
})(typeof self !== 'undefined' ? self : this);
