(function () {
  'use strict';

  var W = 420, H = 190, PAD = { top: 12, right: 10, bottom: 24, left: 56 };

  function compact(value, format) {
    if (format === 'percent') return value.toFixed(1) + '%';
    var abs = Math.abs(value);
    if (format === 'usd') {
      if (abs >= 1e12) return '$' + (value / 1e12).toFixed(2) + 'T';
      if (abs >= 1e9) return '$' + (value / 1e9).toFixed(0) + 'B';
      if (abs >= 1e6) return '$' + (value / 1e6).toFixed(1) + 'M';
      return '$' + Math.round(value);
    }
    if (abs >= 1e9) return (value / 1e9).toFixed(1) + 'B';
    if (abs >= 1e6) return (value / 1e6).toFixed(1) + 'M';
    if (abs >= 1e3) return (value / 1e3).toFixed(0) + 'k';
    return String(Math.round(value));
  }

  function el(name, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  function renderStats(series) {
    var host = document.getElementById('stats');
    series.forEach(function (item) {
      var points = item.points;
      var last = points[points.length - 1];
      var earlier = points.filter(function (point) { return point.year <= last.year - 5; }).pop();
      var change = '';
      if (earlier && earlier.value) {
        var delta = ((last.value - earlier.value) / Math.abs(earlier.value)) * 100;
        change = '<span class="delta">' + (delta >= 0 ? '+' : '') + delta.toFixed(0) + '% since ' + earlier.year + '</span>';
      }
      var card = document.createElement('div');
      card.className = 'stat';
      card.innerHTML =
        '<h2>' + item.label + '</h2>' +
        '<strong>' + compact(last.value, item.format) + '</strong>' +
        '<span class="year">' + last.year + '</span>' + change;
      host.appendChild(card);
    });
  }

  function renderChart(item, index) {
    var points = item.points;
    var card = document.createElement('article');
    card.className = 'card';

    var head = document.createElement('header');
    head.innerHTML = '<h3>' + item.label + '</h3><span class="unit">' + item.unit + '</span>';
    card.appendChild(head);

    var first = points[0], last = points[points.length - 1];
    var max = Math.max.apply(null, points.map(function (p) { return p.value; }));
    var min = Math.min.apply(null, points.map(function (p) { return p.value; }));
    var yMin = min < 0 ? min * 1.08 : 0;
    var yMax = max * 1.06 || 1;

    var innerW = W - PAD.left - PAD.right;
    var innerH = H - PAD.top - PAD.bottom;
    var xSpan = Math.max(1, last.year - first.year);

    function x(year) { return PAD.left + ((year - first.year) / xSpan) * innerW; }
    function y(value) { return PAD.top + innerH - ((value - yMin) / (yMax - yMin)) * innerH; }

    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': item.label + ' in ' + item.unit + ', ' + first.year + ' to ' + last.year });

    // ids must be unique per chart, or every chart paints with the first one's gradient
    var strokeId = 'stroke-' + index;
    var fillId = 'fill-' + index;
    var defs = el('defs');
    defs.innerHTML =
      '<linearGradient id="' + strokeId + '" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="#5eead4"/><stop offset="100%" stop-color="#7dd3fc"/></linearGradient>' +
      '<linearGradient id="' + fillId + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#5eead4" stop-opacity="0.35"/>' +
      '<stop offset="100%" stop-color="#5eead4" stop-opacity="0"/></linearGradient>';
    svg.appendChild(defs);

    [0, 0.5, 1].forEach(function (fraction) {
      var value = yMin + (yMax - yMin) * (1 - fraction);
      var yy = PAD.top + innerH * fraction;
      svg.appendChild(el('line', { x1: PAD.left, y1: yy, x2: W - PAD.right, y2: yy, class: 'grid-line' }));
      var label = el('text', { x: PAD.left - 8, y: yy + 3, 'text-anchor': 'end', class: 'axis-text' });
      label.textContent = compact(value, item.format);
      svg.appendChild(label);
    });

    var line = points.map(function (point, index) {
      return (index === 0 ? 'M' : 'L') + x(point.year).toFixed(1) + ' ' + y(point.value).toFixed(1);
    }).join(' ');

    var areaPath = line + ' L' + x(last.year).toFixed(1) + ' ' + (PAD.top + innerH) + ' L' + x(first.year).toFixed(1) + ' ' + (PAD.top + innerH) + ' Z';
    svg.appendChild(el('path', { d: areaPath, class: 'series-area', fill: 'url(#' + fillId + ')' }));
    svg.appendChild(el('path', { d: line, class: 'series', stroke: 'url(#' + strokeId + ')' }));

    [first.year, Math.round((first.year + last.year) / 2), last.year].forEach(function (year, index) {
      var text = el('text', {
        x: x(year), y: H - 6, class: 'axis-text',
        'text-anchor': index === 0 ? 'start' : index === 2 ? 'end' : 'middle'
      });
      text.textContent = String(year);
      svg.appendChild(text);
    });

    var hoverLine = el('line', { class: 'hover-line', y1: PAD.top, y2: PAD.top + innerH, opacity: 0 });
    var hoverDot = el('circle', { r: 4, class: 'hover-dot', opacity: 0 });
    svg.appendChild(hoverLine);
    svg.appendChild(hoverDot);

    var tip = document.createElement('div');
    tip.className = 'tip';

    svg.addEventListener('mousemove', function (event) {
      var box = svg.getBoundingClientRect();
      var ratio = (event.clientX - box.left) / box.width;
      var svgX = ratio * W;
      var year = Math.round(first.year + ((svgX - PAD.left) / innerW) * xSpan);
      var nearest = points.reduce(function (best, point) {
        return Math.abs(point.year - year) < Math.abs(best.year - year) ? point : best;
      }, points[0]);

      hoverLine.setAttribute('x1', x(nearest.year));
      hoverLine.setAttribute('x2', x(nearest.year));
      hoverLine.setAttribute('opacity', 1);
      hoverDot.setAttribute('cx', x(nearest.year));
      hoverDot.setAttribute('cy', y(nearest.value));
      hoverDot.setAttribute('opacity', 1);

      tip.textContent = nearest.year + ' · ' + compact(nearest.value, item.format);
      tip.classList.add('on');
      tip.style.left = (x(nearest.year) / W) * box.width + 'px';
      tip.style.top = (y(nearest.value) / H) * box.height + 'px';
    });

    svg.addEventListener('mouseleave', function () {
      hoverLine.setAttribute('opacity', 0);
      hoverDot.setAttribute('opacity', 0);
      tip.classList.remove('on');
    });

    card.appendChild(svg);
    card.appendChild(tip);
    return card;
  }

  fetch('data.json')
    .then(function (response) {
      if (!response.ok) throw new Error('data.json is missing');
      return response.json();
    })
    .then(function (data) {
      document.getElementById('status').hidden = true;
      renderStats(data.series);
      var host = document.getElementById('charts');
      data.series.forEach(function (item, index) { host.appendChild(renderChart(item, index)); });
      document.getElementById('stamp').textContent =
        'Data pulled ' + data.generated + ' · ' + data.series.length + ' series · ' + data.country;
    })
    .catch(function (error) {
      var status = document.getElementById('status');
      status.textContent = 'Could not load the data (' + error.message + ').';
    });
})();
