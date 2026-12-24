// Hourly rate, worked backwards from a take-home target.
(function () {
  const { kes, usd, count, pct, hourlyRate } = ET;
  ET.mount((v) => {
    const o = { target: v.target, expenses: v.expenses || 0, feePct: v.fee || 0, weeksOff: v.weeksOff || 0,
      hoursWeek: v.hours, billablePct: v.billable, tax: v.tax, sha: v.sha };
    const r = hourlyRate(o);
    const hourly = r.hourly / v.rate;
    const rows = [{ label: 'You want to keep', value: kes(o.target) }];
    if (o.tax) rows.push({ label: 'Income tax', value: `+${kes(r.tax)}` });
    if (o.sha) rows.push({ label: 'Social health (SHA)', value: `+${kes(r.sha)}` });
    if (o.expenses) rows.push({ label: 'Business expenses', value: `+${kes(o.expenses)}` });
    if (r.platformFee) rows.push({ label: 'Platform fee', note: `${pct(o.feePct)} of what you bill`, value: `+${kes(r.platformFee)}` });
    rows.push({ label: 'Bill each month', note: usd(r.invoice / v.rate, 0), value: kes(r.invoice), kind: 'sub' },
      { label: 'Hours you can bill', note: `${pct(o.billablePct)} of ${count(o.hoursWeek)} a week, ${count(52 - o.weeksOff)} weeks a year`, value: `${count(r.billableMonth, 1)} a month` });

    const table = [
      ['An hour', hourly], ['A billable day of 6 hours', hourly * 6],
      ['A working week', r.weekly / v.rate], ['An average month', r.invoice / v.rate],
    ];
    document.getElementById('quotes').replaceChildren(...table.map(([label, n]) => ET.el('tr', {},
      ET.el('th', { scope: 'row', textContent: label }),
      ...[usd(n), usd(n * 1.2), kes(n * v.rate)].map((t) => ET.el('td', { className: 'num', textContent: t })))));
    return { slip: { rows,
      total: { label: 'Charge at least', value: `${usd(hourly)} an hour`, sub: `${kes(r.hourly)} an hour` },
      note: 'This is break-even for your target. Slow months and late payers are not in it, so quote higher.',
    } };
  });
  ET.liveRate('usd', 'rate');
})();
