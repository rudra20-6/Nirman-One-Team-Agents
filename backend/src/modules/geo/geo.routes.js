const express = require('express');
const pool = require('../../db');
const { parseAddress } = require('./address-parser');
const { resolveAreas } = require('./geocoder');

const router = express.Router();

const PLACED_STATUSES = new Set([
  'placed',
  'successfully placed',
  'successfully_placed',
  'employed',
  'hired',
]);

function classifyProgram(program) {
  const name = String(program?.name || '').toLowerCase();
  const code = String(program?.program_code || '').toLowerCase();
  if ((name.includes('school') && name.includes('adoption')) || code.includes('school')) {
    return 'school_adoption';
  }
  if ((name.includes('skill') && name.includes('dev')) || code.includes('skill')) {
    return 'skill_development';
  }
  if ((name.includes('impact') && name.includes('hiring')) || code.includes('impact')) {
    return 'impact_hiring';
  }
  return null;
}

function classifyGapStatus(demand, capacity) {
  const gap = demand - capacity;
  if ((demand > 0 && capacity === 0) || gap >= 5) {
    return 'Skilling Desert / High Shortfall';
  }
  if (gap > 0) {
    return 'Moderate Shortfall';
  }
  if (gap === 0) {
    return 'Balanced';
  }
  return 'Surplus Capacity';
}

function isPlaced(beneficiary) {
  if (beneficiary?.placement_achieved_at) return true;
  const status = String(beneficiary?.placement_status || '').trim().toLowerCase();
  return PLACED_STATUSES.has(status);
}

