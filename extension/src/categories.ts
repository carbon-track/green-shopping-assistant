import type { Category } from '../../src/shared/products';

// Look for the product being sold, not every device in its compatibility list.
const rules: Record<Category,RegExp> = {
  'copy-paper': /\b(?:copy|multi[- ]?purpose|printer|printing) paper\b/,
  'air-cleaner': /\bair (?:purifiers?|cleaners?)\b/,
  'led-bulb': /\bled\b.*\bbulbs?\b|\bbulbs?\b.*\bled\b/,
  monitor: /(?<!\b(?:hr|heart[ -]?rate)[ -])\bmonitors?\b/,
  refrigerator: /\b(?:refrigerators?|fridges?)\b/,
  washer: /\b(?:washing machines?|clothes washers?|(?:front|top)[- ]load(?:ing)? washers?|(?:portable|compact|automatic) washers?)\b/,
  'toilet-paper': /\b(?:toilet (?:paper|tissue)|bath(?:room)? tissue)\b/,
  'paper-towel': /\b(?:paper towels?|kitchen rolls?)\b/,
  'facial-tissue': /\b(?:facial|pocket) tissues?\b/,
  'paper-napkin': /\b(?:paper napkins?|(?:dinner|cocktail|lunch(?:eon)?|beverage) paper napkins?)\b/,
  'trash-bag': /\b(?:(?:trash|garbage|refuse|rubbish) bags?|(?:trash )?can liners?)\b/,
  'food-bag': /\b(?:(?:food storage|sandwich|snack|freezer|zip[- ]?top) bags?)\b/,
  'laundry-detergent': /\b(?:laundry (?:detergents?|pods?|pac[k]?s?|strips?|sheets?|soap|powder|liquid)|detergent (?:for laundry|sheets?))\b/,
  'dish-soap': /\b(?:dish (?:soaps?|liquids?|washing liquids?)|dishwashing (?:soaps?|liquids?)|hand dishwashing detergent)\b/,
  'dishwasher-detergent': /\b(?:dishwasher (?:detergents?|tablets?|pods?|pac[k]?s?|tabs?|powder|gel)|automatic dishwashing detergent)\b/,
  'surface-cleaner': /\b(?:all[- ]purpose|multi[- ](?:surface|purpose)) (?:spray )?cleaners?\b/,
  'glass-cleaner': /\b(?:glass|window) cleaners?\b/,
  'toilet-cleaner': /\btoilet (?:bowl )?cleaners?\b/,
  'fabric-softener': /\bfabric (?:softeners?|conditioners?)\b/,
  'cleaning-wipes': /\b(?:cleaning|disinfecting|multi[- ]surface) wipes?\b/,
  shampoo: /\bshampoos?\b/,
  conditioner: /\b(?:hair|leave[- ]in|moisturizing|hydrating|repair) conditioners?\b|^conditioner\b/,
  'body-wash': /\b(?:body wash(?:es)?|shower gels?)\b/,
  'hand-soap': /\bhand (?:soaps?|wash(?:es)?)\b(?! only)/,
  toothpaste: /\btooth ?pastes?\b/,
  toothbrush: /\btooth ?brush(?:es)?\b/,
  'baby-wipes': /\bbaby wipes?\b/,
  diapers: /\bdiapers?\b/,
  showerhead: /\bshower ?heads?\b/,
  'bath-faucet': /\b(?:bathroom(?: sink)?|lavatory|vanity(?: sink)?) faucets?\b/,
  'water-bottle': /\b(?:water bottles?|insulated bottles?)\b/,
  dishwasher: /\bdishwashers?\b(?![- ](?:safe|friendly|detergent|tablets?|pods?|pac[k]?s?|tabs?|powder|gel|cleaner|rinse|salt))/,
  dehumidifier: /\bdehumidifiers?\b/,
  'window-ac': /\bwindow(?:[- ](?:mounted|type|unit|mount))? (?:room )?(?:air conditioners?|ac(?: units?)?)\b/,
  dryer: /\b(?:(?:clothes|laundry|electric|gas|tumble|ventless|heat pump) dryers?|dryer machine)\b/,
  freezer: /\bfreezers?\b(?![- ](?:bags?|safe|friendly|paper|packs?))/,
  tv: /\b(?:televisions?|(?:smart|oled|qled|uhd|led|4k|roku|fire|lcd|hdr|hd) tvs?)\b|^tvs?$/,
  'ceiling-fan': /\bceiling fans?\b/,
  vacuum: /\b(?:vacuum cleaners?|(?:robot(?:ic)?|stick|handheld|upright|cordless|canister) vacuums?)\b/,
  kettle: /\b(?:electric (?:gooseneck |tea |water )?kettles?|kettles? electric)\b/,
  'coffee-maker': /\b(?:coffee (?:makers?|machines?|brewers?)|espresso machines?)\b/,
  'air-fryer': /\bair fryers?\b/,
  microwave: /\bmicrowaves?\b(?![- ](?:safe|friendly|covers?|popcorn))/,
  blender: /\bblenders?\b/,
  mouse: /\b(?:computer|wireless|gaming|bluetooth|optical|ergonomic|wired|silent|usb|vertical|travel|trackball|pop|pebble|magic) (?:mice|mouse)\b|^(?:mouse|mice)$/,
  // Keyboards often have several switch or layout descriptors between "wireless" and "keyboard".
  keyboard: /\b(?:(?:wireless|mechanical|computer|bluetooth|gaming|wired|usb|ergonomic|compact|magic|magnetic|hall[- ]effect|custom|hot[- ]swappable|low[- ]profile|tenkeyless|tkl|qmk|\d{2,3}%) keyboards?|keyboards? for (?:mac|pc)|pop icon keys|pebble keys 2)\b|^keyboards?$/,
  laptop: /\b(?:laptops?|chromebooks?|notebook computers?|macbook (?:air|pro))\b/,
  tablet: /\b(?:tablets?|ipad(?: pro| air| mini)?|galaxy tab)\b/,
  smartphone: /\b(?:smart ?phones?|cell phones?|iphone (?:\d{1,2}e?|se|air)|(?:google )?pixel (?:[6-9]|10)a?|(?:samsung )?galaxy (?:s\d{2}|a\d{2}|z (?:flip|fold)\d+))\b/,
  headphones: /\b(?:headphones?|ear ?buds?|earphones?|headsets?|airpods|earpods|galaxy buds(?:\d+)?|pixel buds|wh-1000xm[456])\b/,
  speaker: /\b(?:portable|wireless|bluetooth|smart|computer|bookshelf|outdoor|desktop|powered) speakers?\b|^speakers?$/,
  'power-bank': /\b(?:power ?banks?|portable chargers?)\b/,
  'usb-charger': /\b(?:usb(?:[- ]?[ac])? (?:fast |wall |power )?(?:chargers?|power adapters?)|wall chargers?|charging blocks?)\b/,
  printer: /\b(?:inkjet|laser|thermal|color|monochrome|wireless|photo|multifunction|all[- ]in[- ]one) printers?\b|^printers?$/,
  battery: /\b(?:aaa?|9v|c cell|d cell|cr20(?:25|32)) (?:alkaline |rechargeable |lithium )?batter(?:y|ies)\b/,
  'floor-cleaner': /\b(?:hardwood |hard |tile |wood |laminate )?floor (?:cleaning (?:solution|liquid)|cleaners?)\b/,
  'carpet-cleaner': /\b(?:carpet|rug)(?: and upholstery)? (?:shampoo|cleaning (?:solution|formula|liquid|concentrate)|(?:spot |stain )?remover|cleaner (?:solution|spray|concentrate))\b/,
  'bathroom-cleaner': /\b(?:bathroom|shower|tub(?: (?:&|and) tile)?|tile (?:&|and) tub) (?:spray )?cleaners?\b/,
  'stain-remover': /\b(?:(?:laundry|fabric|clothes?) stain remov(?:er|al)s?|stain remover for (?:laundry|clothing|clothes|fabric))\b/,
  'sponge': /\b(?:(?:kitchen|dish(?:washing)?|scrub|scouring|non[- ]scratch) sponges?|sponges? for dishes)\b/,
  'food-wrap': /\b(?:plastic (?:food )?wrap|food storage wrap|cling (?:film|wrap)|beeswax (?:food )?wraps?)\b/,
  'foil': /\balumin(?:um|ium) foil(?: rolls?)?\b/,
  'cutlery': /\b(?:compostable|disposable|single[- ]use) (?:(?:wooden|plastic|bamboo) )?(?:cutlery|utensils|flatware|forks|spoons|knives)\b/,
  't-shirt': /\b(?:t[- ]?shirts?|tee shirts?|crew ?neck tees?)\b/,
  'jeans': /\b(?:jeans|denim pants)\b/,
  'socks': /\bsocks?\b/,
  'underwear': /\b(?:underwear|boxer briefs?|panties|cotton briefs?)\b/,
  'leggings': /\b(?:leggings|yoga pants|running tights)\b/,
  'sneakers': /\b(?:sneakers?|(?:running|athletic|training|walking) shoes?)\b/,
  'bed-sheet': /\b(?:(?:fitted|flat|bed) sheets?|bed ?sheet sets?|sheet sets?)\b/,
  'duvet-cover': /\b(?:duvet|comforter) covers?\b/,
  'pillow': /\b(?:(?:bed|sleeping|memory foam|down|latex) pillows?|pillows? for sleeping)\b/,
  'bath-towel': /\b(?:bath|hand|beach) towels?\b/,
  'backpack': /\b(?:backpacks?|daypacks?|rucksacks?)\b/,
  'shopping-bag': /\b(?:(?:reusable|canvas|cotton) (?:grocery|shopping|tote) bags?|shopping totes?)\b/,
  'ro-system': /\b(?:(?:reverse osmosis|ro) (?:water (?:filter |filtration |treatment |purification )?)?systems?|reverse osmosis water purifiers?)\b/,
  'water-cooler': /\b(?:(?:water coolers?|water (?:cooler )?dispensers?))\b/,
  'vent-fan': /\b(?:bath(?:room)? (?:ventilation|exhaust|vent) fans?|ventilating fans?)\b/,
  'smart-thermostat': /\b(?:smart|wi[- ]?fi) thermostats?\b/,
  'water-heater': /\b(?:tankless |heat pump |electric |gas |storage )?water heaters?\b/,
  'irrigation-controller': /\b(?:(?:irrigation|sprinkler) (?:system )?(?:controllers?|timers?))\b/,
  'cat-litter': /\b(?:cat|kitty) litter\b/,
  'pet-waste-bag': /\b(?:dog|pet) (?:waste|poop|poo) bags?\b/,
  'pet-pad': /\b(?:puppy|dog|pet) (?:training |potty |pee |pee pee )?pads?\b/,
  'pet-shampoo': /\b(?:(?:dog|cat|pet|puppy) (?:oatmeal |gentle )?shampoo|shampoo for (?:dogs|cats|pets))\b/,
  smartwatch:/\b(?:smart ?watches|smart ?watch|apple watch|galaxy watch\d*|pixel watch)\b/,
  'e-reader':/\b(?:e[- ]?readers?|kindle (?:paperwhite|scribe|oasis|colorsoft)|kobo (?:clara|libra|sage|elipsa))\b|^(?:amazon )?kindle(?:$| [0-9]+ ?gb\b)/,
  camera:/\b(?:digital|mirrorless|dslr|action|point[- ]and[- ]shoot|vlogging) cameras?\b/,
  desktop:/\b(?:desktop (?:pc|computer)s?|mini ?pcs?|mac mini|mac studio|imac|all[- ]in[- ]one pc)\b/,
  'game-console':/\b(?:(?:game|gaming) consoles?|playstation 5|ps5|xbox series [xs]|nintendo switch(?: 2)?)\b/,
  projector:/\b(?:projectors?)\b/,
  soundbar:/\bsound ?bars?\b/,
};

