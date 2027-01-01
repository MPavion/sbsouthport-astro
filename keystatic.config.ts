import { config, collection, singleton, fields } from '@keystatic/core';
import visitorGuideData from './src/data/visitor-guide.json';
import daysOutNearbyData from './src/data/days-out-nearby.json';
import site from './site.config.json';
import { EVENT_CATEGORIES, REPEAT_OPTIONS, AUDIENCES } from './src/lib/recurrence.mjs';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const url = (label: string) => fields.url({ label, validation: { isRequired: false } });
const day = (label: string) =>
  fields.text({ label, description: 'e.g. 09:00 AM - 05:00 PM, Closed, or 24 hours open' });

// One support service on the mental health page. Only fill in what the service's own official page says.
const service = () => fields.object({
  name: fields.text({ label: 'Name', validation: { isRequired: true } }),
  keywords: fields.array(fields.text({ label: 'Keyword' }), { label: 'What it helps with', description: 'Use words from the keyword list, e.g. Bereavement', itemLabel: (p) => p.value }),
  who: fields.text({ label: 'Who it is for' }),
  access: fields.text({ label: 'How to get help', description: 'e.g. Refer yourself online' }),
  cost: fields.text({ label: 'Cost', description: 'e.g. Free' }),
  phone: fields.text({ label: 'Phone number', description: 'Leave empty if none' }),
  email: fields.text({ label: 'Email' }),
  text: fields.text({ label: 'Text message line', description: 'e.g. Text SHOUT to 85258' }),
  url: fields.text({ label: 'Website', description: 'With https://' }),
  address: fields.text({ label: 'Address' }),
  hours: fields.text({ label: 'Opening hours' }),
  note: fields.text({ label: 'What it offers', multiline: true }),
  listing: fields.text({ label: 'Directory listing id', description: 'e.g. parenting-2000, so the service can claim and update its listing' }),
  logo: fields.text({ label: 'Logo', description: "Web address of the organisation's logo, or /images/support/name.png. Leave empty to show the icon from its website." }),
});

