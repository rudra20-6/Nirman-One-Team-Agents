const assert = require('node:assert/strict');
const test = require('node:test');

process.env.DB_USER = process.env.DB_USER || 'test';
process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
process.env.DB_NAME = process.env.DB_NAME || 'test';
process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'test';

const { parseAddress } = require('./address-parser');
const { resolveAreas } = require('./geocoder');
const { buildDemandCapacityReport, classifyGapStatus } = require('./geo.routes');

test('parseAddress extracts pincode, city, state, and normalizes noise', () => {
  const parsed = parseAddress('H.No 12-4, Near Bus Stand, Madhapur, Hyderabad, Telangana 500081');
  assert.ok(parsed);
  assert.equal(parsed.pincode, '500081');
  assert.equal(parsed.city, 'Hyderabad');
  assert.equal(parsed.state, 'Telangana');
  assert.equal(parsed.area_key, 'hyderabad|telangana');
  assert.equal(parsed.area_name, 'Hyderabad, Telangana');

  const fallback = parseAddress(null, 'Pune, MH');
  assert.ok(fallback);
  assert.equal(fallback.city, 'Pune');
  assert.equal(fallback.state, 'Maharashtra');
  assert.equal(fallback.area_key, 'pune|maharashtra');

  assert.equal(parseAddress('   '), null);
  assert.equal(parseAddress(null, ''), null);
});

test('resolveAreas deduplicates cache hits, uses local centroids, and skips failed external lookups', async () => {
  const cache = new Map();
  let externalCalls = 0;
  const mockFetch = async () => {
    externalCalls += 1;
    return { ok: false, status: 500 };
  };

  const areaA1 = parseAddress('12 MG Road, Hyderabad, Telangana 500001');
  const areaA2 = parseAddress('Plot 9, Banjara Hills, Hyderabad, Telangana');
  const unknown = parseAddress('Remote Hamlet, UnknownDistrict, 999999');

  const resolved = await resolveAreas([areaA1, areaA2, unknown], {
    cache,
    fetchImpl: mockFetch,
    allowExternal: true,
  });

  assert.ok(resolved.has('hyderabad|telangana'));
  assert.equal(resolved.get('hyderabad|telangana').lat, 17.385);
  assert.equal(externalCalls, 1); // Only unknown area hit external fetch, and failed gracefully
  assert.equal(resolved.has(unknown.area_key), false);

  // Second call for the same unknown area hits cache and makes 0 new external calls
  await resolveAreas([unknown], { cache, fetchImpl: mockFetch, allowExternal: true });
  assert.equal(externalCalls, 1);
});

