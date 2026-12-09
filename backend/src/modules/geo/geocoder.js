/**
 * Cache-first approximate coordinate resolver for Indian geographic areas.
 * 1. Checks in-memory cache by normalized area_key.
 * 2. Checks local centroid dictionary for common Indian cities, districts, states, and pincode prefixes.
 * 3. Falls back to rate-limited OpenStreetMap Nominatim for unrecognized areas.
 * 4. Gracefully logs and skips unresolvable addresses without failing the batch.
 */

const LOCAL_CENTROIDS = new Map([
  // Major Indian Cities & Districts
  ['hyderabad', { lat: 17.385, lng: 78.4867 }],
  ['secunderabad', { lat: 17.4399, lng: 78.4983 }],
  ['warangal', { lat: 17.9689, lng: 79.5941 }],
  ['nizamabad', { lat: 18.6725, lng: 78.0941 }],
  ['karimnagar', { lat: 18.4386, lng: 79.1288 }],
  ['khammam', { lat: 17.2473, lng: 80.1514 }],
  ['bengaluru', { lat: 12.9716, lng: 77.5946 }],
  ['bangalore', { lat: 12.9716, lng: 77.5946 }],
  ['mysuru', { lat: 12.2958, lng: 76.6394 }],
  ['mysore', { lat: 12.2958, lng: 76.6394 }],
  ['mangaluru', { lat: 12.9141, lng: 74.856 }],
  ['hubballi', { lat: 15.3647, lng: 75.124 }],
  ['belagavi', { lat: 15.8497, lng: 74.4977 }],
  ['mumbai', { lat: 19.076, lng: 72.8777 }],
  ['pune', { lat: 18.5204, lng: 73.8567 }],
  ['nagpur', { lat: 21.1458, lng: 79.0882 }],
  ['nashik', { lat: 19.9975, lng: 73.7898 }],
  ['thane', { lat: 19.2183, lng: 72.9781 }],
  ['aurangabad', { lat: 19.8762, lng: 75.3433 }],
  ['solapur', { lat: 17.6599, lng: 75.9064 }],
  ['chennai', { lat: 13.0827, lng: 80.2707 }],
  ['coimbatore', { lat: 11.0168, lng: 76.9558 }],
  ['madurai', { lat: 9.9252, lng: 78.1198 }],
  ['tiruchirappalli', { lat: 10.7905, lng: 78.7047 }],
  ['salem', { lat: 11.6643, lng: 78.146 }],
  ['delhi', { lat: 28.6139, lng: 77.209 }],
  ['new delhi', { lat: 28.6139, lng: 77.209 }],
  ['noida', { lat: 28.5355, lng: 77.391 }],
  ['gurugram', { lat: 28.4595, lng: 77.0266 }],
  ['gurgaon', { lat: 28.4595, lng: 77.0266 }],
  ['faridabad', { lat: 28.4089, lng: 77.3178 }],
  ['ghaziabad', { lat: 28.6692, lng: 77.4538 }],
  ['kolkata', { lat: 22.5726, lng: 88.3639 }],
  ['howrah', { lat: 22.5958, lng: 88.2636 }],
  ['siliguri', { lat: 26.7271, lng: 88.3953 }],
  ['ahmedabad', { lat: 23.0225, lng: 72.5714 }],
  ['surat', { lat: 21.1702, lng: 72.8311 }],
  ['vadodara', { lat: 22.3072, lng: 73.1812 }],
  ['rajkot', { lat: 22.3039, lng: 70.8022 }],
  ['jaipur', { lat: 26.9124, lng: 75.7873 }],
  ['udaipur', { lat: 24.5854, lng: 73.7125 }],
  ['jodhpur', { lat: 26.2389, lng: 73.0243 }],
  ['kota', { lat: 25.2138, lng: 75.8648 }],
  ['lucknow', { lat: 26.8467, lng: 80.9462 }],
  ['kanpur', { lat: 26.4499, lng: 80.3319 }],
  ['varanasi', { lat: 25.3176, lng: 82.9739 }],
  ['agra', { lat: 27.1767, lng: 78.0081 }],
  ['prayagraj', { lat: 25.4358, lng: 81.8463 }],
  ['patna', { lat: 25.5941, lng: 85.1376 }],
  ['gaya', { lat: 24.7914, lng: 85.0002 }],
  ['ranchi', { lat: 23.3441, lng: 85.3096 }],
  ['jamshedpur', { lat: 22.8046, lng: 86.2029 }],
  ['bhubaneswar', { lat: 20.2961, lng: 85.8245 }],
  ['cuttack', { lat: 20.4625, lng: 85.883 }],
  ['visakhapatnam', { lat: 17.6868, lng: 83.2185 }],
  ['vizag', { lat: 17.6868, lng: 83.2185 }],
  ['vijayawada', { lat: 16.5062, lng: 80.648 }],
  ['guntur', { lat: 16.3067, lng: 80.4365 }],
  ['tirupati', { lat: 13.6288, lng: 79.4192 }],
  ['bhopal', { lat: 23.2599, lng: 77.4126 }],
  ['indore', { lat: 22.7196, lng: 75.8577 }],
  ['jabalpur', { lat: 23.1815, lng: 79.9864 }],
  ['raipur', { lat: 21.2514, lng: 81.6296 }],
  ['guwahati', { lat: 26.1445, lng: 91.7362 }],
  ['chandigarh', { lat: 30.7333, lng: 76.7794 }],
  ['ludhiana', { lat: 30.901, lng: 75.8573 }],
  ['amritsar', { lat: 31.634, lng: 74.8723 }],
  ['dehradun', { lat: 30.3165, lng: 78.0322 }],
  ['kochi', { lat: 9.9312, lng: 76.2673 }],
  ['thiruvananthapuram', { lat: 8.5241, lng: 76.9366 }],
  ['kozhikode', { lat: 11.2588, lng: 75.7804 }],
  ['panaji', { lat: 15.4909, lng: 73.8278 }],
  ['shimla', { lat: 31.1048, lng: 77.1734 }],
  ['srinagar', { lat: 34.0837, lng: 74.7973 }],
  // States (fallback centroids)
  ['telangana', { lat: 18.1124, lng: 79.0193 }],
  ['andhra pradesh', { lat: 15.9129, lng: 79.74 }],
  ['karnataka', { lat: 15.3173, lng: 75.7139 }],
  ['maharashtra', { lat: 19.7515, lng: 75.7139 }],
  ['tamil nadu', { lat: 11.1271, lng: 78.6569 }],
  ['kerala', { lat: 10.8505, lng: 76.2711 }],
  ['gujarat', { lat: 22.2587, lng: 71.1924 }],
  ['rajasthan', { lat: 27.0238, lng: 74.2179 }],
  ['uttar pradesh', { lat: 26.8467, lng: 80.9462 }],
  ['bihar', { lat: 25.0961, lng: 85.3131 }],
  ['west bengal', { lat: 22.9868, lng: 87.855 }],
  ['odisha', { lat: 20.9517, lng: 85.0985 }],
  ['madhya pradesh', { lat: 22.9734, lng: 78.6569 }],
  ['chhattisgarh', { lat: 21.2787, lng: 81.8661 }],
  ['jharkhand', { lat: 23.6102, lng: 85.2799 }],
  ['assam', { lat: 26.2006, lng: 92.9376 }],
  ['punjab', { lat: 31.1471, lng: 75.3412 }],
  ['haryana', { lat: 29.0588, lng: 76.0856 }],
  ['uttarakhand', { lat: 30.0668, lng: 79.0193 }],
  ['himachal pradesh', { lat: 31.1048, lng: 77.1734 }],
  ['goa', { lat: 15.2993, lng: 74.124 }],
]);

