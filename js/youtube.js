// YouTube ad revenue estimate.
(function () {
  const { kes, usd, count, youtube, NICHES, VIEWERS } = ET;
  const form = document.getElementById('calc');
  ET.options(form.elements.niche, NICHES, 'education');
  ET.options(form.elements.audience, VIEWERS, 'ke');

  ET.mount((v) => {
    const o = { niche: v.niche, audience: v.audience, ownRpm: v.ownRpm || 0 };
    const r = youtube({ ...o, views: v.views });
    const own = o.ownRpm > 0;
    document.getElementById('milestones').replaceChildren(...[10000, 50000, 100000, 500000, 1000000].map((views) => {
      const m = youtube({ ...o, views });
      return ET.el('tr', {}, ET.el('th', { scope: 'row', textContent: count(views) }),
        ...[usd(m.low, 0), usd(m.mid, 0), usd(m.high, 0), kes(m.mid * v.rate)].map((t) => ET.el('td', { className: 'num', textContent: t })));
    }));
    document.getElementById('to-takehome').href = `freelance-calc.html#gross=${r.mid.toFixed(2)}&platform=direct&fee=0`;
    return { slip: {
      rows: [
        { label: 'Views a month', value: count(v.views) },
        { label: 'RPM used', note: own ? 'Yours, give or take 20%' : `${NICHES[v.niche][0]}, viewers in ${VIEWERS[v.audience][0]}`, value: `${usd(r.rpm[0])} to ${usd(r.rpm[2])}` },
        { label: 'Low month', note: usd(r.low), value: kes(r.low * v.rate) },
        { label: 'High month', note: usd(r.high), value: kes(r.high * v.rate) },
      ],
      total: { label: 'Middle estimate', value: kes(r.mid * v.rate), sub: `${usd(r.mid)} a month, before tax` },
      note: v.audience === 'us' ? 'Google can withhold US tax of up to 30% on what you earn from viewers in the US. That is not deducted here.' : null,
    } };
  });
  ET.liveRate('usd', 'rate');
})();
