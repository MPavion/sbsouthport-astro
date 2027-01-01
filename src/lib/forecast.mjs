// Turns MET Norway's forecast (api.met.no, CC BY 4.0) into one plain line per day for the day planner.

const local = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
function localTime(iso) {
  const p = Object.fromEntries(local.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

/** Plain words for a MET symbol code such as "lightrainshowers_day". */
export function symbolWords(code = '') {
  const c = code.replace(/_.*$/, '');
  if (/thunder/.test(c)) return 'Thunderstorms';
  const how = /^heavy/.test(c) ? 'Heavy ' : /^light/.test(c) ? 'Light ' : '';
  const what = /sleet/.test(c) ? 'sleet' : /snow/.test(c) ? 'snow' : /rain/.test(c) ? 'rain' : '';
  if (what) { const t = `${how}${what}${/showers/.test(c) ? ' showers' : ''}`; return t[0].toUpperCase() + t.slice(1); }
  return { clearsky: 'Sunny', fair: 'Mostly sunny', partlycloudy: 'Sunny spells', cloudy: 'Cloudy', fog: 'Foggy' }[c] ?? '';
}

/** [{ date, words, max, rain, wind, wet }] for the daytime (9am to 6pm) of each day the forecast covers. */
export function dailyForecast(json) {
  const days = new Map();
  for (const t of json?.properties?.timeseries ?? []) {
    const { date, hour } = localTime(t.time);
    const { instant, next_1_hours: h1, next_6_hours: h6 } = t.data ?? {};
    // Hourly for the first few days, then blocks of six hours.
    const span = h1 ? 1 : h6 ? 6 : 0;
    if (!span || hour < (span === 1 ? 9 : 6) || hour >= 18) continue;
    const next = h1 ?? h6;
    const d = days.get(date) ?? { date, hours: 0, temps: [], winds: [], rain: 0, codes: [] };
    d.hours += span;
    d.temps.push(instant.details.air_temperature);
    d.winds.push(instant.details.wind_speed);
    d.rain += next.details?.precipitation_amount ?? 0;
    d.codes.push({ code: next.summary?.symbol_code ?? '', away: Math.abs(hour - 13) });
    days.set(date, d);
  }
  return [...days.values()].filter((d) => d.hours >= 4).map((d) => {
    const wet = d.rain >= 1.5;
    const noon = [...d.codes].sort((a, b) => a.away - b.away);
    // On a wet day name the rain, even if it happens to be dry at lunchtime.
    const code = (wet && noon.find((c) => /rain|sleet|snow/.test(c.code)) || noon[0]).code;
    return { date: d.date, words: symbolWords(code), max: Math.round(Math.max(...d.temps)), rain: Math.round(d.rain * 10) / 10, wind: Math.round(Math.max(...d.winds) * 2.237), wet };
  });
}

/** "Light rain, up to 8°C, windy (30 mph)." */
export function forecastLine(d) {
  const wind = d.wind >= 35 ? `, very windy (${d.wind} mph)` : d.wind >= 22 ? `, windy (${d.wind} mph)` : '';
  return `${d.words || (d.wet ? 'Rain' : 'Dry')}, up to ${d.max}°C${wind}.`;
}