// 3-digit Indian pincode prefix -> approximate regional centroid
const PINCODE_PREFIX_CENTROIDS = new Map([
  ['500', { lat: 17.385, lng: 78.4867 }], // Hyderabad
  ['506', { lat: 17.9689, lng: 79.5941 }], // Warangal
  ['560', { lat: 12.9716, lng: 77.5946 }], // Bengaluru
  ['400', { lat: 19.076, lng: 72.8777 }], // Mumbai
  ['411', { lat: 18.5204, lng: 73.8567 }], // Pune
  ['440', { lat: 21.1458, lng: 79.0882 }], // Nagpur
  ['600', { lat: 13.0827, lng: 80.2707 }], // Chennai
  ['641', { lat: 11.0168, lng: 76.9558 }], // Coimbatore
  ['110', { lat: 28.6139, lng: 77.209 }], // Delhi
  ['201', { lat: 28.5355, lng: 77.391 }], // Noida / Ghaziabad
  ['122', { lat: 28.4595, lng: 77.0266 }], // Gurugram
  ['700', { lat: 22.5726, lng: 88.3639 }], // Kolkata
  ['380', { lat: 23.0225, lng: 72.5714 }], // Ahmedabad
  ['395', { lat: 21.1702, lng: 72.8311 }], // Surat
  ['302', { lat: 26.9124, lng: 75.7873 }], // Jaipur
  ['226', { lat: 26.8467, lng: 80.9462 }], // Lucknow
  ['800', { lat: 25.5941, lng: 85.1376 }], // Patna
  ['751', { lat: 20.2961, lng: 85.8245 }], // Bhubaneswar
  ['530', { lat: 17.6868, lng: 83.2185 }], // Visakhapatnam
  ['520', { lat: 16.5062, lng: 80.648 }], // Vijayawada
  ['462', { lat: 23.2599, lng: 77.4126 }], // Bhopal
  ['452', { lat: 22.7196, lng: 75.8577 }], // Indore
  ['781', { lat: 26.1445, lng: 91.7362 }], // Guwahati
  ['682', { lat: 9.9312, lng: 76.2673 }], // Kochi
]);

