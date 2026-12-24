// USDT to shillings, down to cash in hand.
(function () {
  const { kes, count, pct, cryptoToKes } = ET;

  ET.beforeCompute = (v, f) => {
    // Until the visitor types an offer, assume one 2% under the market rate.
    if (ET.canFill('offer') && v.market > 0) {
      v.offer = Number((v.market * 0.98).toFixed(2));
      f.elements.offer.value = v.offer.toFixed(2);
    }
  };
  ET.mount((v) => {
    const o = { amount: v.amount, market: v.market, offer: v.offer, feePct: v.fee || 0, flatFee: v.flat || 0, cash: v.out === 'cash' };
    const r = cryptoToKes(o);
    if (!r) return { errors: { amount: 'The fees use up this amount. Enter a larger one.' } };
    const rows = [
      { label: 'Value at the market rate', note: `${count(o.amount, 2)} USDT at ${count(o.market, 2)}`, value: kes(r.market) },
      { label: 'Lower offer rate', note: `${count(o.offer, 2)}, ${pct(Math.abs(1 - o.offer / o.market) * 100)} ${o.offer > o.market ? 'above' : 'under'} market`, value: kes(-r.spreadCost), kind: r.spreadCost > 0 ? 'minus' : 'plus' },
      { label: 'Platform and network fees', note: `${count(r.platformFee + o.flatFee, 2)} USDT`, value: kes(-(r.platformFee + o.flatFee) * o.market), kind: 'minus' },
      { label: 'Excise duty', note: '10% of those fees', value: kes(-r.excise), kind: 'minus' },
      { label: 'Arrives in M-PESA', value: kes(r.wallet), kind: 'sub' },
    ];
    if (o.cash) rows.push({ label: 'Agent withdrawal', note: r.transactions > 1 ? `${r.transactions} withdrawals` : null, value: kes(-r.agent), kind: 'minus' });

    document.getElementById('offers').replaceChildren(...[0, 1, 2, 3, 5].map((under) => {
      const offer = o.market * (1 - under / 100), x = cryptoToKes({ ...o, offer });
      return ET.el('tr', {}, ET.el('th', { scope: 'row', textContent: under ? `${under}% under market` : 'Market rate' }),
        ...[count(offer, 2), x ? kes(x.net) : 'Too small'].map((t) => ET.el('td', { className: 'num', textContent: t })));
    }));
    return { slip: { rows,
      total: { label: o.cash ? 'Cash in hand' : 'In your M-PESA', value: kes(r.net), sub: `KES ${count(r.net / o.amount, 2)} for each USDT` },
      note: r.lost > 0 ? `Cashing out costs you ${kes(r.lost)}, or ${pct(r.lost / r.market * 100)}.` : null,
    } };
  });
  ET.liveRate('usdt', 'market');
})();
