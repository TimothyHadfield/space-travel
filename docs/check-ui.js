// Page checks (jsdom, fake canvas). From the repo root: NODE_PATH=<folder with jsdom>/node_modules node docs/check-ui.js
const fs = require('fs'), { JSDOM } = require('jsdom');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const html = fs.readFileSync('index.html', 'utf8').replace(/<script[^>]*src="(src\/[^"?]+)[^"]*"[^>]*><\/script>/g, (m, s) => '<script>' + fs.readFileSync(s, 'utf8') + '</script>');
const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? () => ({ width: 10 }) : () => new Proxy({}, { get: () => () => {} }), set: (t, k, v) => (t[k] = v, true) });
const w = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost/', pretendToBeVisual: true, beforeParse(w) { w.HTMLCanvasElement.prototype.getContext = () => ctx; w.ResizeObserver = class { observe() {} }; w.matchMedia = () => ({ matches: false, addEventListener() {} }); w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 400, height: 300, left: 0, top: 0, right: 400, bottom: 300 }); } }).window;
const $ = s => w.document.querySelector(s), wait = () => new Promise(r => setTimeout(r, 150));
const pick = (s, v) => { $(s).value = v; $(s).dispatchEvent(new w.Event('change', { bubbles: true })); };
const view = async v => { $(`.nav-link[data-view=${v}]`).click(); await wait(); };
const del = async k => { w.document.querySelectorAll('.object-del')[k].click(); await wait(); };
(async () => {
  await wait(); await view('fuel');
  for (const o of [...$('#fuel-propulsion').options]) { pick('#fuel-propulsion', o.value); ok(!/Infinity|NaN|undefined/.test($('#fuel-results').textContent), 'fuel results for ' + o.value); }
  await view('data'); ok(/kt|fuel/.test($('#fuel-graph-readout').textContent), 'fuel readout shown with a rocket');
  await view('space');
  const sel = $('#perspective-select'); pick('#perspective-select', [...sel.options].find(o => /rocket/.test(o.textContent)).value);
  $('#send-message-btn').click(); ok(!$('#form-send-msg').hidden, 'message form opens'); await del(2);
  ok($('#form-send-msg').hidden, 'message form that lists a removed object closes');
  ok(sel.selectedOptions[0]?.textContent.startsWith('Earth'), 'removing the watched rocket falls back to Earth');
  $('#add-location-btn').click(); $('#loc-name').value = 'Vega'; await del(1); ok(!$('#form-add-location').hidden && $('#loc-name').value === 'Vega', 'a half-typed new location is kept');
  await view('data'); ok($('#fuel-graph-readout').textContent.trim() === '', 'no fuel readout without a rocket: ' + $('#fuel-graph-readout').textContent);
  console.log(`${n} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