const geocodeCache = new Map();
let lastExternalCallMs = 0;

function lookupLocalCentroid(parsedArea) {
  if (!parsedArea) return null;

  if (parsedArea.city) {
    const cityKey = parsedArea.city.toLowerCase();
    if (LOCAL_CENTROIDS.has(cityKey)) {
      return { ...LOCAL_CENTROIDS.get(cityKey), source: 'local_city' };
    }
  }

  if (parsedArea.locality) {
    const localityKey = parsedArea.locality.toLowerCase();
    if (LOCAL_CENTROIDS.has(localityKey)) {
      return { ...LOCAL_CENTROIDS.get(localityKey), source: 'local_locality' };
    }
  }

  if (parsedArea.pincode) {
    const prefix3 = parsedArea.pincode.slice(0, 3);
    if (PINCODE_PREFIX_CENTROIDS.has(prefix3)) {
      return { ...PINCODE_PREFIX_CENTROIDS.get(prefix3), source: 'local_pincode_prefix' };
    }
  }

  if (parsedArea.state) {
    const stateKey = parsedArea.state.toLowerCase();
    if (LOCAL_CENTROIDS.has(stateKey)) {
      return { ...LOCAL_CENTROIDS.get(stateKey), source: 'local_state' };
    }
  }

  return null;
}

