// Hand-drawn category pictures, drawn for this site (no third-party artwork).
// Each shape is drawn twice: once as a flat colour slightly offset, once as an ink
// outline, like a two-pass screen print. Colours come from CSS classes (sea, sky,
// sand, cream, red, sun, ale, leaf, ink) so each town's site.config.json colours carry
// through. Shapes with the class "nl" get colour only, no outline.
//
// Every category gets a picture: an exact id match, then the first keyword rule that
// fits, then the signpost. New towns and new categories therefore always show one.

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
  // A classical portico with an arched door.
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
  // A seafront hotel with a flag and a canopy over the door.
  hotel: `
    <path d="M32 14V4"/><path class="red" d="M32 4l9 3-9 3Z"/>
    <path class="cream" d="M10 20h44v36H10Z"/>
    <path class="sea" d="M7 14h50v6H7Z"/>
    <path class="sky" d="M15 25h7v8h-7ZM28.5 25h7v8h-7ZM42 25h7v8h-7ZM15 38h7v8h-7ZM42 38h7v8h-7Z"/>
    <path class="ale" d="M27 56V46a5 5 0 0 1 10 0v10Z"/>
    <path class="red" d="M24 40h16l-2 4H26Z"/>
    <path class="sand" d="M4 56h56v4H4Z"/>`,
  // Scissors, open.
  scissors: `
    <path class="cream" d="M24 41 40 8l3 2-14 33Z"/>
    <path class="cream" d="M40 41 24 8l-3 2 14 33Z"/>
    <circle class="sky" cx="20" cy="47" r="7"/><circle class="sky" cx="44" cy="47" r="7"/>
    <circle class="red" cx="32" cy="27" r="2.4"/>`,
  // A hand mirror and a lipstick.
  mirror: `
    <path class="red" d="M25 38h6v20h-6Z"/>
    <ellipse class="cream" cx="28" cy="22" rx="14" ry="16"/>
    <ellipse class="sky" cx="28" cy="22" rx="9" ry="11"/>
    <path d="M24 16q2-4 6-4"/>
    <path class="sun" d="M44 40h10v18H44Z"/><path class="red" d="M45.5 40V29l7-4v15Z"/>`,
  // A plug with a lightning flash.
  plug: `
    <path class="sand" d="M25 10h4v14h-4ZM35 10h4v14h-4Z"/>
    <path d="M32 48v4q0 6 8 6h16"/>
    <path class="cream" d="M18 24h28v14q0 10-14 10T18 38Z"/>
    <path class="sun" d="M34 27l-7 10h5l-2 7 8-11h-5l2-6Z"/>`,
  // A rooftop TV aerial on a chimney, with a satellite dish.
  aerial: `
    <path class="red" d="M12 46h18v14H12Z"/><path d="M12 53h18M21 46v7"/>
    <path d="M21 46V8M8 15h28M11 11v8M17 11v8M23 11v8M29 11v8M35 12v6"/>
    <path class="cream" d="M41 28q15-3 17 14q-13 5-17-14Z"/>
    <path d="M49 39l-7 6v8"/><circle class="sun" cx="45" cy="35" r="2.5"/>`,
  // A tap with a drip.
  tap: `
    <path class="cream" d="M22 12h4v8h-4Z"/><path class="red" d="M15 8h18v4H15Z"/>
    <path class="sand" d="M6 20h30q12 0 12 12v6H38v-6q0-2-2-2H6Z"/>
    <path class="sea" d="M43 42q-6 8-6 11a6 6 0 0 0 12 0q0-3-6-11Z"/>`,
  // A hard hat on a brick wall.
  hardhat: `
    <path class="red" d="M10 50h44v8H10Z"/><path d="M22 50v8M34 50v8M46 50v8"/>
    <path class="sun" d="M12 40q0-24 20-24t20 24Z"/>
    <path class="sand" d="M28 16.5h8V40h-8Z"/>
    <path class="sun" d="M6 40h52v6H6Z"/>`,
  // A paint roller.
  roller: `
    <path d="M46 16h6v12H30v8"/>
    <path class="red" d="M10 10h36v12H10Z"/>
    <path class="ale" d="M27 36h6v20h-6Z"/>
    <path class="red nl" d="M12 26h3v10h-3Z"/>`,
  // A tree with geraniums at its foot.
  tree: `
    <path class="ale" d="M29 36h6v20h-6Z"/>
    <circle class="leaf" cx="32" cy="24" r="16"/>
    <path d="M24 22q4-6 10-6M38 30q4-2 5-6"/>
    <path class="sand" d="M6 56h52v4H6Z"/>
    <circle class="red" cx="14" cy="52" r="3"/><circle class="red" cx="48" cy="52" r="3"/><circle class="sun" cx="54" cy="52" r="2.5"/>`,
  // A spanner and a nut.
  spanner: `
    <path class="sun" d="M12 12l6-3 6 3v7l-6 3-6-3Z"/>
    <path class="cream" d="M44 8a12 12 0 0 0-11 16L12 45a5 5 0 0 0 7 7l21-21a12 12 0 0 0 16-11l-7 5-6-2-2-6Z"/>`,
  // A little red car.
  car: `
    <path d="M4 56h56"/>
    <path class="red" d="M6 44v-4q0-8 8-8h6l6-10h14l8 10h6q4 0 4 4v8Z"/>
    <path class="sky" d="M24 31l4-6h10l5 6Z"/>
    <circle class="cream" cx="18" cy="46" r="6"/><circle class="cream" cx="46" cy="46" r="6"/>`,
  // A dog's face with a red collar.
  dog: `
    <path class="red" d="M22 52h20v5H22Z"/>
    <path class="sand" d="M18 20q14-8 28 0v20q0 14-14 14T18 40Z"/>
    <path class="ale" d="M18 20q-8 0-8 14 6 0 9-6ZM46 20q8 0 8 14-6 0-9-6Z"/>
    <circle class="ink nl" cx="26" cy="32" r="2"/><circle class="ink nl" cx="38" cy="32" r="2"/>
    <path class="ink" d="M29 41h6l-3 3Z"/><path d="M32 44v3M28 48q4 3 8 0"/>`,
  // A first-aid bag.
  firstaid: `
    <path d="M24 22v-6h16v6"/>
    <path class="cream" d="M8 22h48v32H8Z"/>
    <path class="red" d="M28 28h8v6h6v8h-6v6h-8v-6h-6v-8h6Z"/>`,
  // A tooth.
  tooth: `
    <path class="cream" d="M18 14q7-4 14 0 7-4 14 0 6 4 4 16l-4 24q-1 4-4 0l-4-14q-2-4-4 0l-4 14q-3 4-4 0l-4-24q-2-12 4-16Z"/>
    <path d="M22 20q2-2 6-1"/>`,
  // A medicine bottle and a capsule.
  pill: `
    <path class="ale" d="M18 20h20v36H18Z"/>
    <path class="cream" d="M16 12h24v8H16Z"/>
    <path class="cream" d="M18 30h20v14H18Z"/>
    <path class="red nl" d="M26 33h4v3h3v4h-3v3h-4v-3h-3v-4h3Z"/>
    <path class="red" d="M44 46l6-6a4 4 0 0 1 6 6l-6 6a4 4 0 0 1-6-6Z"/>`,
  // Two speech bubbles.
  chat: `
    <path class="sky" d="M6 10h34v22H20l-8 8v-8H6Z"/>
    <path class="cream" d="M24 26h34v20h-6v8l-8-8H24Z"/>
    <circle class="ink nl" cx="34" cy="36" r="2"/><circle class="ink nl" cx="41" cy="36" r="2"/><circle class="ink nl" cx="48" cy="36" r="2"/>`,
  // A wing armchair.
  armchair: `
    <path d="M12 50v6M52 50v6"/>
    <path class="red" d="M14 22q0-10 18-10t18 10v16H14Z"/>
    <path class="red" d="M8 30h8v20H8ZM48 30h8v20h-8Z"/>
    <path class="cream" d="M16 38h32v12H16Z"/>`,
  // A church with a spire.
  church: `
    <path class="cream" d="M26 32h30v24H26Z"/>
    <path class="red" d="M24 32l8-10h20l6 10Z"/>
    <path class="sand" d="M8 26h16v30H8Z"/>
    <path class="sea" d="M6 26 16 6l10 20Z"/>
    <path class="ale" d="M12 56v-8a4 4 0 0 1 8 0v8Z"/>
    <circle class="sky" cx="41" cy="42" r="4"/>`,
  // A mortarboard with a tassel.
  mortarboard: `
    <path class="sea" d="M16 30v12q16 8 32 0V30l-16 6Z"/>
    <path class="sea" d="M4 24 32 12l28 12-28 12Z"/>
    <path d="M56 26v14"/><path class="red" d="M53 40h6l1 6h-8Z"/>`,
  // A pram.
  pram: `
    <path d="M10 26 4 16"/>
    <path class="sky" d="M10 26h40q0 16-20 16T10 26Z"/>
    <path class="red" d="M30 26V8q20 0 20 18Z"/>
    <circle class="cream" cx="18" cy="50" r="5"/><circle class="cream" cx="42" cy="50" r="5"/>`,
  // A kite on the wind.
  kite: `
    <path d="M30 44q-6 6 0 10t-2 8"/>
    <path class="red" d="M30 6l14 16-14 22-14-22Z"/>
    <path d="M30 6v38M16 22h28"/>
    <path class="sun" d="M27 50l6-2v4Z"/><path class="sky" d="M26 58l6-2v4Z"/>`,
  // A beach hut on the sand.
  beachhut: `
    <path class="cream" d="M16 26h32v30H16Z"/>
    <path class="red" d="M12 28 32 12l20 16Z"/>
    <path class="sea" d="M26 56V38h12v18Z"/>
    <path d="M20 32v20M44 32v20"/>
    <path class="sand" d="M4 56h56v4H4Z"/>`,
  // A dumbbell.
  dumbbell: `
    <path class="sand" d="M14 29h36v6H14Z"/>
    <path class="sea" d="M8 18h8v28H8ZM48 18h8v28h-8Z"/>
    <path class="sea" d="M3 24h5v16H3ZM56 24h5v16h-5Z"/>`,
  // A football on the grass.
  ball: `
    <path class="leaf" d="M6 54h52v6H6Z"/>
    <circle class="cream" cx="32" cy="30" r="20"/>
    <path class="ink" d="M32 23l7 5-3 8h-8l-3-8Z"/>
    <path d="M32 23V10M39 28l12-4M36 36l7 10M28 36l-7 10M25 28l-12-4"/>`,
  // A Victorian terraced house.
  house: `
    <path class="red" d="M42 12h6v10l-6-4Z"/>
    <path class="red" d="M12 28h40v28H12Z"/>
    <path class="sea" d="M8 28 32 10l24 18Z"/>
    <path class="cream" d="M27 56V42a5 5 0 0 1 10 0v14Z"/>
    <path class="sky" d="M17 34h8v8h-8ZM39 34h8v8h-8Z"/>`,
  // A stack of coins and a pound coin.
  coins: `
    <path class="sun" d="M10 38v12a14 5 0 0 0 28 0V38Z"/>
    <ellipse class="sun" cx="24" cy="38" rx="14" ry="5"/>
    <path d="M10 44a14 5 0 0 0 28 0"/>
    <circle class="sun" cx="46" cy="22" r="12"/>
    <path d="M50 28h-9q3-3 2-7v-3a4 4 0 0 1 7-2M40 23h7"/>`,
  // Scales of justice.
  scales: `
    <path d="M32 10v40M14 16h36M14 16 6 34M14 16l8 18M50 16l-8 18M50 16l8 18"/>
    <path class="ale" d="M20 50h24v6H20Z"/>
    <path class="sun" d="M6 34h16q-1 7-8 7t-8-7Z"/><path class="sun" d="M42 34h16q-1 7-8 7t-8-7Z"/>
    <circle class="red" cx="32" cy="10" r="3"/>`,
  // A laptop with a gull on the screen.
  laptop: `
    <path class="sea" d="M12 12h40v30H12Z"/>
    <path class="sky" d="M16 16h32v22H16Z"/>
    <path d="M26 28q3-3 6 0 3-3 6 0"/>
    <path class="sand" d="M4 44h56l-4 8H8Z"/>`,
  // A camera.
  camera: `
    <path class="sea" d="M6 22h12l4-6h20l4 6h12v30H6Z"/>
    <circle class="cream" cx="32" cy="36" r="11"/><circle class="sky" cx="32" cy="36" r="6"/>
    <path class="sun" d="M46 26h6v4h-6Z"/>`,
  // A dress on a hanger.
  dress: `
    <path d="M32 18a5 5 0 1 1 5-5M32 18 14 26h36Z"/>
    <path class="red" d="M24 22h16l-2 10 10 24H16l10-24Z"/>
    <path class="cream" d="M26 32h12"/>`,
  // A diamond ring.
  ring: `
    <circle class="sun" cx="32" cy="42" r="15"/><circle class="cream" cx="32" cy="42" r="10"/>
    <path class="sky" d="M24 12h16l5 6-13 12-13-12Z"/>
    <path d="M19 18h26M28 12l-2 6 6 12 6-12-2-6"/>`,
  // A wrapped present.
  gift: `
    <path class="sun" d="M32 20q-14-14-16-2 0 4 16 2Zm0 0q14-14 16-2 0 4-16 2Z"/>
    <path class="red" d="M10 28h44v28H10Z"/>
    <path class="red" d="M6 20h52v10H6Z"/>
    <path class="sun" d="M28 20h8v36h-8Z"/>`,
  // Geraniums in a pot.
  flowers: `
    <path d="M32 38V20M32 30l-10-8M32 30l10-10"/>
    <path class="ale" d="M20 42h24l-3 16H23Z"/>
    <path class="ale" d="M18 38h28v5H18Z"/>
    <circle class="red" cx="32" cy="16" r="6"/><circle class="sun" cx="20" cy="20" r="5"/><circle class="red" cx="44" cy="18" r="5"/>`,
  // A heart.
  heart: `
    <path class="red" d="M32 54 12 34a11 11 0 0 1 20-14 11 11 0 0 1 20 14Z"/>
    <path d="M18 30q0-6 6-6"/>`,
  // A taped-up parcel.
  parcel: `
    <path class="sand" d="M10 24 32 14l22 10v24L32 58 10 48Z"/>
    <path d="M10 24l22 10 22-10M32 34v24"/>
    <path class="ale" d="M16 21l22 10v8l-5-2v-6L11 23Z"/>`,
  // A parking sign.
  parking: `
    <path d="M32 40v18"/>
    <path class="sea" d="M14 8h36v32H14Z"/>
    <path class="cream" d="M18 12h28v24H18Z"/>
    <path d="M27 33V15h7a5 5 0 0 1 0 10h-7"/>`,
  // A guitar and a note.
  guitar: `
    <path class="ale" d="M34 32 52 14l4 4-18 18Z"/>
    <path class="ink" d="M52 10l6 6-3 3-6-6Z"/>
    <path class="ale" d="M28 30a10 10 0 0 0-14 4 10 10 0 0 0-2 14 10 10 0 0 0 14 4 10 10 0 0 0 10-10 8 8 0 0 0-8-12Z"/>
    <circle class="ink nl" cx="26" cy="42" r="4"/>
    <path d="M12 20V8l8-2v12"/><circle class="ink" cx="10" cy="20" r="2.5"/><circle class="ink" cx="18" cy="18" r="2.5"/>`,
  // A pair of glasses.
  glasses: `
    <path d="M29 32q3-3 6 0M7 32 3 22M57 32l4-10"/>
    <circle class="sky" cx="18" cy="34" r="11"/><circle class="sky" cx="46" cy="34" r="11"/>`,
  // A briefcase.
  briefcase: `
    <path d="M24 22v-6h16v6"/>
    <path class="ale" d="M6 22h52v32H6Z"/>
    <path d="M6 34h52"/>
    <path class="sun" d="M28 30h8v8h-8Z"/>`,
  // A cog.
  cog: `
    <path class="sea" d="M48.6 28.3L54.8 29.0L54.8 35.0L48.6 35.7L46.4 41.1L50.2 46.0L46.0 50.2L41.1 46.4L35.7 48.6L35.0 54.8L29.0 54.8L28.3 48.6L22.9 46.4L18.0 50.2L13.8 46.0L17.6 41.1L15.4 35.7L9.2 35.0L9.2 29.0L15.4 28.3L17.6 22.9L13.8 18.0L18.0 13.8L22.9 17.6L28.3 15.4L29.0 9.2L35.0 9.2L35.7 15.4L41.1 17.6L46.0 13.8L50.2 18.0L46.4 22.9Z"/>
    <circle class="cream" cx="32" cy="32" r="7"/>`,
  // A shopfront with a striped canopy, as on Lord Street.
  shopfront: `
    <path class="cream" d="M8 20h48v36H8Z"/>
    <path class="sea" d="M6 12h52v10H6Z"/>
    <path class="red" d="M8 22h48l-4 8H12Z"/>
    <path d="M20 22l-1 8M32 22v8M44 22l1 8"/>
    <path class="sky" d="M12 34h20v16H12Z"/>
    <path class="ale" d="M38 34h12v22H38Z"/>`,
  // A basket of carrots and apples.
  basket: `
    <path class="leaf" d="M24 18l-2-8 4 2 2-6 2 8Z"/>
    <path class="sun" d="M18 32l6-14 5 2-5 12Z"/>
    <circle class="red" cx="40" cy="26" r="7"/>
    <path class="ale" d="M8 30h48l-6 26H14Z"/>
    <path d="M22 30l2 26M32 30v26M42 30l-2 26M11 42h42"/>`,
  // A 99 ice cream with a flake.
  icecream: `
    <path class="ale" d="M38 20l8-12 3 2-7 12Z"/>
    <circle class="cream" cx="32" cy="24" r="11"/>
    <path class="sand" d="M21 30h22L32 58Z"/>
    <path d="M26 36l10 10M38 36 28 46"/>`,
  // A loaf of bread.
  bread: `
    <path class="ale" d="M8 40q0-18 24-18t24 18v14H8Z"/>
    <path d="M20 30l4 6M30 28l4 6M40 30l4 6"/>
    <path class="sand" d="M4 54h56v4H4Z"/>`,
  // A fish in the sea.
  fish: `
    <path class="sea" d="M44 32l12-10v20Z"/>
    <path class="sky" d="M8 32q16-18 36 0-20 18-36 0Z"/>
    <circle class="ink nl" cx="16" cy="30" r="2"/>
    <path d="M22 24q4 8 0 16M28 28q3 4 0 8M34 28q3 4 0 8"/>
    <circle class="cream" cx="12" cy="14" r="3"/><circle class="cream" cx="20" cy="8" r="2"/>`,
  // A bucket of suds.
  bucket: `
    <path d="M14 28q18-26 36 0"/>
    <path class="sky" d="M14 30h32l-4 26H18Z"/>
    <path class="sea" d="M12 26h36v5H12Z"/>
    <circle class="cream" cx="22" cy="20" r="4"/><circle class="cream" cx="32" cy="16" r="5"/><circle class="cream" cx="42" cy="21" r="3.5"/>`,
  // An open book with a bookmark.
  book: `
    <path class="cream" d="M32 18q-12-8-26-4v36q14-4 26 4Z"/>
    <path class="cream" d="M32 18q12-8 26-4v36q-14-4-26 4Z"/>
    <path d="M12 22q8-2 14 1M12 30q8-2 14 1M38 23q6-3 14-1M38 31q6-3 14-1"/>
    <path class="red" d="M44 14v14l3-3 3 3V14Z"/>`,
  // A toolbox with a hammer.
  toolbox: `
    <path d="M24 30v-6h16v6"/>
    <path class="red" d="M6 30h52v24H6Z"/>
    <path class="sun" d="M28 36h8v6h-8Z"/>`,
  // A suitcase with a sunshine sticker.
  suitcase: `
    <path d="M24 22v-6h16v6"/>
    <path class="red" d="M10 22h44v32H10Z"/>
    <path class="ale" d="M18 22h4v32h-4ZM42 22h4v32h-4Z"/>
    <circle class="sun" cx="32" cy="38" r="5"/>
    <circle class="ink" cx="16" cy="57" r="2"/><circle class="ink" cx="48" cy="57" r="2"/>`,
  // A bicycle.
  bicycle: `
    <circle class="cream" cx="16" cy="42" r="10"/><circle class="cream" cx="48" cy="42" r="10"/>
    <path d="M16 42l10-18h16l6 18M26 24l6 18 10-18M32 42H16M42 24l-2-6h6"/>
    <path class="red" d="M21 18h10v4H21Z"/>`,
  // A key.
  key: `
    <path class="sun" d="M27 29l25 25-4 4-4-4-3 3-4-4 3-3-17-17Z"/>
    <circle class="sun" cx="20" cy="22" r="12"/><circle class="cream" cx="18" cy="20" r="4"/>`,
  // Bunting over a marquee.
  bunting: `
    <path class="cream" d="M12 58V46l20-10 20 10v12Z"/>
    <path class="sea" d="M28 58V48h8v10Z"/>
    <path d="M4 14q28 28 56 0"/>
    <path class="red" d="M6 18.5l9 1.8-5 9Z"/><path class="sun" d="M18 25l9 1.5-4.5 9Z"/><path class="sky" d="M29.5 27.8h9l-4.5 9Z"/>
    <path class="red" d="M41.5 26l9-2.6-3 9.4Z"/><path class="sun" d="M52 20.4l7-3.6-1.4 9Z"/>`,
  // A lighthouse shining over the sea: mental health support and helplines.
  lighthouse: `
    <path class="sun nl" d="M40 15l19-6v14ZM24 15 5 9v14Z"/>
    <path class="sea" d="M4 56q7-4 14 0t14 0 14 0 14 0v6H4Z"/>
    <path class="cream" d="M24 54l3-32h10l3 32Z"/>
    <path class="red" d="M25.7 36h12.6l.8 9H24.9Z"/>
    <path class="sun" d="M27 13h10v9H27Z"/>
    <path class="red" d="M25 13l7-7 7 7Z"/>
    <path d="M24 22h16"/>`,
  // A finger post: the picture for anything without a better match.
  signpost: `
    <path class="leaf" d="M18 55h28v4H18Z"/>
    <path class="ale" d="M30 12h4v44h-4Z"/>
    <path class="cream" d="M8 16h34l6 6-6 6H8Z"/>
    <path class="sky" d="M56 32H22l-6 6 6 6h34Z"/>
    <circle class="red" cx="32" cy="9" r="3"/>`,
};

