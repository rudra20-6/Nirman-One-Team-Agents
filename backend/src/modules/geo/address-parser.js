/**
 * Resilient Indian address parser and normalizer.
 * Extracts geographic signals (6-digit pincode, locality, city/district, state)
 * from unstructured `address` / `location` strings and normalizes them into
 * canonical area keys for grouping and geocoding.
 */

const STATE_ALIASES = new Map([
  ['andhra pradesh', 'Andhra Pradesh'],
  ['ap', 'Andhra Pradesh'],
  ['arunachal pradesh', 'Arunachal Pradesh'],
  ['assam', 'Assam'],
  ['bihar', 'Bihar'],
  ['chhattisgarh', 'Chhattisgarh'],
  ['cg', 'Chhattisgarh'],
  ['delhi', 'Delhi'],
  ['new delhi', 'Delhi'],
  ['ncr', 'Delhi'],
  ['goa', 'Goa'],
  ['gujarat', 'Gujarat'],
  ['gj', 'Gujarat'],
  ['haryana', 'Haryana'],
  ['hr', 'Haryana'],
  ['himachal pradesh', 'Himachal Pradesh'],
  ['hp', 'Himachal Pradesh'],
  ['jharkhand', 'Jharkhand'],
  ['jh', 'Jharkhand'],
  ['karnataka', 'Karnataka'],
  ['ka', 'Karnataka'],
  ['kerala', 'Kerala'],
  ['kl', 'Kerala'],
  ['madhya pradesh', 'Madhya Pradesh'],
  ['mp', 'Madhya Pradesh'],
  ['maharashtra', 'Maharashtra'],
  ['mh', 'Maharashtra'],
  ['manipur', 'Manipur'],
  ['meghalaya', 'Meghalaya'],
  ['mizoram', 'Mizoram'],
  ['nagaland', 'Nagaland'],
  ['odisha', 'Odisha'],
  ['orissa', 'Odisha'],
  ['punjab', 'Punjab'],
  ['pb', 'Punjab'],
  ['rajasthan', 'Rajasthan'],
  ['rj', 'Rajasthan'],
  ['sikkim', 'Sikkim'],
  ['tamil nadu', 'Tamil Nadu'],
  ['tamilnadu', 'Tamil Nadu'],
  ['tn', 'Tamil Nadu'],
  ['telangana', 'Telangana'],
  ['ts', 'Telangana'],
  ['tg', 'Telangana'],
  ['tripura', 'Tripura'],
  ['uttar pradesh', 'Uttar Pradesh'],
  ['up', 'Uttar Pradesh'],
  ['uttarakhand', 'Uttarakhand'],
  ['uk', 'Uttarakhand'],
  ['west bengal', 'West Bengal'],
  ['wb', 'West Bengal'],
  ['chandigarh', 'Chandigarh'],
  ['puducherry', 'Puducherry'],
  ['pondicherry', 'Puducherry'],
  ['jammu and kashmir', 'Jammu and Kashmir'],
  ['ladakh', 'Ladakh'],
]);

const NOISE_WORDS = new Set([
  'near',
  'opp',
  'opposite',
  'behind',
  'beside',
  'next to',
  'in front of',
  'flat',
  'house',
  'h no',
  'h.no',
  'door no',
  'd no',
  'd.no',
  'plot',
  'floor',
  'street',
  'st',
  'road',
  'rd',
  'lane',
  'ln',
  'cross',
  'main',
  'sector',
  'phase',
  'block',
  'ward',
  'post',
  'po',
  'ps',
  'dist',
  'district',
  'taluk',
  'taluka',
  'tehsil',
  'mandal',
  'india',
  'pin',
  'pincode',
]);

function titleCase(value) {
  return String(value)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function normalizeSegment(segment) {
  return String(segment || '')
    .toLowerCase()
    .replace(/\b(pin|pincode|india)\b/g, ' ')
    .replace(/\b(dist|district|taluk|taluka|tehsil|mandal)\b\.?/g, ' ')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripLeadingNoise(segment) {
  const tokens = segment.split(/\s+/).filter(Boolean);
  while (tokens.length > 1 && (NOISE_WORDS.has(tokens[0]) || /^\d+[a-z]?$/i.test(tokens[0]))) {
    tokens.shift();
  }
  return tokens.join(' ').trim();
}

function parseAddress(rawAddress, fallbackLocation = null) {
  const source = [rawAddress, fallbackLocation]
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .find(Boolean);

  if (!source) return null;

  const pincodeMatch = source.match(/\b([1-9]\d{5})\b/);
  const pincode = pincodeMatch ? pincodeMatch[1] : null;

  const withoutPin = source.replace(/\b[1-9]\d{5}\b/g, ' ');
  const rawSegments = withoutPin
    .split(/[,;\n|/]+/)
    .map(normalizeSegment)
    .map(stripLeadingNoise)
    .filter((seg) => seg && !/^\d+$/.test(seg) && !NOISE_WORDS.has(seg));

  let state = null;
  const remaining = [];

  for (const seg of rawSegments) {
    if (STATE_ALIASES.has(seg)) {
      state = STATE_ALIASES.get(seg);
    } else {
      remaining.push(seg);
    }
  }

  const city = remaining.length > 0 ? titleCase(remaining[remaining.length - 1]) : null;
  const locality = remaining.length > 1 ? titleCase(remaining[remaining.length - 2]) : null;

  let areaKey = '';
  let areaName = '';
  let geocodeQuery = '';

  if (city && state) {
    areaKey = `${city.toLowerCase()}|${state.toLowerCase()}`;
    areaName = `${city}, ${state}`;
    geocodeQuery = pincode ? `${pincode}, ${city}, ${state}, India` : `${city}, ${state}, India`;
  } else if (city) {
    areaKey = city.toLowerCase();
    areaName = pincode ? `${city} (${pincode})` : city;
    geocodeQuery = pincode ? `${pincode}, ${city}, India` : `${city}, India`;
  } else if (state && pincode) {
    areaKey = `pin:${pincode}|${state.toLowerCase()}`;
    areaName = `${state} (${pincode})`;
    geocodeQuery = `${pincode}, ${state}, India`;
  } else if (pincode) {
    areaKey = `pin:${pincode}`;
    areaName = `Pincode ${pincode}`;
    geocodeQuery = `${pincode}, India`;
  } else if (state) {
    areaKey = `state:${state.toLowerCase()}`;
    areaName = state;
    geocodeQuery = `${state}, India`;
  } else {
    return null;
  }

  return {
    raw: source,
    pincode,
    state,
    city,
    locality,
    area_key: areaKey,
    area_name: areaName,
    geocode_query: geocodeQuery,
  };
}

module.exports = {
  parseAddress,
  STATE_ALIASES,
};

