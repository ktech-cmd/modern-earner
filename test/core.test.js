// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not close to ${b}`);

test('income tax at each KRA band edge', () => {
  near(C.incomeTax(0), 0);
  near(C.incomeTax(24000), 0);                 // 2,400 less 2,400 relief
  near(C.incomeTax(32333), 2083.25);           // + 8,333 at 25%
  near(C.incomeTax(100000), 22383.35);         // + 67,667 at 30%
  near(C.incomeTax(500000), 142383.35);
  near(C.incomeTax(800000), 239883.35);
  near(C.incomeTax(900000), 274883.35);
});

test('take-home lines add up', () => {
  const r = C.takeHome({ grossUSD: 1000, rate: 130, feePct: 10, payoutPct: 2, expenses: 5000, sha: true });
  near(r.received, 114660);
  near(r.profit, 109660);
  near(r.tax, 25281.35);
  near(r.gross - r.platformFee - r.payoutCost - r.expenses - r.taxGross + r.relief - r.sha, r.net);
});

test('a loss is not taxed', () => {
  const r = C.takeHome({ grossUSD: 100, rate: 130, feePct: 0, expenses: 20000, sha: false });
  assert.equal(r.tax, 0);
  near(r.net, -7000);
});

test('hourly rate feeds back to the target take-home', () => {
  for (const target of [1000, 20000, 150000, 900000]) for (const sha of [true, false]) {
    const o = { target, expenses: 10000, feePct: 10, weeksOff: 0, hoursWeek: 40, billablePct: 70, tax: true, sha };
    const h = C.hourlyRate(o);
    const back = C.takeHome({ grossUSD: h.hourly * h.billableMonth, rate: 1, feePct: 10, expenses: 10000, sha });
    near(back.net, target, 0.5);
    near(h.weekly * 52 / 12, h.invoice);
  }
});

test('M-PESA fees at band edges', () => {
  for (const [a, f] of [[50, 11], [100, 11], [101, 29], [2500, 29], [2501, 52], [3501, 69], [5001, 87],
    [7501, 115], [10001, 167], [15001, 185], [20001, 197], [35001, 278], [50001, 309], [250000, 309]])
    assert.equal(C.agentFee(a).fee, f, `agent ${a}`);
  assert.equal(C.agentFee(49), null);
  assert.deepEqual(C.agentFee(300000), { fee: 587, transactions: 2 });
  assert.equal(C.atmFee(35000).fee, 203);
});

test('tariffs have no gaps, and max withdrawal always fits the balance', () => {
  for (const t of [C.AGENT_BANDS, C.ATM_BANDS])
    for (let i = 1; i < t.length; i++) assert.equal(t[i][0], t[i - 1][1] + 1);
  for (let b = 61; b < 60000; b += 7) {
    const m = C.maxWithdrawal(b);
    assert.ok(m.cash + C.agentFee(m.cash).fee <= b);
    const next = C.agentFee(m.cash + 1);
    assert.ok(m.cash + 1 + next.fee > b, `could take more from ${b}`);
  }
  assert.equal(C.maxWithdrawal(60), null);
});

test('crypto costs reconcile to the market value', () => {
  const r = C.cryptoToKes({ amount: 500, market: 130, offer: 127.4, feePct: 0.1, flatFee: 1, cash: true });
  near(r.sold, 498.5);
  near(r.lost, r.spreadCost + 1.5 * 130 + r.excise + r.agent);
  assert.equal(C.cryptoToKes({ amount: 1, market: 130, offer: 128, feePct: 0, flatFee: 1, cash: false }), null);
});

test('YouTube RPM applies to all views', () => {
  near(C.youtube({ views: 100000, niche: 'finance', audience: 'us' }).low, 900);
  near(C.youtube({ views: 100000, niche: 'finance', audience: 'us', ownRpm: 2 }).mid, 200);
});

test('more followers or engagement never lowers a brand rate', () => {
  const o = { engagement: 4, post: 'tiktok_video', niche: 'tech', audience: 'ke' };
  let last = 0;
  for (let f = 1000; f < 2e6; f += 997) {
    const { rate } = C.brandDeal({ ...o, followers: f });
    assert.ok(rate > last); last = rate;
  }
  last = 0;
  for (const engagement of [0.5, 3, 8, 15]) {
    const { rate } = C.brandDeal({ ...o, followers: 5000, engagement });
    assert.ok(rate > last); last = rate;
  }
});