test('buildDemandCapacityReport aggregates School Adoption, Skill Development, and Impact Hiring by area', async () => {
  const mockDb = {
    query: async (sql) => {
      if (sql.includes('FROM beneficiaries')) {
        return {
          rows: [
            { id: 'b1', full_name: 'Asha', address: 'Kukatpally, Hyderabad, Telangana 500072', location: 'Hyderabad', placement_status: 'not_placed', placement_achieved_at: null },
            { id: 'b2', full_name: 'Ravi', address: 'Madhapur, Hyderabad, Telangana 500081', location: 'Hyderabad', placement_status: 'placed', placement_achieved_at: '2026-06-01T00:00:00Z' },
            { id: 'b3', full_name: 'Meera', address: 'Shivaji Nagar, Pune, Maharashtra 411005', location: 'Pune', placement_status: 'not_placed', placement_achieved_at: null },
            { id: 'b4', full_name: 'NoAddr', address: '', location: '', placement_status: 'not_placed', placement_achieved_at: null },
          ],
        };
      }
      if (sql.includes('FROM programs')) {
        return {
          rows: [
            { id: 'p-school', name: 'School Adoption', program_code: 'SCHOOL-1', status: 'active', location: null, capacity: null },
            { id: 'p-skill-pune', name: 'Skill Development Pune', program_code: 'SKILL-PUNE', status: 'active', location: 'Pune, Maharashtra', capacity: 10 },
            { id: 'p-impact-hyd', name: 'Impact Hiring Hyd', program_code: 'IMPACT-HYD', status: 'active', location: 'Hyderabad, Telangana', capacity: 5 },
          ],
        };
      }
      if (sql.includes('FROM enrollments')) {
        return {
          rows: [
            { id: 'e1', beneficiary_id: 'b1', program_id: 'p-school', status: 'active' },
            { id: 'e2', beneficiary_id: 'b2', program_id: 'p-school', status: 'completed' },
            { id: 'e3', beneficiary_id: 'b3', program_id: 'p-school', status: 'active' },
          ],
        };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };

  const report = await buildDemandCapacityReport(mockDb, { cache: new Map(), allowExternal: false });

  assert.equal(report.summary.geocoded_records, 5); // 3 beneficiaries + 2 located programs
  assert.equal(report.summary.unresolved_addresses, 1); // b4
  assert.equal(report.summary.area_count, 2);
  assert.equal(report.summary.top_underserved_area.area_name, 'Hyderabad, Telangana');
  assert.equal(report.summary.top_underserved_area.capacity_gap, 2);

  const hyd = report.areas.find((a) => a.area_key === 'hyderabad|telangana');
  assert.equal(hyd.school_adoption_demand, 2);
  assert.equal(hyd.skill_dev_capacity, 0);
  assert.equal(hyd.impact_hiring_count, 6); // 5 program capacity + 1 placed beneficiary
  assert.equal(hyd.capacity_gap, 2);
  assert.equal(hyd.status, 'Skilling Desert / High Shortfall');

  const pune = report.areas.find((a) => a.area_key === 'pune|maharashtra');
  assert.equal(pune.school_adoption_demand, 1);
  assert.equal(pune.skill_dev_capacity, 10);
  assert.equal(pune.capacity_gap, -9);
  assert.equal(pune.status, 'Surplus Capacity');

  assert.equal(classifyGapStatus(3, 3), 'Balanced');
  assert.equal(classifyGapStatus(4, 2), 'Moderate Shortfall');
});
const assert = require('node:assert/strict');
const test = require('node:test');

process.env.DB_USER = process.env.DB_USER || 'test';
process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
process.env.DB_NAME = process.env.DB_NAME || 'test';
process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'test';

const { parseAddress } = require('./address-parser');
const { resolveAreas } = require('./geocoder');
const { buildDemandCapacityReport, classifyGapStatus } = require('./geo.routes');

test('parseAddress extracts pincode, city, state, and normalizes noise', () => {
  const parsed = parseAddress('H.No 12-4, Near Bus Stand, Madhapur, Hyderabad, Telangana 500081');
  assert.ok(parsed);
  assert.equal(parsed.pincode, '500081');
  assert.equal(parsed.city, 'Hyderabad');
  assert.equal(parsed.state, 'Telangana');
  assert.equal(parsed.area_key, 'hyderabad|telangana');
  assert.equal(parsed.area_name, 'Hyderabad, Telangana');

  const fallback = parseAddress(null, 'Pune, MH');
  assert.ok(fallback);
  assert.equal(fallback.city, 'Pune');
  assert.equal(fallback.state, 'Maharashtra');
  assert.equal(fallback.area_key, 'pune|maharashtra');

  assert.equal(parseAddress('   '), null);
  assert.equal(parseAddress(null, ''), null);
});

test('resolveAreas deduplicates cache hits, uses local centroids, and skips failed external lookups', async () => {
  const cache = new Map();
  let externalCalls = 0;
  const mockFetch = async () => {
    externalCalls += 1;
    return { ok: false, status: 500 };
  };

  const areaA1 = parseAddress('12 MG Road, Hyderabad, Telangana 500001');
  const areaA2 = parseAddress('Plot 9, Banjara Hills, Hyderabad, Telangana');
  const unknown = parseAddress('Remote Hamlet, UnknownDistrict, 999999');

  const resolved = await resolveAreas([areaA1, areaA2, unknown], {
    cache,
    fetchImpl: mockFetch,
    allowExternal: true,
  });

  assert.ok(resolved.has('hyderabad|telangana'));
  assert.equal(resolved.get('hyderabad|telangana').lat, 17.385);
  assert.equal(externalCalls, 1);
  assert.equal(resolved.has(unknown.area_key), false);

  await resolveAreas([unknown], { cache, fetchImpl: mockFetch, allowExternal: true });
  assert.equal(externalCalls, 1);
});

test('buildDemandCapacityReport aggregates School Adoption, Skill Development, and Impact Hiring by area', async () => {
  const mockDb = {
    query: async (sql) => {
      if (sql.includes('FROM beneficiaries')) {
        return {
          rows: [
            { id: 'b1', full_name: 'Asha', address: 'Kukatpally, Hyderabad, Telangana 500072', location: 'Hyderabad', placement_status: 'not_placed', placement_achieved_at: null },
            { id: 'b2', full_name: 'Ravi', address: 'Madhapur, Hyderabad, Telangana 500081', location: 'Hyderabad', placement_status: 'placed', placement_achieved_at: '2026-06-01T00:00:00Z' },
            { id: 'b3', full_name: 'Meera', address: 'Shivaji Nagar, Pune, Maharashtra 411005', location: 'Pune', placement_status: 'not_placed', placement_achieved_at: null },
            { id: 'b4', full_name: 'NoAddr', address: '', location: '', placement_status: 'not_placed', placement_achieved_at: null },
          ],
        };
      }
      if (sql.includes('FROM programs')) {
        return {
          rows: [
            { id: 'p-school', name: 'School Adoption', program_code: 'SCHOOL-1', status: 'active', location: null, capacity: null },
            { id: 'p-skill-pune', name: 'Skill Development Pune', program_code: 'SKILL-PUNE', status: 'active', location: 'Pune, Maharashtra', capacity: 10 },
            { id: 'p-impact-hyd', name: 'Impact Hiring Hyd', program_code: 'IMPACT-HYD', status: 'active', location: 'Hyderabad, Telangana', capacity: 5 },
          ],
        };
      }
      if (sql.includes('FROM enrollments')) {
        return {
          rows: [
            { id: 'e1', beneficiary_id: 'b1', program_id: 'p-school', status: 'active' },
            { id: 'e2', beneficiary_id: 'b2', program_id: 'p-school', status: 'completed' },
            { id: 'e3', beneficiary_id: 'b3', program_id: 'p-school', status: 'active' },
          ],
        };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };

  const report = await buildDemandCapacityReport(mockDb, { cache: new Map(), allowExternal: false });

  assert.equal(report.summary.geocoded_records, 5);
  assert.equal(report.summary.unresolved_addresses, 1);
  assert.equal(report.summary.area_count, 2);
  assert.equal(report.summary.top_underserved_area.area_name, 'Hyderabad, Telangana');
  assert.equal(report.summary.top_underserved_area.capacity_gap, 2);

  const hyd = report.areas.find((a) => a.area_key === 'hyderabad|telangana');
  assert.equal(hyd.school_adoption_demand, 2);
  assert.equal(hyd.skill_dev_capacity, 0);
  assert.equal(hyd.impact_hiring_count, 6);
  assert.equal(hyd.capacity_gap, 2);
  assert.equal(hyd.status, 'Skilling Desert / High Shortfall');

  const pune = report.areas.find((a) => a.area_key === 'pune|maharashtra');
  assert.equal(pune.school_adoption_demand, 1);
  assert.equal(pune.skill_dev_capacity, 10);
  assert.equal(pune.capacity_gap, -9);
  assert.equal(pune.status, 'Surplus Capacity');

  assert.equal(classifyGapStatus(3, 3), 'Balanced');
  assert.equal(classifyGapStatus(4, 2), 'Moderate Shortfall');
});