export const ART_NAMES = Object.keys(ART);

const BY_ID: Record<string, string> = {
  attractions: 'pier',
  museums: 'portico', museum: 'portico', 'art-gallery': 'portico', 'historical-landmark': 'portico',
  hotels: 'hotel', hotel: 'hotel',
  cafes: 'teacup', 'coffee-shops': 'teacup',
  restaurants: 'plate', bars: 'pint', pub: 'pint',
  'beauty-salon': 'mirror', 'nail-salon': 'mirror',
  'corporate-office': 'briefcase', store: 'shopfront', 'general-shop': 'shopfront',
  'night-club': 'pint', 'pool-hall': 'pint',
  'tattoo-shop': 'mirror', 'tattoo-and-piercing-shop': 'mirror', 'body-piercing-shop': 'mirror',
  'post-office': 'parcel', atm: 'coins', 'car-park': 'parking',
  'funeral-director': 'flowers', 'funeral-home': 'flowers', cemetery: 'church', memorial: 'portico',
  'train-station': 'car', 'police-station': 'scales', 'fire-station': 'firstaid',
  'ice-cream-shop': 'icecream', 'fish-and-chips': 'plate', 'snack-bar': 'plate',
  'health-food-shop': 'basket', 'vehicle-insurance': 'coins', 'recreational-vehicle-rental-agency': 'car',
  'political-party-office': 'briefcase', 'plant-and-machinery-hire': 'cog', 'business-park': 'briefcase',
  'water-park': 'pier', architect: 'hardhat', 'building-firm': 'hardhat', 'park-and-ride': 'parking',
  'kitchen-remodeller': 'toolbox', 'wood-floor-refinishing-service': 'toolbox', 'co-working-space': 'briefcase',
  'public-relations-firm': 'briefcase', artist: 'roller', 'family-service-centre': 'heart', 'tuning-automobile': 'spanner',
  'carpet-cleaning-service': 'bucket', 'carpet-shop': 'armchair', 'petrol-station': 'car', 'design-engineer': 'cog',
  'pregnancy-care-centre': 'firstaid', 'foot-care': 'firstaid', 'transit-station': 'car', 'carpet-installer': 'toolbox',
  'wedding-photographer': 'camera', 'hospitality-high-school': 'mortarboard', 'lawn-care-service': 'tree', 'pet-care': 'dog', 'dog-day-care-centre': 'dog',
};

