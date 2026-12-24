// Home page: a one-input version of the take-home payslip.
(function () {
  const { kes, usd, takeHome } = ET;
  const form = document.getElementById('calc');
  const full = document.getElementById('full-slip');
  ET.mount((v) => {
    const feePct = Number(v.feePct);
    const r = takeHome({ grossUSD: v.gross, rate: v.rate, feePct, sha: true });
    full.href = `freelance-calc.html#gross=${v.gross}&fee=${feePct}&platform=${form.elements.feePct.selectedOptions[0].dataset.platform}`;
    return { slip: {
      rows: [
        { label: 'You billed', note: usd(v.gross), value: kes(r.gross) },
        { label: 'Platform fee', note: `${feePct}%`, value: kes(-r.platformFee), kind: 'minus' },
        { label: 'Income tax', note: 'KRA bands, after personal relief', value: kes(-r.tax), kind: 'minus' },
        { label: 'Social health (SHA)', note: '2.75%, minimum KES 300', value: kes(-r.sha), kind: 'minus' },
      ],
      total: { label: 'Yours to keep', value: kes(r.net), sub: `${usd(r.net / v.rate)} at KES ${v.rate} to the dollar` },
    } };
  });
  ET.liveRate('usd', 'rate');
})();
