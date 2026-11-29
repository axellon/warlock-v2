'use strict';
// Pump cooldown (29 Nov 2026): a pool rejected by the 24h pump filter is not
// re-checked for a while, so the bot stops burning scans / OHLCV calls on a
// token that already pumped. In-memory only: a restart clears it (a fresh run
// starts empty anyway). 0 = off. Times are epoch ms (Date.now()).
function createPumpCooldown() {
  const until = new Map(); // pool address -> expiry epoch ms
  function prune(nowMs) {
    for (const [address, exp] of until) if (exp <= nowMs) until.delete(address);
  }
  function record(address, nowMs, minutes) {
    const m = Number(minutes) || 0;
    if (!address || !(m > 0)) return false;
    prune(nowMs);
    until.set(address, nowMs + m * 60000);
    return true;
  }
  function remainingMin(address, nowMs) {
    if (!address) return null;
    const exp = until.get(address);
    if (exp == null) return null;
    if (exp <= nowMs) { until.delete(address); return null; }
    return Math.ceil((exp - nowMs) / 60000);
  }
  return { record, remainingMin, size: () => until.size };
}
module.exports = { createPumpCooldown };
