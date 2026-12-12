// Category icons: Phosphor duotone (https://phosphoricons.com, MIT licence), restyled
// so the light layer takes a solid seaside colour instead of 20% opacity. Only the
// icons imported below end up in the build. Any category without an exact match gets
// an icon from the keyword rules, so new towns and new categories still show one.
import baby from '@phosphor-icons/core/assets/duotone/baby-duotone.svg?raw';
import bank from '@phosphor-icons/core/assets/duotone/bank-duotone.svg?raw';
import barbell from '@phosphor-icons/core/assets/duotone/barbell-duotone.svg?raw';
import basket from '@phosphor-icons/core/assets/duotone/basket-duotone.svg?raw';
import bed from '@phosphor-icons/core/assets/duotone/bed-duotone.svg?raw';
import beerStein from '@phosphor-icons/core/assets/duotone/beer-stein-duotone.svg?raw';
import bread from '@phosphor-icons/core/assets/duotone/bread-duotone.svg?raw';
import buildingApartment from '@phosphor-icons/core/assets/duotone/building-apartment-duotone.svg?raw';
import buildings from '@phosphor-icons/core/assets/duotone/buildings-duotone.svg?raw';
import calculator from '@phosphor-icons/core/assets/duotone/calculator-duotone.svg?raw';
import camera from '@phosphor-icons/core/assets/duotone/camera-duotone.svg?raw';
import car from '@phosphor-icons/core/assets/duotone/car-duotone.svg?raw';
import church from '@phosphor-icons/core/assets/duotone/church-duotone.svg?raw';
import coffee from '@phosphor-icons/core/assets/duotone/coffee-duotone.svg?raw';
import diamond from '@phosphor-icons/core/assets/duotone/diamond-duotone.svg?raw';
import dog from '@phosphor-icons/core/assets/duotone/dog-duotone.svg?raw';
import drop from '@phosphor-icons/core/assets/duotone/drop-duotone.svg?raw';
import eyeglasses from '@phosphor-icons/core/assets/duotone/eyeglasses-duotone.svg?raw';
import fish from '@phosphor-icons/core/assets/duotone/fish-duotone.svg?raw';
import flower from '@phosphor-icons/core/assets/duotone/flower-duotone.svg?raw';
import forkKnife from '@phosphor-icons/core/assets/duotone/fork-knife-duotone.svg?raw';
import gift from '@phosphor-icons/core/assets/duotone/gift-duotone.svg?raw';
import golf from '@phosphor-icons/core/assets/duotone/golf-duotone.svg?raw';
import graduationCap from '@phosphor-icons/core/assets/duotone/graduation-cap-duotone.svg?raw';
import hammer from '@phosphor-icons/core/assets/duotone/hammer-duotone.svg?raw';
import handHeart from '@phosphor-icons/core/assets/duotone/hand-heart-duotone.svg?raw';
import hardHat from '@phosphor-icons/core/assets/duotone/hard-hat-duotone.svg?raw';
import house from '@phosphor-icons/core/assets/duotone/house-duotone.svg?raw';
import letterCircleP from '@phosphor-icons/core/assets/duotone/letter-circle-p-duotone.svg?raw';
import lightning from '@phosphor-icons/core/assets/duotone/lightning-duotone.svg?raw';
import mapPin from '@phosphor-icons/core/assets/duotone/map-pin-duotone.svg?raw';
import monitor from '@phosphor-icons/core/assets/duotone/monitor-duotone.svg?raw';
import musicNotes from '@phosphor-icons/core/assets/duotone/music-notes-duotone.svg?raw';
import paintBrush from '@phosphor-icons/core/assets/duotone/paint-brush-duotone.svg?raw';
import paintRoller from '@phosphor-icons/core/assets/duotone/paint-roller-duotone.svg?raw';
import pawPrint from '@phosphor-icons/core/assets/duotone/paw-print-duotone.svg?raw';
import penNib from '@phosphor-icons/core/assets/duotone/pen-nib-duotone.svg?raw';
import pill from '@phosphor-icons/core/assets/duotone/pill-duotone.svg?raw';
import pizza from '@phosphor-icons/core/assets/duotone/pizza-duotone.svg?raw';
import recycle from '@phosphor-icons/core/assets/duotone/recycle-duotone.svg?raw';
import scales from '@phosphor-icons/core/assets/duotone/scales-duotone.svg?raw';
import scissors from '@phosphor-icons/core/assets/duotone/scissors-duotone.svg?raw';
import stethoscope from '@phosphor-icons/core/assets/duotone/stethoscope-duotone.svg?raw';
import storefront from '@phosphor-icons/core/assets/duotone/storefront-duotone.svg?raw';
import tShirt from '@phosphor-icons/core/assets/duotone/t-shirt-duotone.svg?raw';
import ticket from '@phosphor-icons/core/assets/duotone/ticket-duotone.svg?raw';
import tooth from '@phosphor-icons/core/assets/duotone/tooth-duotone.svg?raw';
import tree from '@phosphor-icons/core/assets/duotone/tree-duotone.svg?raw';
import wrench from '@phosphor-icons/core/assets/duotone/wrench-duotone.svg?raw';

