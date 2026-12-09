const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateEligibility, validateEligibilityRules } = require('./eligibility.rules');

const program = {
  id: 'target',
  status: 'active',
  eligibility_rules: {
    minimum_age: 18,
    previous_program_id: 'school',
    required_education: 'Class 12 completed',
    placement_status: 'not_placed',
  },
};

const beneficiary = {
  age: 20,
  highest_qualification: 'Class 12',
  education_status: 'Class 12 completed',
  placement_status: 'not_placed',
};

test('eligibility passes when age, prior program, education, and placement rules match', () => {
  const result = evaluateEligibility({
    beneficiary,
    program,
    enrollments: [{ program_id: 'school', status: 'completed' }],
    today: new Date('2026-12-03T00:00:00.000Z'),
  });

  assert.equal(result.eligible, true);
  assert.ok(result.checks.every((check) => check.passed));
});

test('eligibility fails with explicit reasons when required beneficiary data is missing', () => {
  const result = evaluateEligibility({
    beneficiary: { ...beneficiary, age: null, placement_status: null },
    program,
    enrollments: [],
    today: new Date('2026-12-03T00:00:00.000Z'),
  });

  assert.equal(result.eligible, false);
  assert.deepEqual(
    result.checks.filter((check) => !check.passed).map((check) => check.key),
    ['age', 'previous_program', 'placement_status'],
  );
});

test('rule validation rejects inverted age ranges and unknown criteria', () => {
  assert.throws(() => validateEligibilityRules({ minimum_age: 25, maximum_age: 18 }), {
    message: 'minimum_age cannot be greater than maximum_age',
  });
  assert.throws(() => validateEligibilityRules({ arbitrary_rule: true }), {
    message: 'Unknown eligibility rule: arbitrary_rule',
  });
  assert.throws(() => validateEligibilityRules({ previous_program_status: 'completed' }), {
    message: 'previous_program_id is required when previous_program_status is set',
  });
});

test('required document checks report missing names and pass when all are recorded', () => {
  const documentProgram = {
    ...program,
    eligibility_rules: { required_documents: ['Income proof', 'ID proof'] },
  };
  const missing = evaluateEligibility({
    beneficiary: { ...beneficiary, uploaded_documents: ['ID proof'] },
    program: documentProgram,
    enrollments: [{ program_id: 'school', status: 'completed' }],
    today: new Date('2026-12-03T00:00:00.000Z'),
  });
  const documentCheck = missing.checks.find((check) => check.key === 'documents');
  assert.equal(documentCheck.passed, false);
  assert.deepEqual(documentCheck.missing_documents, ['Income proof']);

  const complete = evaluateEligibility({
    beneficiary: { ...beneficiary, uploaded_documents: ['ID PROOF', 'income proof'] },
    program: documentProgram,
    enrollments: [{ program_id: 'school', status: 'completed' }],
    today: new Date('2026-12-03T00:00:00.000Z'),
  });
  assert.equal(complete.checks.find((check) => check.key === 'documents').passed, true);
});

test('passout year eligibility accepts the configured inclusive range', () => {
  const yearProgram = {
    ...program,
    eligibility_rules: { minimum_completion_year: 2024, maximum_completion_year: 2026 },
  };
  for (const completionYear of [2024, 2026]) {
    const result = evaluateEligibility({
      beneficiary: { ...beneficiary, completion_year: completionYear },
      program: yearProgram,
      enrollments: [],
      today: new Date('2026-12-03T00:00:00.000Z'),
    });
    assert.equal(result.checks.find((check) => check.key === 'completion_year').passed, true);
  }

  const outOfRange = evaluateEligibility({
    beneficiary: { ...beneficiary, completion_year: 2023 },
    program: yearProgram,
    enrollments: [],
    today: new Date('2026-12-03T00:00:00.000Z'),
  });
  assert.equal(outOfRange.checks.find((check) => check.key === 'completion_year').passed, false);
  assert.throws(() => validateEligibilityRules({ minimum_completion_year: 2026, maximum_completion_year: 2024 }), {
    message: 'minimum_completion_year cannot be greater than maximum_completion_year',
  });
});

test('location eligibility is case-insensitive and reports an ineligible locality', () => {
  const locationProgram = {
    ...program,
    eligibility_rules: { eligible_locations: ['Pune', 'Mumbai'] },
  };
  const passed = evaluateEligibility({
    beneficiary: { ...beneficiary, location: 'pune' },
    program: locationProgram,
    enrollments: [],
    today: new Date('2026-12-03T00:00:00.000Z'),
  });
  assert.equal(passed.checks.find((check) => check.key === 'location').passed, true);

  const failed = evaluateEligibility({
    beneficiary: { ...beneficiary, location: 'Nagpur' },
    program: locationProgram,
    enrollments: [],
    today: new Date('2026-12-03T00:00:00.000Z'),
  });
  assert.equal(failed.checks.find((check) => check.key === 'location').passed, false);
});

test('program date values returned as Date objects use their local calendar date', () => {
  const result = evaluateEligibility({
    beneficiary,
    program: {
      id: 'target',
      status: 'active',
      start_date: new Date(2026, 0, 1),
      end_date: new Date(2026, 11, 31),
      eligibility_rules: {},
    },
    enrollments: [],
    today: new Date(2026, 11, 3),
  });

  assert.equal(result.checks.find((check) => check.key === 'program_active').passed, true);
});