export default config({
  // Locally the admin edits files on disk; on the live site it saves to GitHub.
  storage: import.meta.env.PROD
    ? { kind: 'github', repo: site.githubRepo as `${string}/${string}` }
    : { kind: 'local' },
  ui: {
    brand: { name: site.siteName },
    navigation: {
      Settings: ['settings'],
      Pages: ['about', 'mentalHealth'],
      Directory: ['listings', 'categories', 'visitorGuide', 'daysOutNearby', 'dataCheckLog'],
      News: ['posts'],
      "What's On": ['events', 'groups'],
      Advertisers: ['sponsors'],
    },
  },
  singletons: {
    // The mental health signposting page at /mental-health-support/. Saved to src/data/mental-health.json.
    // Each town's copy of the site keeps its own list, so a new town replaces these with its local services.
    mentalHealth: singleton({
      label: 'Mental health support page',
      path: 'src/data/mental-health',
      format: { data: 'json' },
      schema: {
        showLink: fields.checkbox({ label: 'Show the link in the top menu', defaultValue: true }),
        linkLabel: fields.text({ label: 'Menu wording', defaultValue: 'Mental health support' }),
        title: fields.text({ label: 'Page heading', validation: { isRequired: true } }),
        intro: fields.text({ label: 'Opening words', multiline: true }),
        lastChecked: fields.date({ label: 'Details last checked on', description: 'Shown on the page. Please re-check every number every few months.' }),
        urgent: fields.array(service(), { label: 'Urgent help (shown first)', itemLabel: (p) => p.fields.name.value }),
        local: fields.array(service(), { label: 'Local services', itemLabel: (p) => p.fields.name.value }),
        charities: fields.array(fields.object({
          number: fields.text({ label: 'Charity or company number', description: 'As shown on the Charities and CICs page. Contact details come from there.', validation: { isRequired: true } }),
          name: fields.text({ label: 'Name (for this list only)' }),
          keywords: fields.array(fields.text({ label: 'Keyword' }), { label: 'What it helps with', description: 'Use words from the keyword list, e.g. Loneliness', itemLabel: (p) => p.value }),
          note: fields.text({ label: 'What it offers', description: 'Leave empty to use the wording from the register', multiline: true }),
        }), { label: 'Local charities and CICs', description: 'Picked from the Charities and CICs page', itemLabel: (p) => p.fields.name.value || p.fields.number.value }),
        keywordList: fields.array(fields.text({ label: 'Keyword' }), { label: 'Filter buttons', description: 'The "what do you need help with" buttons, in order', itemLabel: (p) => p.value }),
        categoryKeywords: fields.array(fields.object({
          category: fields.text({ label: 'Directory category id', description: 'e.g. counsellor' }),
          keywords: fields.array(fields.text({ label: 'Keyword' }), { label: 'Keywords', itemLabel: (p) => p.value }),
        }), { label: 'Directory categories to include', description: 'Listings in these categories join the list, tagged with these keywords', itemLabel: (p) => p.fields.category.value }),
        footnote: fields.text({ label: 'Note at the bottom', multiline: true }),
      },
    }),
    // Changes made by the weekly data check (scripts/data_check.mjs), newest first. Ticking Undo puts
    // the old value back on the next run, and the check never makes that change again.
    dataCheckLog: singleton({
      label: 'Data check log',
      path: 'src/data/data-check-log',
      format: { data: 'json' },
      schema: {
        entries: fields.array(
          fields.object({
            undo: fields.checkbox({ label: 'Undo this change', description: 'The old value comes back at the next data check (Tuesdays), and this change is not made again.' }),
            date: fields.text({ label: 'Date' }),
            listing: fields.text({ label: 'Listing (file name)' }),
            name: fields.text({ label: 'Business' }),
            field: fields.text({ label: 'What changed' }),
            before: fields.text({ label: 'Before' }),
            after: fields.text({ label: 'After' }),
            reason: fields.text({ label: 'Why' }),
            undone: fields.text({ label: 'Undone on' }),
          }),
          {
            label: 'Changes',
            description: 'Every automatic fix, newest first. Open one and tick Undo to reverse it.',
            itemLabel: (p) => `${p.fields.undone.value ? '↩ ' : p.fields.undo.value ? '⏳ ' : ''}${p.fields.date.value} ${p.fields.name.value}: ${p.fields.field.value} (${p.fields.reason.value})`,
          },
        ),
      },
    }),
    // The visitor guide: hand-picked places for day visitors, shown on the Attractions page with
    // a "why go" line and tags visitors can filter by. Saved to src/data/visitor-guide.json.
    visitorGuide: singleton({
      label: 'Visitor guide (Attractions)',
      path: 'src/data/visitor-guide',
      format: { data: 'json' },
      schema: {
        category: fields.text({ label: 'Category page it shows on', description: 'Category id, usually attractions', defaultValue: 'attractions' }),
        tags: fields.array(fields.object({
          id: fields.text({ label: 'Tag id', description: 'Short, lower case, no spaces, e.g. rainy-day' }),
          label: fields.text({ label: 'Button wording', description: 'e.g. Rainy day' }),
        }), { label: 'Tags visitors can filter by', description: 'A tag only shows as a button once at least one place has it', itemLabel: (p) => p.fields.label.value }),
        places: fields.array(fields.object({
          listing: fields.relationship({ label: 'Place', collection: 'listings' }),
          why: fields.text({ label: 'Why go (one sentence)', multiline: true }),
          category: fields.select({ label: 'Kind of place', description: 'The heading it goes under on the days out page', options: daysOutNearbyData.categories.map((c) => ({ label: c.label, value: c.id })), defaultValue: daysOutNearbyData.categories[0].id }),
          tags: fields.multiselect({ label: 'Good for', options: visitorGuideData.tags.map((t) => ({ label: t.label, value: t.id })) }),
          photo: fields.object({
            url: fields.text({ label: 'Photo address', description: 'Only free-licence photos, e.g. from Wikimedia Commons. Shown when the place has no photo of its own.' }),
            author: fields.text({ label: 'Photographer' }),
            licence: fields.text({ label: 'Licence', description: 'e.g. CC BY-SA 2.0' }),
            licenceUrl: fields.text({ label: 'Licence link' }),
            source: fields.text({ label: 'Page the photo came from' }),
          }, { label: 'Photo' }),
        }), { label: 'Places', itemLabel: (p) => p.fields.listing.value ?? 'Pick a place' }),
        nearbyFood: fields.object({
          categories: fields.array(fields.text({ label: 'Category id' }), { label: 'Food categories', description: 'e.g. cafes, restaurants', itemLabel: (p) => p.value }),
          maxMiles: fields.number({ label: 'Furthest distance (miles)', defaultValue: 0.6 }),
          count: fields.integer({ label: 'How many to show', defaultValue: 4 }),
        }, { label: '"Places to eat nearby" on attraction pages' }),
        yearlyEvents: fields.array(fields.object({
          name: fields.text({ label: 'Event' }),
          when: fields.text({ label: 'When', description: 'e.g. Late August' }),
          where: fields.text({ label: 'Where' }),
          listing: fields.text({ label: 'Listing id to link to (optional)' }),
          event: fields.text({ label: "What's On event id (optional)", description: 'Shows that event\'s exact dates and links to it, e.g. southport-flower-show-2027' }),
        }), { label: "Big yearly events (What's On page)", itemLabel: (p) => p.fields.name.value }),
        dayOut: fields.object({
          title: fields.text({ label: 'Page heading' }),
          intro: fields.text({ label: 'Opening words', multiline: true }),
          plans: fields.array(fields.object({
            title: fields.text({ label: 'Heading', description: 'e.g. With children' }),
            text: fields.text({ label: 'A sentence or two', multiline: true }),
            places: fields.array(fields.relationship({ label: 'Place', collection: 'listings' }), { label: 'Places', itemLabel: (p) => p.value ?? 'Pick a place' }),
          }), { label: 'Day plans', itemLabel: (p) => p.fields.title.value }),
          practical: fields.array(fields.object({
            title: fields.text({ label: 'Heading' }),
            text: fields.text({ label: 'Text', multiline: true }),
            link: fields.text({ label: 'Link (optional)' }),
            linkText: fields.text({ label: 'Link wording' }),
          }), { label: 'Good to know', itemLabel: (p) => p.fields.title.value }),
        }, { label: 'A day out page (/day-out/)' }),
        planner: fields.object({
          start: fields.object({
            name: fields.text({ label: 'Starting point for people on foot', description: 'e.g. Southport station' }),
            lat: fields.number({ label: 'Latitude', step: 0.0001 }),
            lng: fields.number({ label: 'Longitude', step: 0.0001 }),
          }, { label: 'Start' }),
          walkMiles: fields.number({ label: 'Furthest place to suggest to people on foot (miles)', defaultValue: 1.3, step: 0.1 }),
          stops: fields.array(fields.object({
            listing: fields.relationship({ label: 'Place', collection: 'listings' }),
            minutes: fields.integer({ label: 'How long to allow (minutes)', defaultValue: 60 }),
            months: fields.multiselect({ label: 'Open in these months', description: 'Leave empty if it is open all year', options: MONTHS.map((m, i) => ({ label: m, value: String(i + 1) })) }),
            closedDays: fields.multiselect({ label: 'Closed on', options: WEEKDAYS.map((d, i) => ({ label: d, value: String(i) })) }),
            tags: fields.multiselect({ label: 'Good for', description: 'Only needed for a place that is not in the Places list above', options: visitorGuideData.tags.map((t) => ({ label: t.label, value: t.id })) }),
            childrenOnly: fields.checkbox({ label: 'Only for families with children', description: 'e.g. soft play' }),
            note: fields.text({ label: 'Worth knowing', description: 'e.g. Closed on Sundays' }),
          }), { label: 'Places the planner can suggest', itemLabel: (p) => p.fields.listing.value ?? 'Pick a place' }),
        }, { label: '"Plan my day" box on the day out page' }),
        trains: fields.object({
          checkUrl: fields.text({ label: 'National Rail page for the station' }),
          operators: fields.array(fields.text({ label: 'Code' }), { label: 'Train companies', description: 'National Rail codes, e.g. ME for Merseyrail, NT for Northern', itemLabel: (p) => p.value }),
          words: fields.array(fields.text({ label: 'Word' }), { label: 'Only show news that mentions', itemLabel: (p) => p.value }),
          notices: fields.array(fields.object({
            from: fields.date({ label: 'First day' }),
            to: fields.date({ label: 'Last day' }),
            text: fields.text({ label: 'What to know', multiline: true }),
            link: fields.text({ label: 'Link (optional)' }),
          }), { label: 'Planned works and replacement buses', description: 'Shown to people planning one of these days', itemLabel: (p) => p.fields.text.value }),
        }, { label: 'Train news' }),
      },
    }),
    // Places outside the town for local people, at /day-out/nearby/. Saved to src/data/days-out-nearby.json.
    daysOutNearby: singleton({
      label: 'Days out nearby',
      path: 'src/data/days-out-nearby',
      format: { data: 'json' },
      schema: {
        title: fields.text({ label: 'Page heading' }),
        intro: fields.text({ label: 'Opening words', multiline: true }),
        distances: fields.array(fields.integer({ label: 'Minutes' }), { label: '"How far by car" choices (minutes)', itemLabel: (p) => String(p.value ?? '') }),
        perPage: fields.integer({ label: 'How many places to show before the "Show more" button', defaultValue: 16 }),
        categories: fields.array(fields.object({
          id: fields.text({ label: 'Category id', description: 'Short, lower case, no spaces' }),
          label: fields.text({ label: 'Heading' }),
        }), { label: 'Kinds of place', description: 'The headings, in order', itemLabel: (p) => p.fields.label.value }),
        tags: fields.array(fields.object({
          id: fields.text({ label: 'Tag id', description: 'Short, lower case, no spaces' }),
          label: fields.text({ label: 'Button wording' }),
        }), { label: 'Filter buttons', itemLabel: (p) => p.fields.label.value }),
        places: fields.array(fields.object({
          name: fields.text({ label: 'Name' }),
          category: fields.select({ label: 'Kind of place', description: 'The heading it goes under on the days out page', options: daysOutNearbyData.categories.map((c) => ({ label: c.label, value: c.id })), defaultValue: daysOutNearbyData.categories[0].id }),
          where: fields.text({ label: 'Town or village' }),
          lat: fields.number({ label: 'Latitude', step: 0.0001 }),
          lng: fields.number({ label: 'Longitude', step: 0.0001 }),
          miles: fields.number({ label: 'Miles by road', step: 0.1 }),
          drive: fields.integer({ label: 'Minutes by car' }),
          train: fields.text({ label: 'By train', description: 'Leave empty if the train is no use' }),
          why: fields.text({ label: 'Why go (one sentence)', multiline: true }),
          tags: fields.multiselect({ label: 'Good for', options: daysOutNearbyData.tags.map((t) => ({ label: t.label, value: t.id })) }),
          cost: fields.text({ label: 'Cost', description: 'e.g. Free to walk in, parking £4' }),
          opening: fields.text({ label: 'Opening' }),
          link: fields.text({ label: 'Official website' }),
          photo: fields.object({
            url: fields.text({ label: 'Photo address', description: 'Only free-licence photos, e.g. from Wikimedia Commons' }),
            author: fields.text({ label: 'Photographer' }),
            licence: fields.text({ label: 'Licence' }),
            licenceUrl: fields.text({ label: 'Licence link' }),
            source: fields.text({ label: 'Page the photo came from' }),
          }, { label: 'Photo' }),
        }), { label: 'Places', itemLabel: (p) => p.fields.name.value }),
        more: fields.array(fields.object({
          name: fields.text({ label: 'Name' }),
          category: fields.select({ label: 'Kind of place', description: 'The heading it goes under on the days out page', options: daysOutNearbyData.categories.map((c) => ({ label: c.label, value: c.id })), defaultValue: daysOutNearbyData.categories[0].id }),
          where: fields.text({ label: 'Town or village' }),
          lat: fields.number({ label: 'Latitude', step: 0.0001 }),
          lng: fields.number({ label: 'Longitude', step: 0.0001 }),
          drive: fields.integer({ label: 'Minutes by car' }),
          miles: fields.number({ label: 'Miles by road', step: 0.1 }),
          tags: fields.multiselect({ label: 'Good for', options: daysOutNearbyData.tags.map((t) => ({ label: t.label, value: t.id })) }),
          link: fields.text({ label: 'Official website' }),
          osm: fields.text({ label: 'OpenStreetMap reference', description: 'e.g. way/111825274' }),
        }), { label: 'More places, from OpenStreetMap', description: 'Shown last, as a short list', itemLabel: (p) => p.fields.name.value }),
        footnote: fields.text({ label: 'Note at the bottom', multiline: true }),
        lastChecked: fields.date({ label: 'Details last checked on' }),
      },
    }),
    // The About page. Edit the words here; the page is at /about/.
    about: singleton({
      label: 'About page',
      path: 'src/content/pages/about',
      format: { contentField: 'content' },
      entryLayout: 'content',
      schema: {
        title: fields.text({ label: 'Page heading', validation: { isRequired: true } }),
        description: fields.text({ label: 'Short description for search engines', multiline: true }),
        content: fields.markdoc({ label: 'Page text' }),
      },
    }),
    // The town settings: everything that makes this copy of the directory about one place.
    // Saved to site.config.json. Changing them rebuilds the site.
    settings: singleton({
      label: 'Site settings',
      path: 'site.config',
      format: { data: 'json' },
      schema: {
        siteName: fields.text({ label: 'Site name', description: 'e.g. SB Southport', validation: { isRequired: true } }),
        logoFirst: fields.text({ label: 'Logo, first part', description: 'e.g. SB' }),
        logoSecond: fields.text({ label: 'Logo, second part (shown in the highlight colour)', description: 'e.g. Southport' }),
        brand: fields.object({
          logo: fields.text({ label: 'Logo picture (for a coloured background)', description: 'Path to a file in public/, e.g. /brand/logo-dark-bg.svg. Shown in the header and footer. Leave empty to show the logo words above instead.' }),
          logoWidth: fields.integer({ label: 'Logo picture width', description: 'The real width of the file, so the page does not jump while it loads' }),
          logoHeight: fields.integer({ label: 'Logo picture height' }),
          icon: fields.text({ label: 'Browser tab icon (SVG)', description: 'e.g. /brand/icon.svg. Leave empty for the first two letters of the logo on the main colour.' }),
          touchIcon: fields.text({ label: 'Phone home screen icon (PNG, 180 x 180)', description: 'e.g. /brand/apple-touch-icon.png' }),
          square: fields.text({ label: 'Square logo (PNG)', description: 'Given to search engines, e.g. /brand/square.png' }),
        }, { label: 'Logo files' }),
        shareImage: fields.text({ label: 'Picture shown when a page is shared', description: '1200 x 630, e.g. /brand/share.jpg. Leave empty to make one from the banner photo.' }),
        town: fields.text({ label: 'Town', description: 'Used in page titles, e.g. "Plumbers in Southport"', validation: { isRequired: true } }),
        siteUrl: fields.url({ label: 'Website address', description: 'With https:// and no slash at the end', validation: { isRequired: true } }),
        githubRepo: fields.text({ label: 'GitHub repository (owner/name)', description: 'Where this site lives, e.g. MPavion/sbsouthport-astro. Only change this if the repository moves.' }),
        googleAnalyticsId: fields.text({ label: 'Google Analytics ID', description: 'The GA4 measurement ID, e.g. G-XXXXXXXXXX. Leave empty to turn analytics off. It only runs once a visitor accepts cookies.' }),
        turnstileSiteKey: fields.text({ label: 'Spam check: Turnstile site key', description: 'Turns on the "are you human" check on the forms. This is the public site key from Cloudflare Turnstile, never the secret key. Add the secret key in Cloudflare as TURNSTILE_SECRET_KEY after this one is live. Leave empty for no check.' }),
        postcodeDistricts: fields.array(fields.text({ label: 'Postcode district' }), {
          label: 'Local postcode districts', description: 'e.g. PR8 and PR9. New companies are only added if their address is in one of these.', itemLabel: (p) => p.value,
        }),
        companiesHouseLocations: fields.array(fields.text({ label: 'Place name' }), {
          label: 'Companies House search places', description: 'Town names to search for new companies, e.g. southport', itemLabel: (p) => p.value,
        }),
        foodHygiene: fields.object({
          localAuthorities: fields.array(fields.object({
            id: fields.integer({ label: 'FSA authority id', description: 'From api.ratings.food.gov.uk/Authorities/basic, e.g. 185 for Sefton' }),
            name: fields.text({ label: 'Council name', description: 'For your reference, e.g. Sefton' }),
          }), { label: 'Councils', itemLabel: (p) => `${p.fields.name.value} (${p.fields.id.value})` }),
        }, { label: 'Food hygiene ratings', description: 'Councils whose Food Standards Agency hygiene ratings are matched to listings each week. Leave empty to turn ratings off.' }),
        map: fields.object({
          lat: fields.number({ label: 'Map centre latitude', step: 0.0001 }),
          lng: fields.number({ label: 'Map centre longitude', step: 0.0001 }),
          zoom: fields.integer({ label: 'Map zoom (12 = whole town, 15 = streets)', defaultValue: 13 }),
        }, { label: 'Map' }),
        colours: fields.object({
          primary: fields.text({ label: 'Main colour (header)', description: 'Hex code, e.g. #1a748e' }),
          primaryDark: fields.text({ label: 'Dark version of the main colour' }),
          highlight: fields.text({ label: 'Highlight colour (second part of logo)' }),
          button: fields.text({ label: 'Button colour' }),
          background: fields.text({ label: 'Page background colour' }),
          sky: fields.text({ label: 'Sky colour (behind the town news)' }),
          sun: fields.text({ label: 'Sun colour (banner sun and opening sign)' }),
        }, { label: 'Colours' }),
        heroImage: fields.text({ label: 'Home page banner photo', description: 'Path to a wide photo in public/images, e.g. /images/hero-southport.webp (about 1920 x 680). Leave empty for a plain colour banner.' }),
        heroImageSmall: fields.text({ label: 'Banner photo for phones', description: 'A smaller copy, about 960 px wide, e.g. /images/hero-southport-960.webp. Optional.' }),
        tagline: fields.text({ label: 'Tagline under the logo', description: 'Keep it short. Write {town} where the town name goes, e.g. Small Businesses in {town}' }),
        openingNotice: fields.text({ label: 'Yellow sign on the home page banner', description: 'e.g. Opening January 2027. Leave empty to hide the sign.' }),
        featuredCategories: fields.array(
          fields.object({
            id: fields.text({ label: 'Category id', description: 'As in the web address, e.g. restaurants' }),
            label: fields.text({ label: 'Name on the tile', description: 'e.g. Cafés' }),
            art: fields.text({ label: 'Drawing (optional)', description: 'Leave empty to use the category\'s own drawing. Or name one, e.g. pier, plate, pint, teacup, hotel, portico, beachhut, icecream, fish, bunting.' }),
            href: fields.text({ label: 'Link (optional)', description: 'Only for a tile that goes somewhere other than its category page, e.g. /mental-health-support/' }),
          }),
          {
            label: 'Featured tiles on the home page banner',
            description: 'Up to 6 visitor favourites shown over the bottom of the banner photo.',
            itemLabel: (p) => p.fields.label.value || p.fields.id.value || 'Tile',
          }
        ),
        aiSearch: fields.object({
          enabled: fields.checkbox({ label: 'Use AI help when a search finds little', defaultValue: true, description: 'e.g. "aerial fitter" suggests TV repair and electricians. Needs the Workers AI binding in Cloudflare; without it the normal search is unchanged.' }),
          minResults: fields.integer({ label: 'Ask the AI when the search finds fewer than', defaultValue: 3 }),
          perIpDaily: fields.integer({ label: 'AI questions per visitor per day', defaultValue: 20 }),
          dailyLimit: fields.integer({ label: 'AI questions for the whole site per day', defaultValue: 250, description: 'Repeat searches are answered from a cache and do not count.' }),
        }, { label: 'AI search help' }),
        operator: fields.object({
          name: fields.text({ label: 'Business that runs the site', description: 'Shown in the privacy policy, terms and footer' }),
          companyNumber: fields.text({ label: 'Company number', description: 'Companies House number, shown in the footer and legal pages. Leave empty if not a company.' }),
          address: fields.text({ label: 'Its address', description: 'Registered office or business address' }),
          operatesFrom: fields.text({ label: 'Where it operates from', description: 'e.g. Southport. Shown after the address when the registered office is elsewhere.' }),
          email: fields.text({ label: 'Contact email', description: 'Shown on the contact, privacy and terms pages' }),
        }, { label: 'Owner details' }),
        news: fields.object({
          sources: fields.array(fields.object({
            host: fields.text({ label: 'Website address', description: 'Without https://, e.g. standupforsouthport.com' }),
            name: fields.text({ label: 'Name to show', description: 'e.g. Stand Up For Southport' }),
          }), { label: 'News source names', description: 'How each news website is named under its headlines', itemLabel: (p) => p.fields.name.value || p.fields.host.value }),
          hideSources: fields.array(fields.text({ label: 'Source name' }), {
            label: 'Sources to leave out', description: 'Headlines from these sources (as named under the headline) are not shown', itemLabel: (p) => p.value,
          }),
          maxAgeDays: fields.integer({ label: 'Show news from the last ... days', defaultValue: 45 }),
          maxItems: fields.integer({ label: 'Most headlines on the News page', defaultValue: 120 }),
        }, { label: 'Town news headlines', description: 'Headlines come from the feed in the NEWS_FEED_URL setting in Cloudflare. Only the headline, date, source and (when the source supplies one in its feed) a picture are shown, each linking to the source.' }),
        marketingOptInText: fields.text({ label: 'Marketing tick-box wording on forms', multiline: true }),
        accountOffersText: fields.text({ label: 'Offers tick-box wording on business accounts', description: 'Always optional and never ticked for them. The wording they saw is kept with their account. If you change it, people who already ticked have only agreed to the old wording.', multiline: true }),
        areas: fields.array(
          fields.object({
            name: fields.text({ label: 'Area name', description: 'As it appears in addresses, e.g. Birkdale' }),
            lat: fields.number({ label: 'Centre latitude', step: 0.0001 }),
            lng: fields.number({ label: 'Centre longitude', step: 0.0001 }),
          }),
          {
            label: 'Areas (for the "Area" filter on category pages)',
            description: 'A listing goes in the area named in its address, otherwise the nearest centre within 3 km. Leave empty to filter by postcode district instead.',
            itemLabel: (p) => p.fields.name.value || 'Area',
          }
        ),
        tripadvisorSearch: fields.object({
          domain: fields.text({ label: 'Tripadvisor website', description: 'e.g. www.tripadvisor.co.uk' }),
          categories: fields.array(fields.text({ label: 'Category id' }), {
            label: 'Categories that get a "Find on Tripadvisor" link',
            description: 'Category ids (as in the web address, e.g. restaurants, hotels). Only a plain search link is shown: no Tripadvisor data is copied.',
            itemLabel: (p) => p.value || 'Category',
          }),
        }, { label: 'Tripadvisor link' }),
        checkatradeSearch: fields.object({
          enabled: fields.checkbox({ label: 'Show a Checkatrade link when our search finds little', defaultValue: true }),
          location: fields.text({ label: 'Postcode or place for the Checkatrade search', description: 'e.g. PR8. Only a plain search link is shown: nothing is copied from Checkatrade.' }),
          trades: fields.array(
            fields.object({
              words: fields.text({ label: 'Words that mean this trade', description: 'Space separated, e.g. plumber plumbing' }),
              slug: fields.text({ label: 'Checkatrade category in the web address', description: 'e.g. plumber, as in checkatrade.com/Search/plumber/in/PR8' }),
              label: fields.text({ label: 'Link text', description: 'e.g. Plumbers' }),
            }),
            { label: 'Trades that get a Checkatrade link', itemLabel: (p) => p.fields.label.value || p.fields.slug.value || 'Trade' }
          ),
        }, { label: 'Checkatrade link' }),
        advertising: fields.object({
          pricePerMonth: fields.number({ label: 'Price per month (£)', defaultValue: 29.99, step: 0.01 }),
          minimumMonths: fields.integer({ label: 'Minimum months', defaultValue: 3 }),
          currency: fields.text({ label: 'Currency code', defaultValue: 'gbp' }),
        }, { label: 'Self-serve advertising (the Advertise with us page)', description: 'Changing the price affects new advertisers only. Existing subscriptions keep their price.' }),
      },
    }),
  },
  collections: {
    listings: collection({
      label: 'Businesses',
      path: 'src/content/listings/*',
      format: { data: 'json' },
      slugField: 'name',
      columns: ['name', 'status'],
      schema: {
        name: fields.slug({ name: { label: 'Business name' } }),
        status: fields.select({
          label: 'Status',
          options: [
            { label: 'Live', value: 'live' },
            { label: 'Hidden', value: 'hidden' },
            { label: 'Closed', value: 'closed' },
          ],
          defaultValue: 'live',
        }),
        tagline: fields.text({ label: 'Tagline' }),
        description: fields.text({ label: 'Description', multiline: true }),
        categories: fields.array(
          fields.relationship({ label: 'Category', collection: 'categories' }),
          { label: 'Categories', itemLabel: (p) => p.value ?? 'Pick a category' }
        ),
        address: fields.text({ label: 'Address' }),
        registeredOfficeOnly: fields.checkbox({
          label: 'Address is only the registered office',
          description: 'Ticked for new companies from Companies House. The site then shows just the town and postcode district, because a registered office can be someone\'s home. Untick once you have the trading address.',
          defaultValue: false,
        }),
        basedIn: fields.text({
          label: 'Based outside town (call-out trades only)',
          description: 'Only for trades that come to the customer, such as aerial fitters or plumbers, based nearby but covering the town. Write where they are based, e.g. "Aughton, Ormskirk". Leave address, postcode and map pin empty. The listing then shows "Based in ..., covers <town>" with no map. Shops and venues must have a town address.',
        }),
        publicPlace: fields.checkbox({
          label: 'Public place, not a business',
          description: 'Tick for beaches, parks, gardens and memorials. Hides "Claim this listing", the message button and opening hours.',
          defaultValue: false,
        }),
        postcode: fields.text({ label: 'Postcode' }),
        lat: fields.text({ label: 'Latitude' }),
        lng: fields.text({ label: 'Longitude' }),
        phone: fields.text({ label: 'Phone' }),
        email: fields.text({ label: 'Email' }),
        website: url('Website'),
        facebook: url('Facebook'),
        instagram: url('Instagram'),
        twitter: url('X / Twitter'),
        linkedin: url('LinkedIn'),
        youtube: url('YouTube'),
        hours: fields.object(
          {
            Monday: day('Monday'),
            Tuesday: day('Tuesday'),
            Wednesday: day('Wednesday'),
            Thursday: day('Thursday'),
            Friday: day('Friday'),
            Saturday: day('Saturday'),
            Sunday: day('Sunday'),
          },
          { label: 'Opening hours' }
        ),
        image: fields.image({
          label: 'Photo',
          description: 'Use a photo the business supplied or you own. Do not use Google Maps photos.',
          directory: 'public/images/listings',
          publicPath: '/images/listings/',
        }),
        importedPhoto: fields.text({
          label: 'Photo from the old site (file name)',
          description: 'A Google Maps photo kept from the old site, in photos/imported/. It is hidden until the listing is claimed and the box below is ticked. Leave this as it is.',
        }),
        importedPhotoApproved: fields.checkbox({
          label: 'Owner OK\'d the old photo',
          description: 'Tick only when the owner has claimed the listing and said this photo may be shown. A photo uploaded above always takes its place.',
          defaultValue: false,
        }),
        companyNumber: fields.text({ label: 'Companies House number' }),
        claimVerifiedBy: fields.select({
          label: 'Claim checked by',
          description: 'How we know the person who claimed it is from the business. Set automatically when they confirm an emailed code; choose "Checked by hand" if you checked them yourself (phone call, document or Companies House) before ticking Claimed.',
          options: [
            { label: 'Not claimed yet', value: '' },
            { label: 'Code sent to the listing email', value: 'listing-email' },
            { label: 'Code sent to an email at their website', value: 'domain-email' },
            { label: 'Checked by hand', value: 'manual' },
          ],
          defaultValue: '',
        }),
        claimedAt: fields.date({ label: 'Claimed on' }),
        claimed: fields.checkbox({ label: 'Claimed by owner', defaultValue: false }),
        soleTrader: fields.checkbox({
          label: 'Small trader (shows a badge and comes first in its categories)',
          defaultValue: false,
          description: 'Tick only when the owner told us they are a sole trader (the claim or add-business form asks "How is the business set up?") or you checked yourself. Never tick it just because Companies House has no match.',
        }),
        paidUntil: fields.date({
          label: 'Paid listing until',
          description: 'For VAT-registered businesses that pay. Until this date the listing is shown first in its categories with a Featured label. Leave empty for a free listing.',
        }),
        messagesOptOut: fields.checkbox({
          label: 'No messages from visitors',
          description: 'Tick if the business asked us to stop passing on visitor messages. Their "Add to my message" box and "Send a message" button disappear at the next build.',
          defaultValue: false,
        }),
        featured: fields.checkbox({ label: 'Featured on home page', defaultValue: false }),
        source: fields.select({
          label: 'Data source',
          options: [
            { label: 'Original 2024 import', value: 'import-2024' },
            { label: 'Companies House', value: 'companies-house' },
            { label: 'Submitted by owner', value: 'owner' },
            { label: 'Added by admin', value: 'admin' },
            { label: 'Added by hand, December 2026', value: 'manual-2026-12' },
            { label: 'Care Quality Commission register', value: 'cqc' },
            { label: 'Ofsted register', value: 'ofsted' },
            { label: 'Food Standards Agency', value: 'food-standards-agency' },
          ],
          defaultValue: 'admin',
        }),
        lastChecked: fields.date({ label: 'Last checked' }),
        addedAt: fields.date({
          label: 'Went live on',
          description: 'For businesses that asked to be listed: decides the order of "Newest listings" on the home page. Filled in for you when you set the listing Live in the business table.',
        }),
        organisationType: fields.text({
          label: 'Organisation type (filled in automatically)',
          description: 'company, cic, coop or charity = incorporated (full email campaign allowed). not-found = probably a sole trader or partnership (listing check email only).',
        }),
        emailSource: fields.text({ label: 'Where the email came from' }),
        emailStatus: fields.text({ label: 'Email check', description: 'valid, risky, domain-ok, invalid or unknown' }),
        websiteStatus: fields.text({ label: 'Website check', description: 'ok, dead, parked or unreachable (blocks automated checks; probably fine)' }),
        ownerNews: fields.array(
          fields.object({
            title: fields.text({ label: 'Headline' }),
            date: fields.date({ label: 'Date' }),
            text: fields.text({ label: 'Text', multiline: true }),
            link: fields.url({ label: 'Link (optional)' }),
          }),
          { label: 'News from the owner', description: 'News or offers the business sent us to show on its listing', itemLabel: (p) => p.fields.title.value || 'News item' },
        ),
        team: fields.array(
          fields.object({ name: fields.text({ label: 'Name' }), role: fields.text({ label: 'Role' }) }),
          { label: 'Team', description: 'Only add people the owner told us have agreed to be shown', itemLabel: (p) => p.fields.name.value || 'Person' },
        ),
        newsFeedUrl: fields.url({ label: 'Their news feed', description: 'Found by the monthly check' }),
        latestNews: fields.array(
          fields.object({ title: fields.text({ label: 'Headline' }), url: fields.url({ label: 'Link' }), date: fields.text({ label: 'Date' }) }),
          { label: 'Latest from their website', description: 'Headlines from their own news feed, refreshed by the monthly check', itemLabel: (p) => p.fields.title.value || 'Headline' },
        ),
        contactName: fields.text({ label: 'Owner or manager', description: 'From Companies House (directors) or their website' }),
        contactRole: fields.text({ label: 'Their role' }),
        contactSource: fields.text({ label: 'Name found on', description: 'companies-house, website or owner' }),
        officers: fields.text({ label: 'Current directors', description: 'From Companies House' }),
        mobile: fields.text({ label: 'Mobile', description: 'UK mobile found on their website. Check the TPS before calling.' }),
        extraPhones: fields.text({ label: 'Other phone numbers', description: 'Other numbers found on their website, comma separated' }),
        contactFormUrl: fields.url({ label: 'Contact form page', description: 'Page on their website with a contact form, found by the monthly check' }),
        enrichedAt: fields.date({ label: 'Last enriched' }),
        fhrsId: fields.integer({ label: 'Food hygiene record number', description: 'Filled in automatically. It links the listing to its food hygiene rating, so leave it alone.' }),
        fsaBusinessType: fields.text({ label: 'Food Standards Agency business type', description: 'Filled in automatically.' }),
        sicCodes: fields.array(fields.text({ label: 'Code' }), { label: 'Companies House trade codes', description: 'Filled in automatically for new companies.', itemLabel: (p) => p.value }),
        vatNumber: fields.text({ label: 'VAT number', description: 'Found on their website by the monthly check. Not shown on the site.' }),
        vatStatus: fields.text({ label: 'VAT check', description: 'registered (confirmed with HMRC), number-on-website, none-found (no number on their site: likely not registered, not proof), not-at-hmrc' }),
        vatCheckedAt: fields.date({ label: 'VAT last checked' }),
        duplicateOf: fields.text({ label: 'Duplicate of', description: 'Set by the weekly data check: the slug of the listing this one repeats. Hidden duplicates redirect there.' }),
        reviewLinks: fields.array(
          fields.object({
            site: fields.select({
              label: 'Review site',
              options: ['Tripadvisor', 'Google', 'Facebook', 'Trustpilot', 'Yell', 'Checkatrade', 'Other'].map((v) => ({ label: v, value: v })),
              defaultValue: 'Tripadvisor',
            }),
            url: fields.url({ label: 'Link to their reviews page', validation: { isRequired: true } }),
          }),
          { label: 'Review links', description: 'Links to the business\'s own review pages, sent by the owner. Only the link is shown, never copied reviews or ratings.', itemLabel: (p) => p.fields.site.value },
        ),
      },
    }),
    categories: collection({
      label: 'Categories',
      path: 'src/content/categories/*',
      format: { data: 'json' },
      slugField: 'name',
      schema: {
        name: fields.slug({ name: { label: 'Category name' } }),
        intro: fields.text({ label: 'Intro text for the category page', multiline: true }),
        mergedInto: fields.text({ label: 'Merged into (category id)', description: 'Set when this category was merged into another. Its old address then goes to that category.' }),
      },
    }),
    posts: collection({
      label: 'News posts',
      path: 'src/content/posts/*',
      format: { contentField: 'content' },
      slugField: 'title',
      entryLayout: 'content',
      columns: ['title', 'date'],
      schema: {
        title: fields.slug({ name: { label: 'Title' } }),
        date: fields.date({ label: 'Date', defaultValue: { kind: 'today' } }),
        excerpt: fields.text({ label: 'Excerpt', multiline: true }),
        sourceUrl: url('Original source (if republished)'),
        draft: fields.checkbox({ label: 'Draft (hide from site)', defaultValue: false }),
        content: fields.markdoc({ label: 'Content' }),
      },
    }),
    // Advertiser banners on the home, news, What's On and category pages. Each page shows one or two at a time
    // (home two, others one); when there are more, they take turns at random. Clicks are counted at /sponsor-stats/.
    // Self-serve advertisers sign up and pay at /advertise/; their banner arrives here as "Paid, waiting for your approval".
    sponsors: collection({
      label: 'Advertisers',
      path: 'src/content/sponsors/*',
      format: { data: 'json' },
      slugField: 'name',
      columns: ['name', 'status', 'endDate'],
      schema: {
        name: fields.slug({ name: { label: 'Advertiser name', description: 'For you, and the click stats page. Not shown on the site.' } }),
        status: fields.select({
          label: 'Status',
          description: 'Only "Showing" banners appear on the site. To approve a new self-serve advertiser, check their banner and link, then choose Showing and save.',
          options: [
            { label: 'Showing', value: 'live' },
            { label: 'Paid, waiting for your approval', value: 'pending' },
            { label: 'Signed up, payment not finished', value: 'unpaid' },
            { label: 'Ended or paused', value: 'ended' },
          ],
          defaultValue: 'live',
        }),
        url: fields.url({ label: 'Link', description: 'Where the banner goes, with https://', validation: { isRequired: true } }),
        image: fields.image({
          label: 'Banner picture (optional)',
          description: 'A wide picture, 1200 x 200 pixels (6 to 1). Anything else is cropped to that shape. JPG, PNG or WebP under 300 KB. Leave empty to build the banner from the logo and words below.',
          directory: 'public/images/sponsors',
          publicPath: '/images/sponsors/',
        }),
        logo: fields.image({
          label: 'Logo (used when there is no banner picture)',
          description: 'PNG, SVG or WebP, ideally on a transparent background.',
          directory: 'public/images/sponsors',
          publicPath: '/images/sponsors/',
        }),
        headline: fields.text({ label: 'Headline (used when there is no banner picture)', description: 'Short, e.g. "Lower business energy bills"' }),
        subline: fields.text({ label: 'Second line (optional)', description: 'e.g. "Free, no-obligation comparison"' }),
        alt: fields.text({ label: 'Words on the banner picture', description: 'Only needed with a banner picture: what it says, for people who can\'t see it.' }),
        pages: fields.multiselect({
          label: 'Show on',
          options: [
            { label: 'Home page', value: 'home' },
            { label: 'News', value: 'news' },
            { label: "What's On", value: 'whats-on' },
            { label: 'Category pages', value: 'categories' },
          ],
          defaultValue: ['home', 'news', 'whats-on', 'categories'],
        }),
        startDate: fields.date({ label: 'Start showing on', description: 'Leave empty to start now' }),
        endDate: fields.date({ label: 'Stop showing after', description: 'Leave empty to keep showing. Set automatically when a paid advertiser cancels.' }),
        plan: fields.select({
          label: 'Type',
          options: [{ label: 'Free (house advert)', value: 'house' }, { label: 'Paid (Stripe subscription)', value: 'paid' }],
          defaultValue: 'house',
        }),
        stripeSubscription: fields.text({ label: 'Stripe subscription id', description: 'Filled in automatically. Leave it alone.' }),
        submittedAt: fields.text({ label: 'Signed up at', description: 'Filled in automatically.' }),
      },
    }),
    events: collection({
      label: "What's On events",
      path: 'src/content/events/*',
      format: { data: 'json' },
      slugField: 'title',
      columns: ['title', 'status', 'date'],
      schema: {
        title: fields.slug({ name: { label: 'Event name' } }),
        status: fields.select({
          label: 'Status',
          description: 'Events sent in through the website arrive as "Waiting for approval". Check them, then set to Live to publish.',
          options: [
            { label: 'Waiting for approval', value: 'pending' },
            { label: 'Live', value: 'live' },
            { label: 'Hidden', value: 'hidden' },
          ],
          defaultValue: 'live',
        }),
        group: fields.relationship({ label: 'Community group (optional)', collection: 'groups' }),
        organiser: fields.text({ label: 'Organiser name', description: 'Shown if no community group is picked' }),
        category: fields.select({ label: 'Type of event', options: EVENT_CATEGORIES, defaultValue: 'social' }),
        audience: fields.multiselect({ label: "Who it's for", description: 'Tick all that apply', options: AUDIENCES }),
        summary: fields.text({ label: 'One-line summary', description: 'Shown in the calendar list' }),
        description: fields.text({ label: 'Description', multiline: true }),
        date: fields.date({ label: 'Date (or first date if it repeats)', validation: { isRequired: true } }),
        endDate: fields.date({ label: 'Last day (optional)', description: 'For a one-off event over several days, e.g. a four-day show. Leave empty for a single day.' }),
        startTime: fields.text({ label: 'Start time', description: '24 hour, e.g. 19:30. Leave empty for all day.', validation: { pattern: { regex: /^$|^([01]?\d|2[0-3]):[0-5]\d$/, message: 'Use HH:MM, e.g. 19:30' } } }),
        endTime: fields.text({ label: 'End time', description: '24 hour, e.g. 21:00', validation: { pattern: { regex: /^$|^([01]?\d|2[0-3]):[0-5]\d$/, message: 'Use HH:MM, e.g. 21:00' } } }),
        repeat: fields.select({ label: 'Repeats', description: 'Monthly patterns are worked out from the first date', options: REPEAT_OPTIONS, defaultValue: 'none' }),
        repeatUntil: fields.date({ label: 'Repeat until (optional)' }),
        skipDates: fields.array(fields.date({ label: 'Date' }), { label: 'Cancelled dates', description: 'Dates when a repeating event is not on, e.g. over Christmas', itemLabel: (p) => p.value ?? 'Date' }),
        venue: fields.text({ label: 'Venue' }),
        address: fields.text({ label: 'Address' }),
        postcode: fields.text({ label: 'Postcode' }),
        cost: fields.text({ label: 'Cost', description: 'e.g. Free, £3, £5 on the door' }),
        website: url('Website or booking link'),
        contactEmail: fields.text({ label: 'Public contact email', description: 'Shown on the site. Only add if the organiser agreed.' }),
        contactPhone: fields.text({ label: 'Public contact phone', description: 'Shown on the site. Only add if the organiser agreed.' }),
        source: fields.select({
          label: 'Where it came from',
          options: [
            { label: 'Sent in through the website', value: 'submitted' },
            { label: 'Added by admin', value: 'admin' },
            { label: 'Care Quality Commission register', value: 'cqc' },
            { label: 'Ofsted register', value: 'ofsted' },
          ],
          defaultValue: 'admin',
        }),
        submittedAt: fields.text({ label: 'Sent in at' }),
      },
    }),
    groups: collection({
      label: 'Community groups',
      path: 'src/content/groups/*',
      format: { data: 'json' },
      slugField: 'name',
      columns: ['name', 'status'],
      schema: {
        name: fields.slug({ name: { label: 'Group name' } }),
        status: fields.select({
          label: 'Status',
          description: 'Groups sent in through the website arrive as "Waiting for approval". Set to Live to publish.',
          options: [
            { label: 'Waiting for approval', value: 'pending' },
            { label: 'Live', value: 'live' },
            { label: 'Hidden', value: 'hidden' },
          ],
          defaultValue: 'live',
        }),
        category: fields.select({ label: 'Type of group', options: EVENT_CATEGORIES, defaultValue: 'social' }),
        audience: fields.multiselect({ label: "Who it's for", description: 'Tick all that apply', options: AUDIENCES }),
        summary: fields.text({ label: 'One-line summary' }),
        description: fields.text({ label: 'About the group', multiline: true }),
        meets: fields.text({ label: 'When it meets', description: 'e.g. Tuesdays 7pm, or 1st Saturday of the month' }),
        venue: fields.text({ label: 'Usual venue' }),
        address: fields.text({ label: 'Address' }),
        postcode: fields.text({ label: 'Postcode' }),
        website: url('Website'),
        facebook: url('Facebook page or group'),
        contactEmail: fields.text({ label: 'Public contact email', description: 'Shown on the site. Only add if the group agreed.' }),
        contactPhone: fields.text({ label: 'Public contact phone', description: 'Shown on the site. Only add if the group agreed.' }),
        source: fields.select({
          label: 'Where it came from',
          options: [
            { label: 'Sent in through the website', value: 'submitted' },
            { label: 'Added by admin', value: 'admin' },
            { label: 'Care Quality Commission register', value: 'cqc' },
            { label: 'Ofsted register', value: 'ofsted' },
          ],
          defaultValue: 'admin',
        }),
        submittedAt: fields.text({ label: 'Sent in at' }),
      },
    }),
  },
});