async function buildDemandCapacityReport(db = pool, geocoderOptions = {}) {
  const [beneficiariesResult, programsResult, enrollmentsResult] = await Promise.all([
    db.query(
      `SELECT id, full_name, address, location, education_status, placement_status, placement_achieved_at
       FROM beneficiaries`,
    ),
    db.query(
      `SELECT id, name, program_code, status, location, capacity
       FROM programs`,
    ),
    db.query(
      `SELECT e.id, e.beneficiary_id, e.program_id, e.status
       FROM enrollments e`,
    ),
  ]);

  const beneficiaries = beneficiariesResult.rows;
  const programs = programsResult.rows;
  const enrollments = enrollmentsResult.rows;

  const programById = new Map(programs.map((p) => [p.id, p]));
  const parsedBeneficiaryAreas = new Map();
  const parsedProgramAreas = new Map();
  const unresolvedList = [];

  for (const b of beneficiaries) {
    const parsed = parseAddress(b.address, b.location);
    if (parsed) {
      parsedBeneficiaryAreas.set(b.id, parsed);
    } else {
      unresolvedList.push({
        type: 'beneficiary',
        id: b.id,
        label: b.full_name,
        raw_address: b.address || b.location || null,
      });
    }
  }

  for (const p of programs) {
    const dataset = classifyProgram(p);
    if (!dataset) continue;
    if (p.location && String(p.location).trim()) {
      const parsed = parseAddress(p.location, null);
      if (parsed) {
        parsedProgramAreas.set(p.id, parsed);
      } else {
        unresolvedList.push({
          type: 'program',
          id: p.id,
          label: p.name,
          raw_address: p.location,
        });
      }
    }
  }

  const allParsed = [
    ...parsedBeneficiaryAreas.values(),
    ...parsedProgramAreas.values(),
  ];
  const coordinatesByKey = await resolveAreas(allParsed, geocoderOptions);

  let unresolvedCount = unresolvedList.length;
  const areaBuckets = new Map();

  function getBucket(parsed) {
    const coords = coordinatesByKey.get(parsed.area_key);
    if (!coords) return null;
    if (!areaBuckets.has(parsed.area_key)) {
      areaBuckets.set(parsed.area_key, {
        area_key: parsed.area_key,
        area_name: parsed.area_name,
        lat: coords.lat,
        lng: coords.lng,
        geocode_source: coords.source,
        school_adoption_demand: 0,
        skill_dev_capacity: 0,
        impact_hiring_count: 0,
        record_count: 0,
        sample_addresses: new Set(),
        _impactBeneficiaries: new Set(),
        _demandBeneficiaries: new Set(),
      });
    }
    return areaBuckets.get(parsed.area_key);
  }

  let geocodedRecords = 0;

  for (const p of programs) {
    const dataset = classifyProgram(p);
    if (!dataset) continue;
    const parsed = parsedProgramAreas.get(p.id);
    if (!parsed) continue;
    const bucket = getBucket(parsed);
    if (!bucket) {
      unresolvedCount += 1;
      continue;
    }
    geocodedRecords += 1;
    bucket.record_count += 1;
    bucket.sample_addresses.add(parsed.raw);
    const units = Number(p.capacity) > 0 ? Number(p.capacity) : 1;
    if (dataset === 'skill_development') {
      bucket.skill_dev_capacity += units;
    } else if (dataset === 'impact_hiring') {
      bucket.impact_hiring_count += units;
    }
  }

  for (const e of enrollments) {
    const program = programById.get(e.program_id);
    const dataset = classifyProgram(program);
    if (!dataset) continue;

    const parsed = parsedBeneficiaryAreas.get(e.beneficiary_id);
    if (!parsed) continue;
    const bucket = getBucket(parsed);
    if (!bucket) continue;

    if (dataset === 'school_adoption' && !bucket._demandBeneficiaries.has(e.beneficiary_id)) {
      bucket._demandBeneficiaries.add(e.beneficiary_id);
      bucket.school_adoption_demand += 1;
    } else if (dataset === 'skill_development' && !parsedProgramAreas.has(program.id)) {
      bucket.skill_dev_capacity += 1;
    } else if (dataset === 'impact_hiring' && !bucket._impactBeneficiaries.has(e.beneficiary_id)) {
      bucket._impactBeneficiaries.add(e.beneficiary_id);
      bucket.impact_hiring_count += 1;
    }
  }

  for (const b of beneficiaries) {
    const parsed = parsedBeneficiaryAreas.get(b.id);
    if (!parsed) continue;
    const bucket = getBucket(parsed);
    if (!bucket) {
      unresolvedCount += 1;
      unresolvedList.push({
        type: 'beneficiary',
        id: b.id,
        label: b.full_name,
        raw_address: parsed.raw,
      });
      continue;
    }
    geocodedRecords += 1;
    bucket.record_count += 1;
    bucket.sample_addresses.add(parsed.raw);

    if (isPlaced(b) && !bucket._impactBeneficiaries.has(b.id)) {
      bucket._impactBeneficiaries.add(b.id);
      bucket.impact_hiring_count += 1;
    }
  }

  const areas = Array.from(areaBuckets.values())
    .filter((a) => a.school_adoption_demand > 0 || a.skill_dev_capacity > 0 || a.impact_hiring_count > 0 || a.record_count > 0)
    .map((a) => {
      const capacityGap = a.school_adoption_demand - a.skill_dev_capacity;
      return {
        area_key: a.area_key,
        area_name: a.area_name,
        lat: a.lat,
        lng: a.lng,
        geocode_source: a.geocode_source,
        school_adoption_demand: a.school_adoption_demand,
        skill_dev_capacity: a.skill_dev_capacity,
        impact_hiring_count: a.impact_hiring_count,
        capacity_gap: capacityGap,
        status: classifyGapStatus(a.school_adoption_demand, a.skill_dev_capacity),
        record_count: a.record_count,
        sample_addresses: Array.from(a.sample_addresses).slice(0, 3),
      };
    })
    .sort((a, b) => b.capacity_gap - a.capacity_gap || b.school_adoption_demand - a.school_adoption_demand);

  const topUnderserved = areas.find((a) => a.capacity_gap > 0) || null;

  return {
    summary: {
      total_records: beneficiaries.length + parsedProgramAreas.size,
      geocoded_records: geocodedRecords,
      unresolved_addresses: unresolvedCount,
      area_count: areas.length,
      top_underserved_area: topUnderserved
        ? {
            area_name: topUnderserved.area_name,
            capacity_gap: topUnderserved.capacity_gap,
            school_adoption_demand: topUnderserved.school_adoption_demand,
            skill_dev_capacity: topUnderserved.skill_dev_capacity,
          }
        : null,
    },
    areas,
    unresolved: unresolvedList.slice(0, 25),
  };
}

router.get('/demand-capacity', async (req, res) => {
  const report = await buildDemandCapacityReport(pool);
  res.json(report);
});

module.exports = router;
module.exports.buildDemandCapacityReport = buildDemandCapacityReport;
module.exports.classifyProgram = classifyProgram;
module.exports.classifyGapStatus = classifyGapStatus;