const accessories = [
  /\b(?:cat|kitty) litter (?:box(?:es)?|trays?|mats?|scoops?|liners?|deodorizers?|disposal|pails?|bags?)\b/,
  /\b(?:poop|waste) bag (?:dispensers?|holders?)\b|\b(?:pads?|wrap|foil|sponges?) (?:holders?|dispensers?|cutters?|racks?)\b/,
  /\b(?:pillow (?:cases?|covers?|protectors?|shams?)|towel (?:bars?|racks?|rings?|warmers?|hooks?)|backpack (?:covers?|straps?)|shoe (?:laces?|racks?|bags?)|sock aids?|t[- ]?shirt (?:press|transfer)|foil (?:pans?|trays?|tape)|carpet cleaner machine)\b/,
  /\b(?:water heaters?|thermostats?|water coolers?|water dispensers?|ro systems?|controllers?) (?:elements?|parts?|valves?|covers?|plates?|stands?|pumps?|filters?|accessories|switches|anode|hoses?)\b/,
  /\b(?:replacement membranes?|replacement cartridges?|water filter cartridges?|filter sets?|cpu water cooler|gpu water cooler|pet water dispensers?|cat water dispensers?)\b/,

  /\b(?:laptop|tablet|camera|diaper) bags?\b|\b(?:laptop|phone|watch|battery) chargers? for\b/,
  /\b(?:ink|case|cover|strap|stand|mount|protector|replacement|filter|keyboard skin|cooling pad|screen|cartridge|sleeve|dock|hub|cable|adapter|remote|stylus|rack|ear tips?) for\b/,
  /\b(?:for|fits) (?:a |an )?(?:shower ?head|bathroom faucet|microwave|air fryer|refrigerator|washer|dryer|vacuum|printer|tv|monitor|faucet|coffee maker|blender)\b/,
  /\b(?:floor|car|drywall) shampoo(?:er)?\b|\b(?:carpet|rug) shampooer\b|\b(?:tv|monitor|laptop|phone|tablet|ipad|iphone|macbook)\b.{0,26}\b(?:cases?|covers?|sleeves?|screen protectors?|wall mounts?)\b(?! included)/,

  /\b(?:replacement (?:parts?|filters?|heads?|batteries|bags?)|filter replacements?|water filters?(?! systems?)|air purifier filters?|screen protectors?|power cords?|repair kits?|hoses?|gaskets?|shelves|shelf|organizers?|sockets?|converters?|bundles?|cleaning tablets?)\b/,
  /\b(?:covers?|mounts?|stands?|filters?|parts?|accessories|kits?|remote controls?|cases?|cables?|bags?|holders?|adapters?|skins?|sleeves?|liners?|heads?|refills?|brushes?|batteries|pads?|dispensers?|racks?|straps?|pumps?|lids?|caps?|protector|replacement|replacement parts?) (?:for|compatible)\b/,
  /\b(?:mouse ?pads?|wrist rests?|printer (?:ink|toner|cartridges?)|(?:ink|toner) cartridges?|keycaps?|ear ?pads?|dryer sheets?|dryer balls?|diaper (?:bags?|pails?|rash)|trash bag dispensers?|soap dispensers?|faucet aerators?|flow restrictors?|shower ?head filters?|vacuum bags?|tablet pens?|pencil stylus|charging cables?|charging cases?|keyboard and mouse|mouse and keyboard|shampoo (?:and|&) conditioner)\b/,
  /\b(?:paper|tissues?|towels?|napkins?|tooth ?brush|tooth ?paste|wipes?|shampoo|bottles?|bags?|detergent) (?:holders?|dispensers?|racks?|stands?|covers?|cases?|box(?:es)?|pumps?|caps?|lids?|brushes?|heads?|straps?|sleeves?|carriers?|squeezers?)\b/,
  /\b(?:purifier|washer|washing machine|fridge|refrigerator|dishwasher|dryer|freezer|dehumidifier|fan|vacuum|monitor|television|tv|tablet|laptop|ipad|iphone|phone|computer|keyboard|mouse|headphones?|earbuds?|speaker|printer|microwave|blender|coffee maker|air fryer|shower ?head|faucet|charger|battery|bulb) (?:wall )?(?:arms?|mounts?|stands?|risers?|filters?|covers?|parts?|accessories|cleaners?|pads?|cases?|sleeves?|skins?|protectors?|holders?|remote(?: controls?)?|brackets?|screws?|racks?|adapters?|cords?|cables?|cord kits?|chargers?|docks?|hubs?|liners?|belts?|doors?|vents?|switches|blades?|baskets?|trays?|bulbs?|valves?|lights?|extension|replacement|repair)\b/,
];

