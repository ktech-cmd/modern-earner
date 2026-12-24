// EarnerTools: rates, tariffs and formulas shared by every calculator.
// No DOM access here, so `node --test` can check the maths.
// When a rate changes, change it here once, then update the "checked" dates on the pages.
(function (root) {
  'use strict';

  // KRA individual income tax, KES per month. Unchanged by the Finance Act 2026.
  // https://www.kra.go.ke/individual/filing-paying/types-of-taxes/paye
  const TAX_BANDS = [
    { upTo: 24000, rate: 0.10 },
    { upTo: 32333, rate: 0.25 },
    { upTo: 500000, rate: 0.30 },
    { upTo: 800000, rate: 0.325 },
    { upTo: Infinity, rate: 0.35 },
  ];
  const PERSONAL_RELIEF = 2400;

  // Social Health Authority: 2.75%, at least KES 300 a month.
  // https://www.sha.go.ke/premium-rates/
  const SHA = { rate: 0.0275, min: 300 };

  // Instalment tax applies when the year's tax is above this (KES).
  const INSTALMENT_THRESHOLD = 40000;

  // Excise duty on fees charged by virtual asset service providers.
  const VASP_EXCISE = 0.10;

  // M-PESA withdrawal tariff, KES. Safaricom tariff last updated 4 August 2026.
  const AGENT_BANDS = [
    [50, 100, 11], [101, 2500, 29], [2501, 3500, 52], [3501, 5000, 69],
    [5001, 7500, 87], [7501, 10000, 115], [10001, 15000, 167], [15001, 20000, 185],
    [20001, 35000, 197], [35001, 50000, 278], [50001, 250000, 309],
  ];
  const ATM_BANDS = [[200, 2500, 35], [2501, 5000, 69], [5001, 10000, 115], [10001, 35000, 203]];

  // Used until a live rate arrives, or if it never does.
  const DEFAULT_RATE = 130;

  function taxBeforeRelief(monthly) {
    let tax = 0, from = 0;
    for (const b of TAX_BANDS) {
      if (monthly <= from) break;
      tax += (Math.min(monthly, b.upTo) - from) * b.rate;
      from = b.upTo;
    }
    return tax;
  }
  const incomeTax = (monthly) => Math.max(0, taxBeforeRelief(monthly) - PERSONAL_RELIEF);
  const shaContribution = (monthly) => Math.max(SHA.min, monthly * SHA.rate);

  // Platform fee, payout cost, expenses, then tax on the profit. Monthly KES out.
  function takeHome(o) {
    const gross = o.grossUSD * o.rate;
    const platformFee = gross * o.feePct / 100;
    const payoutCost = (gross - platformFee) * (o.payoutPct || 0) / 100;
    const received = gross - platformFee - payoutCost;
    const expenses = o.expenses || 0;
    const profit = Math.max(0, received - expenses);
    const taxGross = taxBeforeRelief(profit);
    const relief = Math.min(taxGross, PERSONAL_RELIEF);
    const tax = taxGross - relief;
    const sha = o.sha ? shaContribution(profit) : 0;
    return { gross, platformFee, payoutCost, received, expenses, profit, taxGross, relief, tax, sha,
      net: received - expenses - tax - sha };
  }

  // Profit that leaves `net` after tax (and SHA). Net rises with profit, so bisect.
  function profitForNet(net, o) {
    const after = (p) => p - (o.tax ? incomeTax(p) : 0) - (o.sha ? shaContribution(p) : 0);
    let lo = 0, hi = (net + 1000) * 2;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2;
      if (after(mid) < net) lo = mid; else hi = mid;
    }
    return hi;
  }

  function hourlyRate(o) {
    const profit = profitForNet(o.target, o);
    const tax = o.tax ? incomeTax(profit) : 0;
    const sha = o.sha ? shaContribution(profit) : 0;
    const needed = profit + o.expenses;
    const invoice = needed / (1 - o.feePct / 100);
    const weeks = 52 - o.weeksOff;
    const billableWeek = o.hoursWeek * o.billablePct / 100;
    const billableMonth = billableWeek * weeks / 12;
    const hourly = invoice / billableMonth;
    return { profit, tax, sha, needed, invoice, platformFee: invoice - needed,
      billableWeek, billableMonth, hourly, weekly: invoice * 12 / weeks };
  }

  function bandFee(bands, amount) {
    const b = bands.find((x) => amount >= x[0] && amount <= x[1]);
    return b ? b[2] : null;
  }
  // Amounts over one transaction's maximum are split into several withdrawals.
  function withdrawalFee(bands, amount) {
    const max = bands[bands.length - 1][1];
    const a = Math.floor(amount);
    if (a < bands[0][0]) return null;
    let n = Math.floor(a / max), rest = a % max;
    let fee = n * bandFee(bands, max);
    if (rest > 0) {
      const f = bandFee(bands, rest);
      if (f === null) return null;
      fee += f; n += 1;
    }
    return { fee, transactions: n };
  }
  const agentFee = (a) => withdrawalFee(AGENT_BANDS, a);
  const atmFee = (a) => withdrawalFee(ATM_BANDS, a);

  // Most cash one agent withdrawal can give from a wallet balance.
  function maxWithdrawal(balance) {
    for (let i = AGENT_BANDS.length - 1; i >= 0; i--) {
      const [min, max, fee] = AGENT_BANDS[i];
      const cash = Math.min(max, Math.floor(balance) - fee);
      if (cash >= min) return { cash, fee };
    }
    return null;
  }

  function cryptoToKes(o) {
    const platformFee = o.amount * o.feePct / 100;
    const sold = o.amount - platformFee - o.flatFee;
    if (sold <= 0) return null;
    const excise = (platformFee + o.flatFee) * o.offer * VASP_EXCISE;
    const wallet = sold * o.offer - excise;
    const w = o.cash ? agentFee(wallet) : { fee: 0, transactions: 0 };
    if (!w) return null;
    const market = o.amount * o.market;
    const net = wallet - w.fee;
    return { market, platformFee, sold, excise, wallet, agent: w.fee, transactions: w.transactions,
      spreadCost: sold * (o.market - o.offer), net, lost: market - net };
  }

  // US RPM ranges in USD: revenue per 1,000 total views, after YouTube's share.
  const NICHES = {
    finance: ['Finance and investing', 9, 25],
    saas: ['SaaS and B2B marketing', 8, 22],
    business: ['Business and entrepreneurship', 6.5, 18],
    crypto: ['Crypto and Web3', 5, 16],
    tech: ['Tech, AI and software', 5, 14],
    education: ['Education and how-to', 3.5, 10],
    health: ['Health and fitness', 3, 9],
    travel: ['Travel', 2.5, 8],
    beauty: ['Beauty and fashion', 2.5, 7.5],
    food: ['Food and cooking', 2, 7],
    news: ['News and politics', 2, 6],
    lifestyle: ['Lifestyle and vlogs', 1.5, 5.5],
    kids: ['Kids and family', 1.5, 5],
    gaming: ['Gaming', 1, 4.5],
    entertainment: ['Entertainment and comedy', 1, 4.5],
  };
  const VIEWERS = {
    ke: ['Kenya', 0.15], ng: ['Nigeria', 0.18], in: ['India', 0.25], ph: ['Philippines', 0.20],
    pk: ['Pakistan', 0.15], us: ['United States', 1], uk: ['United Kingdom', 0.85],
    ca: ['Canada', 0.80], au: ['Australia', 0.80], de: ['Germany', 0.75], mixed: ['Mixed or global', 0.50],
  };
  function youtube(o) {
    const n = NICHES[o.niche], mult = VIEWERS[o.audience][1];
    const rpm = o.ownRpm > 0 ? [o.ownRpm * 0.8, o.ownRpm, o.ownRpm * 1.2]
      : [n[1] * mult, (n[1] + n[2]) / 2 * mult, n[2] * mult];
    const usd = rpm.map((r) => o.views / 1000 * r);
    return { rpm, low: usd[0], mid: usd[1], high: usd[2] };
  }

  // Sponsored posts: USD per 1,000 followers, engagement weight, [low, average, good] engagement %.
  const POSTS = {
    instagram_reel: ['Instagram Reel', 14, 2.2, [2, 5, 10]],
    instagram_post: ['Instagram post', 10, 2.0, [1, 3, 6]],
    instagram_story: ['Instagram Stories, set of 3', 5, 1.5, [1, 3, 7]],
    tiktok_video: ['TikTok video', 8, 1.8, [3, 8, 15]],
    youtube_integration: ['YouTube integration, about 60 seconds', 20, 2.5, [1, 3, 6]],
    youtube_dedicated: ['YouTube dedicated video', 40, 3.0, [1, 3, 6]],
    linkedin: ['LinkedIn post', 12, 2.0, [1, 3, 7]],
    twitter_x: ['X post', 3, 1.2, [0.5, 1, 3]],
  };
  const BRAND_NICHES = {
    finance: ['Finance and investing', 2.2], tech: ['Tech and software', 2.0], crypto: ['Crypto and Web3', 1.9],
    business: ['Business and entrepreneurship', 1.8], health: ['Health and wellness', 1.6],
    beauty: ['Beauty and fashion', 1.5], fitness: ['Fitness and sport', 1.5], travel: ['Travel', 1.4],
    education: ['Education and how-to', 1.4], food: ['Food and cooking', 1.3], parenting: ['Parenting and family', 1.3],
    gaming: ['Gaming', 1.2], lifestyle: ['Lifestyle and vlogs', 1.0],
  };
  const BRAND_AUDIENCES = {
    ke: ['Kenya', 0.25], ng: ['Nigeria', 0.22], za: ['South Africa', 0.35], in: ['India', 0.20],
    ph: ['Philippines', 0.22], us: ['United States', 1], uk: ['United Kingdom', 0.85], ca: ['Canada', 0.80],
    au: ['Australia', 0.78], eu: ['Europe, mixed', 0.70], mixed: ['Mixed or global', 0.50],
  };
  // Each further thousand followers is worth less. Marginal, like tax bands,
  // so gaining a follower never lowers the rate.
  const FOLLOWER_BANDS = [[50000, 1], [100000, 0.8], [500000, 0.75], [1000000, 0.5], [Infinity, 0.4]];
  function weightedFollowers(f) {
    let total = 0, from = 0;
    for (const [to, w] of FOLLOWER_BANDS) {
      if (f <= from) break;
      total += (Math.min(f, to) - from) * w;
      from = to;
    }
    return total;
  }
  function brandDeal(o) {
    const p = POSTS[o.post], [low, avg, good] = p[3];
    const level = o.engagement >= good ? 3 : o.engagement >= avg ? 2 : o.engagement >= low ? 1 : 0;
    const base = weightedFollowers(o.followers) / 1000 * p[1];
    const engagement = 1 + ([0.8, 1, 1.2, 1.5][level] - 1) * p[2] * 0.5;
    const niche = BRAND_NICHES[o.niche][1], audience = BRAND_AUDIENCES[o.audience][1];
    const rate = base * engagement * niche * audience;
    return { base, engagement, niche, audience, level, benchmark: p[3], rate,
      low: rate * 0.75, high: rate * 1.35, bundle: rate * 2.5, retainer: rate * 4, exclusive: rate * 6 };
  }

  const api = { TAX_BANDS, PERSONAL_RELIEF, SHA, INSTALMENT_THRESHOLD, VASP_EXCISE, AGENT_BANDS, ATM_BANDS,
    DEFAULT_RATE, NICHES, VIEWERS, POSTS, BRAND_NICHES, BRAND_AUDIENCES,
    taxBeforeRelief, incomeTax, shaContribution, takeHome, profitForNet, hourlyRate,
    agentFee, atmFee, maxWithdrawal, cryptoToKes, youtube, brandDeal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ET = api;
})(typeof window !== 'undefined' ? window : globalThis);