const SVG: Record<string, string> = {
  'baby': baby,
  'bank': bank,
  'barbell': barbell,
  'basket': basket,
  'bed': bed,
  'beer-stein': beerStein,
  'bread': bread,
  'building-apartment': buildingApartment,
  'buildings': buildings,
  'calculator': calculator,
  'camera': camera,
  'car': car,
  'church': church,
  'coffee': coffee,
  'diamond': diamond,
  'dog': dog,
  'drop': drop,
  'eyeglasses': eyeglasses,
  'fish': fish,
  'flower': flower,
  'fork-knife': forkKnife,
  'gift': gift,
  'golf': golf,
  'graduation-cap': graduationCap,
  'hammer': hammer,
  'hand-heart': handHeart,
  'hard-hat': hardHat,
  'house': house,
  'letter-circle-p': letterCircleP,
  'lightning': lightning,
  'map-pin': mapPin,
  'monitor': monitor,
  'music-notes': musicNotes,
  'paint-brush': paintBrush,
  'paint-roller': paintRoller,
  'paw-print': pawPrint,
  'pen-nib': penNib,
  'pill': pill,
  'pizza': pizza,
  'recycle': recycle,
  'scales': scales,
  'scissors': scissors,
  'stethoscope': stethoscope,
  'storefront': storefront,
  't-shirt': tShirt,
  'ticket': ticket,
  'tooth': tooth,
  'tree': tree,
  'wrench': wrench,
};

const BY_ID: Record<string, string> = {
  restaurants: 'fork-knife',
  bars: 'beer-stein',
  hairdresser: 'scissors',
  'beauty-salon': 'paint-brush',
  electrician: 'lightning',
  attractions: 'ticket',
  museums: 'bank',
  museum: 'bank',
  'art-gallery': 'paint-brush',
  'historical-landmark': 'bank',
  'barber-shop': 'scissors',
  cafes: 'coffee',
  'coffee-shops': 'coffee',
  'convenience-shop': 'basket',
  'corporate-office': 'buildings',
  'estate-agent': 'house',
  'vehicle-repair-shop': 'wrench',
  'vehicle-body-shop': 'wrench',
  'car-repair-and-maintenance': 'wrench',
  'pet-groomer': 'dog',
  'clothing-shop': 't-shirt',
  'roofing-contractor': 'hard-hat',
  accountant: 'calculator',
  'accounting-firm': 'calculator',
  church: 'church',
  'car-park': 'letter-circle-p',
  plumber: 'drop',
  hotels: 'bed',
  painter: 'paint-roller',
  'nursing-home': 'hand-heart',
  'assisted-living-facility': 'hand-heart',
  landscaper: 'tree',
  store: 'storefront',
  'website-designer': 'monitor',
  photographer: 'camera',
  'gift-shop': 'gift',
  'apartment-building': 'building-apartment',
  'legal-services': 'scales',
  pharmacy: 'pill',
  'dental-clinic': 'tooth',
  dentist: 'tooth',
  'car-dealer': 'car',
  gym: 'barbell',
  'construction-company': 'hard-hat',
  contractor: 'hammer',
  'thrift-shop': 'recycle',
  charity: 'hand-heart',
  jeweller: 'diamond',
  doctor: 'stethoscope',
  'pub': 'beer-stein',
  florist: 'flower',
  bakery: 'bread',
  'takeaway': 'pizza',
  'fish-and-chips': 'fish',
  'tattoo-shop': 'pen-nib',
  'nail-salon': 'paint-brush',
  'driving-school': 'car',
  'taxi-service': 'car',
  'school': 'graduation-cap',
  'nursery-school': 'baby',
  'golf-club': 'golf',
  optician: 'eyeglasses',
  vet: 'paw-print',
  veterinarian: 'paw-print',
};

