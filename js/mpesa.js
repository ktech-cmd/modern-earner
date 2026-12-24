// M-PESA withdrawal charges.
(function () {
  const { kes, pct, count, agentFee, atmFee, maxWithdrawal, AGENT_BANDS } = ET;
  const agentRows = document.querySelectorAll('[data-agent]');

  ET.mount((v) => {
    let cash = Math.floor(v.amount), fee, transactions = 1;
    if (v.mode === 'balance') {
      if (cash > 250000) return { errors: { amount: 'One agent withdrawal is at most KES 250,000. Enter a balance up to 250,000.' } };
      const m = maxWithdrawal(cash);
      if (!m) return { errors: { amount: 'You need at least KES 61: the smallest withdrawal is KES 50 and costs KES 11.' } };
      ({ cash, fee } = m);
    } else ({ fee, transactions } = agentFee(cash));
    const atm = cash <= 35000 ? atmFee(cash) : null;

    // Just over a band edge? The slightly smaller withdrawal is cheaper.
    const i = AGENT_BANDS.findIndex((b) => cash >= b[0] && cash <= b[1]);
    const under = i > 0 ? AGENT_BANDS[i - 1] : null;
    const saving = under && cash - under[1] <= cash * 0.1 ? fee - under[2] : 0;
    agentRows.forEach((row, n) => row.classList.toggle('here', n === i));

    const rows = [
      { label: 'Cash you get', value: kes(cash) },
      { label: 'Agent fee', note: transactions > 1 ? `${transactions} withdrawals of up to KES 250,000` : `${count(fee / cash * 100, 1)}% of the cash`, value: kes(fee), kind: 'minus' },
      { label: 'Same cash from an ATM', note: atm ? null : 'ATMs give KES 200 to 35,000 at a time', value: atm ? `${kes(atm.fee)} fee` : 'Not available' },
    ];
    if (v.mode === 'balance') rows.push({ label: 'Left in M-PESA', value: kes(Math.floor(v.amount) - cash - fee) });
    return { slip: { rows,
      total: v.mode === 'balance' ? { label: 'Most you can withdraw', value: kes(cash), sub: `The agent fee is ${kes(fee)}` }
        : { label: 'You need in M-PESA', value: kes(cash + fee), sub: `Cash plus a ${kes(fee)} agent fee` },
      note: saving > 0 ? `Withdraw ${kes(under[1])} instead and the fee drops by ${kes(saving)}.` : null,
    } };
  });
})();
