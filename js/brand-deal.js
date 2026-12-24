// Sponsored post pricing.
(function () {
  const { kes, usd, count, pct, brandDeal, POSTS, BRAND_NICHES, BRAND_AUDIENCES } = ET;
  const form = document.getElementById('calc');
  ET.options(form.elements.post, POSTS, 'instagram_reel');
  ET.options(form.elements.niche, BRAND_NICHES, 'lifestyle');
  ET.options(form.elements.audience, BRAND_AUDIENCES, 'ke');
  const LEVEL = ['Below typical', 'Typical', 'Above average', 'Excellent'];

  ET.mount((v) => {
    const r = brandDeal({ followers: v.followers, engagement: v.engagement, post: v.post, niche: v.niche, audience: v.audience });
    const times = (n) => `\u00d7 ${Number(n.toFixed(2))}`;
    document.getElementById('packages').replaceChildren(...[
      ['One post', 'A single sponsored piece', r.rate],
      ['Three posts', 'Booked together, about 17% off each', r.bundle],
      ['Monthly retainer', 'Four posts a month', r.retainer],
      ['Retainer with exclusivity', 'Four posts, and no competing brands for 30 days', r.exclusive],
    ].map(([name, what, n]) => ET.el('tr', {},
      ET.el('th', { scope: 'row' }, name, ET.el('div', { className: 'hint', textContent: what })),
      ET.el('td', { className: 'num', textContent: usd(n, 0) }), ET.el('td', { className: 'num', textContent: kes(n * v.rate) }))));

    const [low, avg, good] = r.benchmark;
    const tips = [];
    if (r.level === 3) tips.push('Your engagement is excellent for this format. Open your pitch with it.');
    if (r.level === 0) tips.push(`Engagement under ${low}% lowers this rate. Typical for this format is around ${avg}%, and ${good}% is excellent.`);
    if (r.audience < 0.4) tips.push('Brands selling to your audience\u2019s country care about local reach. Pitch companies that sell there, and show where your followers live.');
    if (v.followers < 10000) tips.push('With under 10,000 followers, sell the niche: who follows you, and what they buy.');
    tips.push('Charge separately if the brand wants to run your content as its own ad. Agree where and for how long.',
      'Ask for part of the fee before you start, and put the number of revisions in writing.');
    document.getElementById('tips').replaceChildren(...tips.map((t) => ET.el('li', { textContent: t })));

    return { slip: {
      rows: [
        { label: 'Base for your following', note: `${count(v.followers)} followers, ${POSTS[v.post][0]}`, value: usd(r.base, 0) },
        { label: 'Engagement', note: `${pct(v.engagement)}: ${LEVEL[r.level].toLowerCase()} for this format`, value: times(r.engagement) },
        { label: 'Niche', note: BRAND_NICHES[v.niche][0], value: times(r.niche) },
        { label: 'Audience', note: BRAND_AUDIENCES[v.audience][0], value: times(r.audience) },
        { label: 'Lowest to accept', note: usd(r.low, 0), value: kes(r.low * v.rate) },
        { label: 'Opening ask', note: usd(r.high, 0), value: kes(r.high * v.rate) },
      ],
      total: { label: 'Fair rate for one', value: kes(r.rate * v.rate), sub: usd(r.rate, 0) },
    } };
  });
  ET.liveRate('usd', 'rate');
})();
