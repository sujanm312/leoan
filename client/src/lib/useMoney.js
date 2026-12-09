import { useMemo } from 'react';
import { useSettings } from '../components/SiteLayout.jsx';
import { useLocationState, currencyFor, makeFormatter, convert } from './currency.js';

// money(inrAmount, variantPrices?) → "£230" for a UK visitor, "₹24,500" in India.
export function useMoney() {
  const settings = useSettings();
  const loc = useLocationState();
  return useMemo(() => {
    const cur = currencyFor(loc?.country || 'IN', settings);
    const fmt = makeFormatter(cur);
    const money = (inr, prices) => fmt(convert(inr, cur, prices));
    money.code = cur.code;
    money.isINR = cur.code === 'INR';
    // sum of bag lines, each line in its own price for this currency
    money.lines = (items, extraInr = 0) => fmt(items.reduce((s, it) => s + convert(it.price * it.qty, cur, it.prices && Object.fromEntries(Object.entries(it.prices).map(([k, v]) => [k, v * it.qty]))), 0) + (extraInr ? convert(extraInr, cur) : 0));
    money.range = (priceBy, fallback) => {
      const r = priceBy?.[cur.code];
      if (r) return r.min === r.max ? fmt(r.min) : `From ${fmt(r.min)}`;
      return fallback ? (fallback.min === fallback.max ? money(fallback.min) : `From ${money(fallback.min)}`) : '';
    };
    return money;
  }, [settings, loc?.country]);
}
