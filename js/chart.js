/*
 * MoneyWise chart: a donut chart of spending by category, drawn as plain SVG
 * (no chart library). The legend underneath lists every amount and percentage,
 * so the chart never depends on colour alone.
 */
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  // Each category keeps its colour (defined in css/styles.css) whatever its rank.
  var COLOR_VAR = {
    'Food & snacks': '--cat-food',
    'Travel': '--cat-travel',
    'Books': '--cat-books',
    'Entertainment': '--cat-fun',
    'Shopping': '--cat-shop',
    'Other': '--cat-other'
  };

  function colorFor(category) {
    return 'var(' + (COLOR_VAR[category] || '--cat-other') + ')';
  }

  function svgEl(name, attrs) {
    var el = document.createElementNS(SVG_NS, name);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }

  function html(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  /*
   * container: element to fill.
   * cats: [{category, amount, share}] biggest first.
   * total: total spent (number).
   * fmt: {money(n), percent(share)} formatters.
   */
  function renderDonut(container, cats, total, fmt) {
    container.textContent = '';

    if (!cats.length) {
      var empty = html('div', 'empty-state');
      empty.appendChild(html('p', 'empty-title', 'No spending to chart yet'));
      empty.appendChild(html('p', 'empty-text', 'Add a "Money out" entry and your spending by category will appear here.'));
      container.appendChild(empty);
      return;
    }

    var R = 44, STROKE = 17, CIRC = 2 * Math.PI * R, GAP = cats.length > 1 ? 1.6 : 0;
    var wrap = html('div', 'donut-wrap');

    var svg = svgEl('svg', {
      viewBox: '0 0 120 120',
      class: 'donut',
      role: 'img',
      'aria-label': 'Spending by category. Total spent ' + fmt.money(total) + '. ' +
        cats.map(function (c) { return c.category + ' ' + fmt.percent(c.share); }).join(', ') + '.'
    });
    svg.appendChild(svgEl('circle', { cx: 60, cy: 60, r: R, fill: 'none', 'stroke-width': STROKE, class: 'donut-track' }));

    var centerLabel = svgEl('text', { x: 60, y: 56, 'text-anchor': 'middle', class: 'donut-label' });
    var centerValue = svgEl('text', { x: 60, y: 70, 'text-anchor': 'middle', class: 'donut-value' });
    var segments = [];
    var start = 0;

    cats.forEach(function (c) {
      var len = Math.max(c.share * CIRC - GAP, 0.6);
      var seg = svgEl('circle', {
        cx: 60, cy: 60, r: R, fill: 'none',
        'stroke-width': STROKE,
        'stroke-dasharray': len + ' ' + (CIRC - len),
        'stroke-dashoffset': -(start + GAP / 2),
        transform: 'rotate(-90 60 60)',
        class: 'donut-seg',
        'data-category': c.category
      });
      seg.style.stroke = colorFor(c.category);
      segments.push(seg);
      svg.appendChild(seg);
      start += c.share * CIRC;
    });

    function showTotal() {
      centerLabel.textContent = 'Spent';
      centerValue.textContent = fmt.money(total);
      wrap.classList.remove('is-focused');
      segments.forEach(function (s) { s.classList.remove('is-dim'); });
      rows.forEach(function (r) { r.classList.remove('is-active'); });
    }

    function showCategory(category) {
      var c = cats.filter(function (x) { return x.category === category; })[0];
      if (!c) return showTotal();
      centerLabel.textContent = c.category.length > 14 ? c.category.slice(0, 13) + '\u2026' : c.category;
      centerValue.textContent = fmt.money(c.amount);
      wrap.classList.add('is-focused');
      segments.forEach(function (s) { s.classList.toggle('is-dim', s.getAttribute('data-category') !== category); });
      rows.forEach(function (r) { r.classList.toggle('is-active', r.getAttribute('data-category') === category); });
    }

    svg.appendChild(centerLabel);
    svg.appendChild(centerValue);
    wrap.appendChild(svg);

    var legend = html('ul', 'legend');
    var rows = cats.map(function (c) {
      var li = html('li', 'legend-row');
      li.setAttribute('data-category', c.category);
      li.tabIndex = 0;
      var sw = html('span', 'legend-swatch');
      sw.style.background = colorFor(c.category);
      sw.setAttribute('aria-hidden', 'true');
      li.appendChild(sw);
      li.appendChild(html('span', 'legend-name', c.category));
      li.appendChild(html('span', 'legend-amount', fmt.money(c.amount)));
      li.appendChild(html('span', 'legend-pct', fmt.percent(c.share)));
      legend.appendChild(li);
      return li;
    });

    // Hover, tap and keyboard focus show one category in the middle of the ring.
    [svg, legend].forEach(function (area) {
      area.addEventListener('mouseover', function (e) {
        var t = e.target.closest('[data-category]');
        if (t) showCategory(t.getAttribute('data-category'));
      });
      area.addEventListener('mouseleave', showTotal);
      area.addEventListener('click', function (e) {
        var t = e.target.closest('[data-category]');
        if (t) showCategory(t.getAttribute('data-category'));
      });
    });
    legend.addEventListener('focusin', function (e) {
      var t = e.target.closest('[data-category]');
      if (t) showCategory(t.getAttribute('data-category'));
    });
    legend.addEventListener('focusout', showTotal);

    wrap.appendChild(legend);
    container.appendChild(wrap);
    showTotal();
  }

  root.MWChart = { renderDonut: renderDonut, colorFor: colorFor };
})(window);