// First match wins, so narrow words go before broad ones.
const BY_WORD: [RegExp, string][] = [
  [/hotel|guest-house|b-and-b|bed-and-breakfast|inn$/, 'hotel'],
  [/holiday|self-catering|lodging|accommodation|campground|camping|caravan|rv-park|holiday-park/, 'beachhut'],
  [/ice-cream|dessert|sweet|confection|chocolate|bubble-tea/, 'icecream'],
  [/cafe|coffee|tea-room/, 'teacup'],
  [/bakery|cake|pie-shop|bread/, 'bread'],
  [/restaurant|takeaway|diner|grill|kitchen$|caterer|cooking|pizza|food-court/, 'plate'],
  [/fish|seafood|dive|water-ski|boat|marine|angling/, 'fish'],
  [/bar$|-bar|pub$|brewery|wine|cocktail|off-licen|night-club|distillery/, 'pint'],
  [/museum|gallery|landmark|histor|statuary|heritage|courthouse|council|government|town-hall|chamber-of-commerce|unemployment|social-services|housing-authority/, 'portico'],
  [/attraction|amusement|escape-room|tourist|visitor|tour|festival|theme-park|arcade|pier|cinema|theatre/, 'pier'],
  [/dent|teeth|orthodont/, 'tooth'],
  [/hair|barber|wig/, 'scissors'],
  [/beauty|nail|spa$|salon|cosmetic|make-up|solarium|tanning|tattoo|piercing|perfume|whitening|aesthetic/, 'mirror'],
  [/pharm|chemist|drugstore|vitamin|supplement/, 'pill'],
  [/mental-health|samaritan|crisis|helpline/, 'lighthouse'],
  [/counsel|therap|psych|hypno|life-coach|coaching|mediation|emdr|addiction|medium|wellbeing|wellness|advice/, 'chat'],
  [/school|tutor|college|education|training|learning|instructor|teacher|class|lessons|studies|university|academy|driving-school/, 'mortarboard'],
  [/doctor|medical|clinic|surgery|surgeon|health|physio|hospital|podiatr|chiropract|acupunct|dermatolog|rehabilitation|hospice|physician|homeopath|holistic|alternative-medicine|reflexolog|nutrition|weight-loss|hearing|massage|first-aid/, 'firstaid'],
  [/optic|optom|eye|spectacle/, 'glasses'],
  [/vet|animal|(^|-)pets?(-|$)|dog|cat-|cattery|kennel|groom|equestrian|stable|horse|aquarium/, 'dog'],
  [/church|chapel|worship|mosque|temple|parish|religious|masonic|cathedral|synagogue/, 'church'],
  [/plant-nursery|garden-centre/, 'tree'],
  [/nursery-school|baby|child|playgroup|kindergarten|pram/, 'pram'],
  [/nursing|assisted|retirement|elderly|adult|day-care|social-care|care-home|home-care/, 'armchair'],
  [/youth|scout|playground|kite|play-area/, 'kite'],
  [/football|rugby|cricket|tennis|hockey|badminton|bowling|croquet|golf|(^|-)sports?(-|$)|sporting|sportswear|squash|netball|athletic|stadium/, 'ball'],
  [/gym|fitness|yoga|pilates|leisure|personal-trainer|martial|boxing|recreation|swimming|dance/, 'dumbbell'],
  [/music|band|dj|choir|piano|guitar|recording|performing|orchestra|instrument-shop/, 'guitar'],
  [/event|venue|function|conference|wedding|marquee|party-planner|community|club$|hall$|banquet|festival/, 'bunting'],
  [/charity|thrift|second-hand|vintage|antique|association|organi[sz]ation|volunteer|foundation|trust$/, 'heart'],
  [/recycl|scrap|waste|rubbish|skip/, 'bucket'],
  [/clean|laundr|launder|dry-clean|pressure-wash|chimney|pest|gutter/, 'bucket'],
  [/tv-aerial|satellite|television/, 'aerial'],
  [/electric|lighting|solar/, 'plug'],
  [/plumb|heating|boiler|gas|drain|hvac|air-condition|bathroom|water/, 'tap'],
  [/paint|decorat|wallpaper/, 'roller'],
  [/roof|construct|builder|contractor|scaffold|civil-eng|structural|earth-works|paving|concrete|insulation|stair|asbestos|plaster|fence|glazing|window-install|brick|demolition|surveyor/, 'hardhat'],
  [/garden|landscap|tree|arborist|nature|forest|pond|hydroponic|farm|agricult|nursery-garden|park$|allotment/, 'tree'],
  [/joiner|carpent|cabinet|handyman|diy|hardware|timber|building-material|building-suppl|home-improvement|tool|(^|-)doors?(-|$)|floor|tile/, 'toolbox'],
  [/lock|security|alarm|safe/, 'key'],
  [/bicycle|cycle|bike/, 'bicycle'],
  [/car-|vehicle|auto|garage|tyre|tire|mot$|mechanic|brake|wheel|towing|tint|repair|machine-repair|knife-sharpen|valeting|exhaust/, 'spanner'],
  [/car$|cars|taxi|driving|chauffeur|limousine|dealer|van-|coach|(^|-)bus(-|$)|shuttle|scooter|trailer|motor|transport|train/, 'car'],
  [/parking/, 'parking'],
  [/storage|warehouse|moving|removal|courier|shipping|mailing|delivery|distribution|packaging|trucking|logistic|freight|post-/, 'parcel'],
  [/travel|tour-op|luggage|holiday-agent/, 'suitcase'],
  [/estate|letting|property|real-estate|home-inspect|housing|conveyanc|apartment|condominium/, 'house'],
  [/account|tax|bookkeep|financ|bank|mortgage|insurance|investment|loan|currency|money|building-society|coin|pawn|credit/, 'coins'],
  [/legal|solicitor|lawyer|(^|-)law(-|$)|barrister|notary|claims|police|court/, 'scales'],
  [/photo|video|camera|film/, 'camera'],
  [/web|software|computer|^it-|digital|marketing|internet|telecom|e-commerce|phone|electronic|advertising|media|radio|broadcast|3d-print|graphic-design|website/, 'laptop'],
  [/book|library|stationer|magazine|newsagent|newsstand|news|print|sign|translation|publish|comic/, 'book'],
  [/cloth|fashion|boutique|tailor|dressmak|uniform|lingerie|bridal|costume|fabric-shop|fabrics|yarn|embroider|knit|sewing|shoe|leather|curtain|upholster|textile/, 'dress'],
  [/jewel|watch|diamond|gold/, 'ring'],
  [/gift|card|toy|party|model-shop|hobby|craft|collectible|fireworks|candle|balloon|souvenir|game/, 'gift'],
  [/flor|flower|plant/, 'flowers'],
  [/furniture|bed-shop|mattress|home-goods|home-furnish|interior|blinds|appliance|kitchen-shop|sofa/, 'armchair'],
  [/grocer|supermarket|deli$|butcher|cheese|dairy|organic|frozen|food|produce|vegetable|fruit|convenience|market$/, 'basket'],
  [/manufactur|engineer|fabricat|industrial|metal|steel|weld|soldador|iron|machin|factory|plastic|chemical|pump|equipment|wholesal|supplier|supply|plant-hire/, 'cog'],
  [/office|company|consult|agency|business|employment|recruit|human-resource|import-export|b2b|commercial|market-research|political/, 'briefcase'],
  [/shop|store|retail|kiosk|tobacco|vape|vaporiser|outlet|emporium|boutique/, 'shopfront'],
];

/** Picture by drawing name (pier, plate, hotel...). */
export function art(name: string): string | undefined {
  const s = ART[name];
  if (!s) return undefined;
  return `<svg class="ill" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g class="fl" transform="translate(1.6 1.6)">${s}</g><g class="ln">${s}</g></svg>`;
}

/** Which drawing a category id gets. */
export function artNameFor(id: string): string {
  return BY_ID[id] ?? BY_WORD.find(([re]) => re.test(id))?.[1] ?? 'signpost';
}

/** Decorative picture for a category: the category name always sits next to it. */
export function categoryArt(id: string): string {
  return art(artNameFor(id))!;
}
