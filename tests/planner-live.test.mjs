import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyForecast, forecastLine, symbolWords } from '../src/lib/forecast.mjs';
import { parseIncidents, newsFor } from '../src/lib/trainNews.mjs';

const at = (time, temp, wind, hours, mm, code) => ({ time, data: { instant: { details: { air_temperature: temp, wind_speed: wind } }, [`next_${hours}_hours`]: { details: { precipitation_amount: mm }, summary: { symbol_code: code } } } });

test('hourly and six-hourly forecasts become one line a day', () => {
  const ts = [];
  for (let h = 0; h < 24; h++) ts.push(at(`2027-01-02T${String(h).padStart(2, '0')}:00:00Z`, h === 13 ? 7.6 : 3, 4, 1, h < 6 ? 5 : 0, 'partlycloudy_day'));
  ts.push(at('2027-01-06T06:00:00Z', 8, 11, 6, 0.4, 'cloudy'), at('2027-01-06T12:00:00Z', 9, 12, 6, 3, 'rain'), at('2027-01-06T18:00:00Z', 12, 30, 6, 9, 'heavyrain'));
  const [a, b] = dailyForecast({ properties: { timeseries: ts } });
  assert.deepEqual([a.date, a.max, a.wet], ['2027-01-02', 8, false]); // rain overnight doesn't count
  assert.equal(forecastLine(a), 'Sunny spells, up to 8°C.');
  assert.deepEqual([b.date, b.wet, b.rain], ['2027-01-06', true, 3.4]);
  assert.equal(forecastLine(b), 'Rain, up to 9°C, windy (27 mph).');
});

test('no forecast, no days; codes read as words', () => {
  assert.deepEqual(dailyForecast({}), []);
  assert.equal(symbolWords('lightrainshowers_day'), 'Light rain showers');
  assert.equal(symbolWords('clearsky_day'), 'Sunny');
});

const incident = (op, summary, extra = '', to = '2027-02-07T23:59:00.000Z') => `<PtIncident><ValidityPeriod><com:StartTime>2027-02-07T00:00:00.000Z</com:StartTime>${to && `<com:EndTime>${to}</com:EndTime>`}</ValidityPeriod><Planned>true</Planned><Summary><![CDATA[${summary}]]></Summary><Description><![CDATA[<p>Work near Sandhills</p>]]></Description><InfoLinks><InfoLink><Uri>https://www.nationalrail.co.uk/x</Uri></InfoLink></InfoLinks><Affects><Operators><AffectedOperator><OperatorRef>${op}</OperatorRef></AffectedOperator></Operators></Affects>${extra}</PtIncident>`;
test('only open incidents for our trains are kept', () => {
  const xml = `<Incidents>${incident('ME', 'Buses replace trains to Southport &amp; Formby')}${incident('GW', 'Delays at Southport')}${incident('ME', 'Delays at Chester')}${incident('ME', 'Southport signal fault', '<ClearedIncident>true</ClearedIncident>')}</Incidents>`;
  assert.deepEqual(parseIncidents(xml, { operators: ['ME', 'NT'], words: ['Southport'] }), [{ from: '2027-02-07', to: '2027-02-07', text: 'Buses replace trains to Southport & Formby', link: 'https://www.nationalrail.co.uk/x' }]);
});

test('news shows only on the days it applies', () => {
  const list = [{ from: '2027-01-10', to: '2027-01-10', text: 'a' }, { from: '2027-01-01', to: '', text: 'b' }];
  const on = (d) => newsFor(list, d, '2027-01-01').map((n) => n.text).join('');
  assert.equal(on('2027-01-10'), 'a');
  assert.equal(on('2027-01-02'), 'b');
  assert.equal(on('2027-01-09'), '');
});
