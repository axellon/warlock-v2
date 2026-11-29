'use strict';
// Pump cooldown (29 Nov 2026): a pool rejected by the 24h pump filter is not
// re-checked for PUMP_COOLDOWN_MIN minutes. Offline, no paper state touched.
const assert = require('assert'), fs = require('fs'), path = require('path');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const { createPumpCooldown } = require('./pump-cooldown');

t('pump cooldown: off when minutes is 0, negative or missing', () => {
  const pc = createPumpCooldown();
  assert.equal(pc.record('POOL1', 1000, 0), false);
  assert.equal(pc.record('POOL1', 1000, -5), false);
  assert.equal(pc.record('POOL1', 1000), false);
  assert.equal(pc.remainingMin('POOL1', 1000), null);
  assert.equal(pc.remainingMin('UNKNOWN', 1000), null);
  assert.equal(pc.size(), 0);
});

t('pump cooldown: record then remaining counts down and expires', () => {
  const pc = createPumpCooldown();
  assert.equal(pc.record('POOL2', 1000, 360), true);
  assert.equal(pc.remainingMin('POOL2', 1000), 360);
  assert.equal(pc.remainingMin('POOL2', 1000 + 359 * 60000), 1);
  assert.equal(pc.remainingMin('POOL2', 1000 + 360 * 60000), null);
  assert.equal(pc.remainingMin('POOL2', 1000 + 361 * 60000), null);
  assert.equal(pc.size(), 0);
});

t('pump cooldown: independent per pool', () => {
  const pc = createPumpCooldown();
  pc.record('A', 1000, 60); pc.record('B', 1000, 120);
  assert.equal(pc.remainingMin('A', 1000 + 61 * 60000), null);
  assert.equal(pc.remainingMin('B', 1000 + 61 * 60000), 59);
  assert.equal(pc.size(), 1);
});

t('pump cooldown: setting exists in schema, default 0 (off)', () => {
  const settings = require('./paper-settings');
  assert.equal(settings.DEFAULTS.PUMP_COOLDOWN_MIN, 0);
  const f = settings.FIELDS.PUMP_COOLDOWN_MIN;
  assert.ok(f, 'FIELDS.PUMP_COOLDOWN_MIN missing');
  assert.equal(f.type, 'number');
  assert.equal(f.min, 0);
  assert.equal(f.max, 10080);
  assert.equal(f.default, 0);
  assert.ok(settings.ALLOWED_KEYS.includes('PUMP_COOLDOWN_MIN'), 'key not allowed for applySettings');
});

t('pump cooldown: bot.js wires the check, the record and the CFG sync', () => {
  const src = fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8');
  assert.ok(src.includes("require('./pump-cooldown')"), 'pump-cooldown not required');
  assert.ok(src.includes('pumpCooldown.remainingMin(p.address'), 'early cooldown check missing');
  assert.ok(src.includes('pumpCooldown.record(p.address'), 'rejection record missing');
  assert.ok(src.includes("'PUMP_COOLDOWN_MIN'"), 'key missing from CFG sync list');
  assert.ok(src.includes('Pump cooldown: tunggu'), 'skip reason missing');
});

t('pump cooldown: policy signature + category cover the new key', () => {
  const refresh = require('./paper-screen-refresh');
  assert.ok(refresh.KEYS.includes('PUMP_COOLDOWN_MIN'), 'KEYS missing the new setting');
  assert.equal(refresh.category('Pump cooldown: tunggu 360 menit'), 'pump cooldown');
  assert.ok(refresh.signature({ PUMP_COOLDOWN_MIN: 360 }) !== refresh.signature({ PUMP_COOLDOWN_MIN: 0 }), 'signature must change with the value');
});
