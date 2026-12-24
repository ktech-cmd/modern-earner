// Freelance take-home payslip.
(function () {
  const { kes, usd, pct, takeHome, INSTALMENT_THRESHOLD } = ET;
  const PER_MONTH = { month: 1, week: 52 / 12, year: 1 / 12 };
  const FEES = { upwork: 10, fiverr: 20, toptal: 0, direct: 0 };
  let platform = null;

  ET.beforeCompute = (v, form) => {
    // Choosing a platform fills in its usual fee; the visitor can still change it.
    if (platform !== null && platform !== v.platform) { form.elements.fee.value = FEES[v.platform]; v.fee = FEES[v.platform]; }
    platform = v.platform;
    document.getElementById('fee-hint').textContent = {
      upwork: 'Upwork sets 0% to 15% per contract. Your proposal or offer shows the exact figure.',
      fiverr: 'Fiverr keeps 20% of each order.',
      toptal: 'Toptal adds its margin to the client\u2019s price, so your agreed rate is what you get.',
      direct: 'No platform takes a cut. Use this for a payment processor\u2019s fee if there is one.',
    }[v.platform];
  };

  ET.mount((v) => {
    const grossUSD = v.gross * PER_MONTH[v.period];
    const r = takeHome({ grossUSD, rate: v.rate, feePct: v.fee || 0, payoutPct: v.payout || 0,
      expenses: v.expenses || 0, sha: v.sha });
    const rows = [
      { label: 'You billed', note: v.period === 'month' ? usd(grossUSD) : `${usd(grossUSD)} a month on average`, value: kes(r.gross) },
      { label: 'Platform fee', note: pct(v.fee || 0), value: kes(-r.platformFee), kind: 'minus' },
    ];
    if (r.payoutCost) rows.push({ label: 'Getting it to Kenya', note: pct(v.payout), value: kes(-r.payoutCost), kind: 'minus' });
    rows.push({ label: 'You receive', value: kes(r.received), kind: 'sub' });
    if (r.expenses) rows.push({ label: 'Business expenses', value: kes(-r.expenses), kind: 'minus' });
    rows.push({ label: 'Income tax', note: `On profit of ${kes(r.profit)}`, value: kes(-r.taxGross), kind: 'minus' },
      { label: 'Personal relief', value: `+${kes(r.relief)}`, kind: 'plus' });
    if (v.sha) rows.push({ label: 'Social health (SHA)', value: kes(-r.sha), kind: 'minus' });

    const owed = r.tax + r.sha, year = r.tax * 12;
    const share = r.received > 0 ? owed / r.received * 100 : 0;
    document.getElementById('aside-share').textContent = pct(Math.ceil(share));
    document.getElementById('aside-month').textContent = kes(owed);
    document.getElementById('aside-year').textContent = kes(year);
    const quarterly = year > INSTALMENT_THRESHOLD;
    document.getElementById('instalments').hidden = !quarterly;
    document.getElementById('no-instalments').hidden = quarterly;
    for (const c of document.querySelectorAll('[data-instalment]')) c.textContent = kes(year / 4);
    document.querySelectorAll('[data-band]').forEach((row, i, all) => {
      const next = all[i + 1] ? Number(all[i + 1].dataset.band) : Infinity;
      row.classList.toggle('here', r.profit > Number(row.dataset.band) && r.profit <= next);
    });

    return { slip: { rows,
      total: { label: r.net < 0 ? 'Short this month' : 'Take-home a month', value: kes(r.net), sub: `${usd(r.net / v.rate)}, or ${kes(r.net * 12)} a year` },
      note: r.gross > 0 && r.net >= 0 ? `You keep ${pct(r.net / r.gross * 100)} of what you bill.` : 'Costs are higher than what you receive.',
    } };
  });
  ET.liveRate('usd', 'rate');
})();