// First match wins, so put narrow words before broad ones.
const BY_WORD: [RegExp, string][] = [
  [/restaurant|takeaway|diner|grill|kitchen/, 'fork-knife'],
  [/pizza/, 'pizza'],
  [/bakery|cake/, 'bread'],
  [/cafe|coffee|tea-room/, 'coffee'],
  [/bar|pub|brewery|wine|cocktail/, 'beer-stein'],
  [/hair|barber/, 'scissors'],
  [/beauty|nail|spa|salon|cosmetic/, 'paint-brush'],
  [/electric/, 'lightning'],
  [/plumb|heating|boiler|gas/, 'drop'],
  [/roof|construct|builder|building-firm|scaffold/, 'hard-hat'],
  [/paint|decorat/, 'paint-roller'],
  [/garden|landscap|tree/, 'tree'],
  [/car-|vehicle|garage|tyre|mot|auto/, 'wrench'],
  [/taxi|driving|car/, 'car'],
  [/pet|dog|cat-|groom/, 'dog'],
  [/vet|animal/, 'paw-print'],
  [/doctor|medical|clinic|surgery|health|physio/, 'stethoscope'],
  [/dent/, 'tooth'],
  [/pharm|chemist/, 'pill'],
  [/care|nursing|assisted|home-care/, 'hand-heart'],
  [/church|chapel|worship|mosque|temple/, 'church'],
  [/school|tutor|college|education|training/, 'graduation-cap'],
  [/nursery|child|baby/, 'baby'],
  [/hotel|guest|b-and-b|bed-and-breakfast|holiday|apartment/, 'bed'],
  [/gym|fitness|sport|yoga|leisure/, 'barbell'],
  [/golf/, 'golf'],
  [/estate|letting|property|real-estate/, 'house'],
  [/account|tax|bookkeep|financ|bank|mortgage|insurance/, 'calculator'],
  [/legal|solicitor|lawyer|law/, 'scales'],
  [/web|design|software|computer|it-|digital|marketing/, 'monitor'],
  [/photo|video/, 'camera'],
  [/cloth|fashion|boutique|tailor/, 't-shirt'],
  [/jewel|watch/, 'diamond'],
  [/gift|card|toy/, 'gift'],
  [/flor|flower/, 'flower'],
  [/charity|thrift|second-hand|vintage/, 'hand-heart'],
  [/park|parking/, 'letter-circle-p'],
  [/museum|gallery|landmark|histor/, 'bank'],
  [/attraction|theatre|cinema|entertainment|amusement/, 'ticket'],
  [/music|band|dj/, 'music-notes'],
  [/optic|eye/, 'eyeglasses'],
  [/office|company|consult|agency|business/, 'buildings'],
  [/shop|store|retail|market|supermarket/, 'storefront'],
];

export function categoryIcon(id: string): string {
  const name = BY_ID[id] ?? BY_WORD.find(([re]) => re.test(id))?.[1] ?? 'map-pin';
  const svg = SVG[name] ?? SVG['map-pin'];
  // Decorative: the category name sits next to it.
  return svg
    .replace('<svg', '<svg aria-hidden="true" focusable="false"')
    .replace(/ opacity="0\.2"/g, ' class="tone"');
}
