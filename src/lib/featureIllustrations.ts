// Hand-drawn spot illustrations for the featured tiles at the top of the home page.
// Drawn for this site (no third-party artwork). Each shape is drawn twice: once as a
// flat colour slightly offset, once as an ink outline, like a two-pass screen print.
// Colours come from CSS classes (sea, sky, sand, cream, red, sun, ale) so each town's
// site.config.json colours carry through. Keyed by artwork name, not category id, so a
// new town can point any category at any drawing in site.config.json.

const ART: Record<string, string> = {
  // Victorian pier on iron legs, a kiosk and a big wheel, over the sea.
  pier: `
    <path class="sea" d="M2 54q4-3 8 0t8 0 8 0 8 0 8 0 8 0 8 0 8 0V62H2Z"/>
    <path d="M10 48v8M20 48v8M30 48v8M40 48v8M50 48v8M58 48v8"/>
    <circle class="sky" cx="42" cy="23" r="14"/>
    <path d="M42 9v28M28 23h28M32 13l20 20M52 13 32 33M42 23 34 44M42 23l8 21"/>
    <circle class="red" cx="42" cy="9" r="2.6"/><circle class="red" cx="56" cy="23" r="2.6"/>
    <circle class="red" cx="28" cy="23" r="2.6"/><circle class="red" cx="42" cy="37" r="2.6"/>
    <path class="cream" d="M8 44V33h12v11Z"/>
    <path class="red" d="M6 33q8-10 16 0Z"/>
    <path d="M14 26v-4"/>
    <path class="sand" d="M3 44h58v4H3Z"/>`,
  // Fish and chips on a plate, with a fork and knife.
  plate: `
    <circle class="cream" cx="32" cy="34" r="19"/>
    <circle class="sand" cx="32" cy="34" r="12.5"/>
    <path class="sea" d="M21 30q6-7 14 0-8 7-14 0Z"/>
    <path class="sea" d="M35 30l6-4.5v9Z"/>
    <path class="sun nl" d="M25 37h3.5l1 9H26Z"/><path class="sun nl" d="M31 37h3.5v9H31Z"/><path class="sun nl" d="M37 37h3.5l-1 9H36Z"/>
    <path d="M5 12v9q3 3 6 0v-9M8 12v9M8 24v30"/>
    <path class="cream" d="M57 12q-6 5-4 19h4Z"/><path d="M57 31v23"/>`,
  // A pint of ale with a head on a beer mat.
  pint: `
    <ellipse class="red" cx="31" cy="57" rx="19" ry="3.5"/>
    <path class="ale" d="M18 16h26l-2 13q-1 4 0 8l-2 19H22l-2-19q1-4 0-8Z"/>
    <path class="cream" d="M17 17q-1-7 7-6 3-5 9-2 6-3 9 2 6 0 5 6Z"/>
    <circle class="cream nl" cx="27" cy="32" r="1.6"/><circle class="cream nl" cx="34" cy="40" r="1.6"/><circle class="cream nl" cx="29" cy="47" r="1.6"/>`,
  // A classical portico with an arched door: the town's museum and gallery buildings.
  portico: `
    <path class="red" d="M32 8V2l7 2-7 2"/>
    <path class="cream" d="M7 22 32 8l25 14Z"/>
    <circle class="sky" cx="32" cy="16.5" r="3"/>
    <path class="sand" d="M7 22h50v5H7Z"/>
    <path class="cream" d="M11 27h6v23h-6ZM21 27h6v23h-6ZM37 27h6v23h-6ZM47 27h6v23h-6Z"/>
    <path class="sea" d="M28 50V37a4 4 0 0 1 8 0v13Z"/>
    <path class="sand" d="M6 50h52v4H6ZM3 54h58v4H3Z"/>`,
  // A spotted teacup on a saucer, steaming.
  teacup: `
    <ellipse class="cream" cx="30" cy="52" rx="22" ry="5"/>
    <path d="M46 34q9 0 9 6t-9 6"/>
    <path class="sky" d="M13 30h34v5q0 16-17 16T13 35Z"/>
    <ellipse class="ale" cx="30" cy="30" rx="17" ry="3.2"/>
    <circle class="red" cx="20" cy="39" r="1.8"/><circle class="red" cx="30" cy="43" r="1.8"/><circle class="red" cx="40" cy="39" r="1.8"/>
    <path d="M23 23q-3-4 0-7t0-7M31 22q-3-4 0-7t0-7M39 23q-3-4 0-7t0-7"/>`,
};

export function featureIllustration(name: string): string | undefined {
  const s = ART[name];
  if (!s) return undefined;
  return `<svg class="ill" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g class="fl" transform="translate(1.6 1.6)">${s}</g><g class="ln">${s}</g></svg>`;
}