async function fetchNominatim(query, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') return null;

  const now = Date.now();
  const elapsed = now - lastExternalCallMs;
  if (elapsed < 1100) {
    await new Promise((resolve) => setTimeout(resolve, 1100 - elapsed));
  }
  lastExternalCallMs = Date.now();

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(query)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetchImpl(url, {
      headers: {
        'User-Agent': 'Nirman-One-Team-Agents/1.0 (geo-demand-capacity)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const results = await response.json();
    if (!Array.isArray(results) || results.length === 0) return null;
    const lat = Number(results[0].lat);
    const lng = Number(results[0].lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng, source: 'nominatim' };
  } catch (error) {
    console.warn(`Geocoder skipped "${query}": ${error.message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolve an array of unique parsed areas into coordinates using cache-first + local lookup + rate-limited Nominatim.
 * Never throws on unresolvable areas.
 */
async function resolveAreas(parsedAreas, options = {}) {
  const {
    cache = geocodeCache,
    fetchImpl = globalThis.fetch,
    allowExternal = true,
  } = options;

  const uniqueByKey = new Map();
  for (const area of parsedAreas) {
    if (area && area.area_key && !uniqueByKey.has(area.area_key)) {
      uniqueByKey.set(area.area_key, area);
    }
  }

  const resolved = new Map();
  for (const [areaKey, area] of uniqueByKey.entries()) {
    if (cache.has(areaKey)) {
      const cached = cache.get(areaKey);
      if (cached) resolved.set(areaKey, cached);
      continue;
    }

    const localHit = lookupLocalCentroid(area);
    if (localHit) {
      cache.set(areaKey, localHit);
      resolved.set(areaKey, localHit);
      continue;
    }

    if (allowExternal && area.geocode_query) {
      const remoteHit = await fetchNominatim(area.geocode_query, fetchImpl);
      cache.set(areaKey, remoteHit);
      if (remoteHit) {
        resolved.set(areaKey, remoteHit);
      }
    } else {
      cache.set(areaKey, null);
    }
  }

  return resolved;
}

module.exports = {
  resolveAreas,
  lookupLocalCentroid,
  geocodeCache,
};

/**
 * Cache-first approximate coordinate resolver for Indian geographic areas.
 */

const LOCAL_CENTROIDS = new Map([
  ['hyderabad', { lat: 17.385, lng: 78.4867 }],
  ['secunderabad', { lat: 17.4399, lng: 78.4983 }],
  ['warangal', { lat: 17.9689, lng: 79.5941 }],
  ['nizamabad', { lat: 18.6725, lng: 78.0941 }],
  ['karimnagar', { lat: 18.4386, lng: 79.1288 }],
  ['khammam', { lat: 17.2473, lng: 80.1514 }],
  ['bengaluru', { lat: 12.9716, lng: 77.5946 }],
  ['bangalore', { lat: 12.9716, lng: 77.5946 }],
  ['mysuru', { lat: 12.2958, lng: 76.6394 }],
  ['mysore', { lat: 12.2958, lng: 76.6394 }],
  ['mangaluru', { lat: 12.9141, lng: 74.856 }],
  ['hubballi', { lat: 15.3647, lng: 75.124 }],
  ['belagavi', { lat: 15.8497, lng: 74.4977 }],
  ['mumbai', { lat: 19.076, lng: 72.8777 }],
  ['pune', { lat: 18.5204, lng: 73.8567 }],
  ['nagpur', { lat: 21.1458, lng: 79.0882 }],
  ['nashik', { lat: 19.9975, lng: 73.7898 }],
  ['thane', { lat: 19.2183, lng: 72.9781 }],
  ['aurangabad', { lat: 19.8762, lng: 75.3433 }],
  ['solapur', { lat: 17.6599, lng: 75.9064 }],
  ['chennai', { lat: 13.0827, lng: 80.2707 }],
  ['coimbatore', { lat: 11.0168, lng: 76.9558 }],
  ['madurai', { lat: 9.9252, lng: 78.1198 }],
  ['tiruchirappalli', { lat: 10.7905, lng: 78.7047 }],
  ['salem', { lat: 11.6643, lng: 78.146 }],
  ['delhi', { lat: 28.6139, lng: 77.209 }],
  ['new delhi', { lat: 28.6139, lng: 77.209 }],
  ['noida', { lat: 28.5355, lng: 77.391 }],
  ['gurugram', { lat: 28.4595, lng: 77.0266 }],
  ['gurgaon', { lat: 28.4595, lng: 77.0266 }],
  ['faridabad', { lat: 28.4089, lng: 77.3178 }],
  ['ghaziabad', { lat: 28.6692, lng: 77.4538 }],
  ['kolkata', { lat: 22.5726, lng: 88.3639 }],
  ['howrah', { lat: 22.5958, lng: 88.2636 }],
  ['siliguri', { lat: 26.7271, lng: 88.3953 }],
  ['ahmedabad', { lat: 23.0225, lng: 72.5714 }],
  ['surat', { lat: 21.1702, lng: 72.8311 }],
  ['vadodara', { lat: 22.3072, lng: 73.1812 }],
  ['rajkot', { lat: 22.3039, lng: 70.8022 }],
  ['jaipur', { lat: 26.9124, lng: 75.7873 }],
  ['udaipur', { lat: 24.5854, lng: 73.7125 }],
  ['jodhpur', { lat: 26.2389, lng: 73.0243 }],
  ['kota', { lat: 25.2138, lng: 75.8648 }],
  ['lucknow', { lat: 26.8467, lng: 80.9462 }],
  ['kanpur', { lat: 26.4499, lng: 80.3319 }],
  ['varanasi', { lat: 25.3176, lng: 82.9739 }],
  ['agra', { lat: 27.1767, lng: 78.0081 }],
  ['prayagraj', { lat: 25.4358, lng: 81.8463 }],
  ['patna', { lat: 25.5941, lng: 85.1376 }],
  ['gaya', { lat: 24.7914, lng: 85.0002 }],
  ['ranchi', { lat: 23.3441, lng: 85.3096 }],
  ['jamshedpur', { lat: 22.8046, lng: 86.2029 }],
  ['bhubaneswar', { lat: 20.2961, lng: 85.8245 }],
  ['cuttack', { lat: 20.4625, lng: 85.883 }],
  ['visakhapatnam', { lat: 17.6868, lng: 83.2185 }],
  ['vizag', { lat: 17.6868, lng: 83.2185 }],
  ['vijayawada', { lat: 16.5062, lng: 80.648 }],
  ['guntur', { lat: 16.3067, lng: 80.4365 }],
  ['tirupati', { lat: 13.6288, lng: 79.4192 }],
  ['bhopal', { lat: 23.2599, lng: 77.4126 }],
  ['indore', { lat: 22.7196, lng: 75.8577 }],
  ['jabalpur', { lat: 23.1815, lng: 79.9864 }],
  ['raipur', { lat: 21.2514, lng: 81.6296 }],
  ['guwahati', { lat: 26.1445, lng: 91.7362 }],
  ['chandigarh', { lat: 30.7333, lng: 76.7794 }],
  ['ludhiana', { lat: 30.901, lng: 75.8573 }],
  ['amritsar', { lat: 31.634, lng: 74.8723 }],
  ['dehradun', { lat: 30.3165, lng: 78.0322 }],
  ['kochi', { lat: 9.9312, lng: 76.2673 }],
  ['thiruvananthapuram', { lat: 8.5241, lng: 76.9366 }],
  ['kozhikode', { lat: 11.2588, lng: 75.7804 }],
  ['panaji', { lat: 15.4909, lng: 73.8278 }],
  ['shimla', { lat: 31.1048, lng: 77.1734 }],
  ['srinagar', { lat: 34.0837, lng: 74.7973 }],
  ['telangana', { lat: 18.1124, lng: 79.0193 }],
  ['andhra pradesh', { lat: 15.9129, lng: 79.74 }],
  ['karnataka', { lat: 15.3173, lng: 75.7139 }],
  ['maharashtra', { lat: 19.7515, lng: 75.7139 }],
  ['tamil nadu', { lat: 11.1271, lng: 78.6569 }],
  ['kerala', { lat: 10.8505, lng: 76.2711 }],
  ['gujarat', { lat: 22.2587, lng: 71.1924 }],
  ['rajasthan', { lat: 27.0238, lng: 74.2179 }],
  ['uttar pradesh', { lat: 26.8467, lng: 80.9462 }],
  ['bihar', { lat: 25.0961, lng: 85.3131 }],
  ['west bengal', { lat: 22.9868, lng: 87.855 }],
  ['odisha', { lat: 20.9517, lng: 85.0985 }],
  ['madhya pradesh', { lat: 22.9734, lng: 78.6569 }],
  ['chhattisgarh', { lat: 21.2787, lng: 81.8661 }],
  ['jharkhand', { lat: 23.6102, lng: 85.2799 }],
  ['assam', { lat: 26.2006, lng: 92.9376 }],
  ['punjab', { lat: 31.1471, lng: 75.3412 }],
  ['haryana', { lat: 29.0588, lng: 76.0856 }],
  ['uttarakhand', { lat: 30.0668, lng: 79.0193 }],
  ['himachal pradesh', { lat: 31.1048, lng: 77.1734 }],
  ['goa', { lat: 15.2993, lng: 74.124 }],
]);

const PINCODE_PREFIX_CENTROIDS = new Map([
  ['500', { lat: 17.385, lng: 78.4867 }],
  ['506', { lat: 17.9689, lng: 79.5941 }],
  ['560', { lat: 12.9716, lng: 77.5946 }],
  ['400', { lat: 19.076, lng: 72.8777 }],
  ['411', { lat: 18.5204, lng: 73.8567 }],
  ['440', { lat: 21.1458, lng: 79.0882 }],
  ['600', { lat: 13.0827, lng: 80.2707 }],
  ['641', { lat: 11.0168, lng: 76.9558 }],
  ['110', { lat: 28.6139, lng: 77.209 }],
  ['201', { lat: 28.5355, lng: 77.391 }],
  ['122', { lat: 28.4595, lng: 77.0266 }],
  ['700', { lat: 22.5726, lng: 88.3639 }],
  ['380', { lat: 23.0225, lng: 72.5714 }],
  ['395', { lat: 21.1702, lng: 72.8311 }],
  ['302', { lat: 26.9124, lng: 75.7873 }],
  ['226', { lat: 26.8467, lng: 80.9462 }],
  ['800', { lat: 25.5941, lng: 85.1376 }],
  ['751', { lat: 20.2961, lng: 85.8245 }],
  ['530', { lat: 17.6868, lng: 83.2185 }],
  ['520', { lat: 16.5062, lng: 80.648 }],
  ['462', { lat: 23.2599, lng: 77.4126 }],
  ['452', { lat: 22.7196, lng: 75.8577 }],
  ['781', { lat: 26.1445, lng: 91.7362 }],
  ['682', { lat: 9.9312, lng: 76.2673 }],
]);

const geocodeCache = new Map();
let lastExternalCallMs = 0;

function lookupLocalCentroid(parsedArea) {
  if (!parsedArea) return null;

  if (parsedArea.city) {
    const cityKey = parsedArea.city.toLowerCase();
    if (LOCAL_CENTROIDS.has(cityKey)) {
      return { ...LOCAL_CENTROIDS.get(cityKey), source: 'local_city' };
    }
  }

  if (parsedArea.locality) {
    const localityKey = parsedArea.locality.toLowerCase();
    if (LOCAL_CENTROIDS.has(localityKey)) {
      return { ...LOCAL_CENTROIDS.get(localityKey), source: 'local_locality' };
    }
  }

  if (parsedArea.pincode) {
    const prefix3 = parsedArea.pincode.slice(0, 3);
    if (PINCODE_PREFIX_CENTROIDS.has(prefix3)) {
      return { ...PINCODE_PREFIX_CENTROIDS.get(prefix3), source: 'local_pincode_prefix' };
    }
  }

  if (parsedArea.state) {
    const stateKey = parsedArea.state.toLowerCase();
    if (LOCAL_CENTROIDS.has(stateKey)) {
      return { ...LOCAL_CENTROIDS.get(stateKey), source: 'local_state' };
    }
  }

  return null;
}

async function fetchNominatim(query, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') return null;

  const now = Date.now();
  const elapsed = now - lastExternalCallMs;
  if (elapsed < 1100) {
    await new Promise((resolve) => setTimeout(resolve, 1100 - elapsed));
  }
  lastExternalCallMs = Date.now();

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(query)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetchImpl(url, {
      headers: {
        'User-Agent': 'Nirman-One-Team-Agents/1.0 (geo-demand-capacity)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const results = await response.json();
    if (!Array.isArray(results) || results.length === 0) return null;
    const lat = Number(results[0].lat);
    const lng = Number(results[0].lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng, source: 'nominatim' };
  } catch (error) {
    console.warn(`Geocoder skipped "${query}": ${error.message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAreas(parsedAreas, options = {}) {
  const {
    cache = geocodeCache,
    fetchImpl = globalThis.fetch,
    allowExternal = true,
  } = options;

  const uniqueByKey = new Map();
  for (const area of parsedAreas) {
    if (area && area.area_key && !uniqueByKey.has(area.area_key)) {
      uniqueByKey.set(area.area_key, area);
    }
  }

  const resolved = new Map();
  for (const [areaKey, area] of uniqueByKey.entries()) {
    if (cache.has(areaKey)) {
      const cached = cache.get(areaKey);
      if (cached) resolved.set(areaKey, cached);
      continue;
    }

    const localHit = lookupLocalCentroid(area);
    if (localHit) {
      cache.set(areaKey, localHit);
      resolved.set(areaKey, localHit);
      continue;
    }

    if (allowExternal && area.geocode_query) {
      const remoteHit = await fetchNominatim(area.geocode_query, fetchImpl);
      cache.set(areaKey, remoteHit);
      if (remoteHit) {
        resolved.set(areaKey, remoteHit);
      }
    } else {
      cache.set(areaKey, null);
    }
  }

  return resolved;
}

module.exports = {
  resolveAreas,
  lookupLocalCentroid,
  geocodeCache,
};