export function identify(title: string, type: string): Category | null {
  const lower = title.toLowerCase().replace(/[‐‑]/g,'-');
  // Secure-fit hooks listed after the earbuds are a feature, not a pack of spare hooks.
  const headphoneTitle = lower.replace(/(\bear ?buds?\b.*?)\bsecure[- ]fit ear ?hooks?\b(?! for\b)/,'$1');
  if (/\b(?:earpods|ear ?buds?|airpods|galaxy buds\d*|pixel buds|headphones?|wh-1000xm\d)\b/.test(lower) &&
      /\b(?:replacement|protective|ear ?tips?|ear ?cushions?|ear ?pads?|ear ?hooks?|ear wings?|dust guards?|cleaning|skin|sleeves?|silicone covers?|headbands?|earpod cases?)\b/.test(headphoneTitle.replace(/\bwith (?:[a-z]+ )?(?:silicone )?ear tips\b/g,''))) return null;
  if (/\b(?:pixel \d+a?|galaxy (?:s\d+|a\d+|z |tab)|ipad|iphone|macbook|earpods|wh-1000xm\d|pop icon keys|pebble keys 2)\b/.test(lower)
    && /\b(?:tempered glass|screen protectors?|wallet|mounts?|cases?|skins?|covers?|lens protectors?|digitizers?|replacement|repair kit|screen assembly|stylus|screen replacement|lanyards?)\b/.test(lower)) return null;
  // Allow the bundled case on the earbuds, but exclude standalone cases, tips and accessories.
  const airpods = /^(?:apple )?airpods\b/.test(lower);
  const deviceTitle = lower.replace(/\b(sound ?bars?) (?:designed )?for (?:a )?(?:smart )?(?:tv|television)s?\b/g,'$1');
  const checkedTitle = deviceTitle.replace(/\bwith (?:a )?(?:magsafe |wireless |usb-c )?charging case\b/g,'');
  if (/\bairpods\b/.test(lower) && (!airpods || /\b(?:cases?|covers?|skins?|replacements?|tips?|hooks?|straps?|protectors?|adapters?|chargers?|stands?|cleaning|lanyards?|ear pads?|sleeves?|holders?|compatible with airpods)\b/.test(checkedTitle))) return null;
  const itemType = type.trim().toLowerCase();
  const full = (lower + ' ' + itemType).trim();
  if (accessories.some(pattern => pattern.test(checkedTitle) || pattern.test(itemType))) return null;
  // Keep compatible hosts out of the title match. A typed row can corroborate or contradict it.
  const name = deviceTitle.split(/\b(?:compatible with|designed for)\b/)[0].split(/\s+for\s+(?:use with |your )?(?:(?:apple|windows|mac|pc|android|usb[- ]?c|google|samsung) )?(?:pixel|galaxy|laptops?|macbook|ipad|iphone|tablets?|smartphones?|phones?|pcs?|desktops?|computers?|mac|windows|android|washing machines?|dishwashers?)\b/)[0];
  const candidates = [name.trim(), itemType];
  if (/\b(?:charging case|protective case|stand|cable|cover|strap|battery|screen|band|skin) (?:designed )?for\b/.test(lower)
    && /\b(?:earpods|galaxy buds|pixel buds|wh-1000xm\d|pixel \d|galaxy [sa]\d|pop icon keys|pebble keys 2)/.test(lower)) return null;
  const matches = (Object.keys(rules) as Category[]).filter(key => {
    if (key === 'shampoo' && candidates.some(s => rules['pet-shampoo'].test(s) || rules['carpet-cleaner'].test(s))) return false;
    if (key === 'laptop' && /\blaptop backpacks?\b/.test(full)) return false;
    if (key === 'battery' && /\b(?:batter(?:y|ies) (?:included|required|not included)|requires? (?:\d+ )?aaa?)\b/.test(lower)) return false;
    if (key === 'tablet' && !/\b(?:android|fire|ipad|kindle|galaxy|touchscreen|gb|wi-fi|wifi|drawing tablet|tablet computer)\b|\d+\s*gb/.test(full)) return false;
    return candidates.some(s => rules[key].test(s));
  });
  if (matches.length !== 1) return null;
  const key = matches[0];
  if (['smartwatch','e-reader','camera','desktop','game-console','projector','soundbar'].includes(key)) {
    // An aluminum watch case is part of the watch. A protective case is a separate item.
    const description = key==='smartwatch' && /^apple watch (?:series \d+|ultra|se)\b/.test(name)
      ? name.replace(/\b(?:alumin[i]?um|titanium|stainless steel) case with\b/,'') : name;
    if (/\b(?:for|fits|compatible with) (?:the )?(?:apple watch|galaxy watch|smart ?watch|kindle|kobo|camera|ps5|playstation|xbox|nintendo|projector|sound ?bar|mac mini|mini pc)\b/.test(full)
      || /\b(?:replacement|straps?|cases?|covers?|screens?|mounts?|chargers?|holders?|tripods?|light bulbs?|lamps?|remotes?|wall brackets?|skins?|docking stations?|protectors?|accessories|carrying bags?)\b/.test(description.replace(/\b(?:touch|retina|display|oled) screen\b/g,''))) return null;
    if (key==='smartwatch' && (/\b(?:bands?|bracelets?) for\b/.test(full) || /\bwatch (?:bands?|bracelets?)\b/.test(full))) return null;
    if (key==='game-console' && (/\b(?:controllers?|games?|headsets?|discs?|digital codes?|gift cards?|video game|steering wheels?|docks?)\b/.test(name.replace(/\b(?:video )?game console\b/,''))
      || !/^(?:sony |microsoft )?(?:playstation 5|ps5|xbox series [xs]|nintendo switch)(?: (?:2|slim|pro|digital|oled|lite|standard|model|edition|console|\d+\s*[gt]b))*$|\bconsoles?\b/.test(name.trim()))) return null;
    if (key==='camera' && /\b(?:lens only|lenses|battery pack|flash|cleaning kit|memory card) for\b/.test(full)) return null;
    if (key==='projector' && /\b(?:star|galaxy|night light|holiday|christmas|sunset|lamp|slide|drawing|tracing)\b/.test(full)) return null;
  }
  if (/\b(?:compatible with|designed for)\b/.test(lower) &&
    !['mouse','keyboard','headphones','speaker','usb-charger','power-bank','printer','monitor','soundbar'].includes(key)) return null;
  if (key === 'pet-shampoo' && /\b(?:brush|dispenser|bottle pump)\b/.test(full)) return null;
  if (key === 'floor-cleaner' && /\b(?:robot|machine|mop|vacuum)\b/.test(full) && !/\b(?:solution|liquid|concentrate|refill)\b/.test(full)) return null;
  if (key === 'smartphone' && /\b(?:chargers?|adapters?|for iphone|for smartphones?|accessories|cables?|wallets?)\b/.test(full)) return null;
  if (key === 'laptop' && /\b(?:chargers?|adapters?|accessories|docking station|for macbook|for laptops?)\b/.test(full)) return null;
  if (key === 'conditioner' && /\b(?:fabric|air|leather|wood|water|soil|pet|dog|car) conditioner/.test(full)) return null;
  if (key === 'tablet' && /\b(?:vitamin|supplement|cleaner|dishwasher|detergent|laundry)\b/.test(full)) return null;
  if (key === 'toilet-paper' && /\b(?:wet|wipes?|spray|foam)\b/.test(full)) return null;
  if (key === 'paper-towel' && /\b(?:cloth|washable|reusable)\b/.test(full)) return null;
  if (key === 'trash-bag' && /\b(?:holders?|racks?|storage box(?:es)?)\b/.test(full)) return null;
  if (key === 'mouse' && /\b(?:traps?|repellent|poison|rodent)\b/.test(full)) return null;
  if (key === 'keyboard' && /\b(?:piano|midi|musical|synthesizer|keyboard (?:kits?|pcbs?|plates?|switch|stabilizers?)|(?:switches|foam|plates?|stabilizers?) for|replacement keyboards?|keyboard (?:and|&) mouse)\b/.test(full)) return null;
  if (key === 'monitor' && (/\b(?:baby|blood|heart|health|audio|security|patient|glucose|power monitor|air quality)\b/.test(full)
    || !(/\b(?:computer|gaming|desktop|portable|lcd|oled|ips|uhd|fhd|curved|[0-9]+[- ]?(?:hz|inch)|[48]k)\b|\d["″]/.test(full)
      || candidates.some(s => /^monitors?$/.test(s))))) return null;
  if (key === 'washer' && /\b(?:dryer|pressure|dishwasher|detergent)\b/.test(full)) return null;
  if (key === 'air-cleaner' && /\b(?:filters?|accessories|parts?)\b/i.test(type)) return null;
  if (key === 'dryer' && /\b(?:hair|nail|shoe|hand|pet) dryer/.test(full)) return null;
  if (key === 'bath-faucet' && /\b(?:kitchen|tub|shower|commercial|public|metering|sensor)\b/.test(full)) return null;
  if (key === 'showerhead' && /\b(?:dual|combo|multiple|two heads?|shower system)\b/.test(full)) return null;
  return key;
}
