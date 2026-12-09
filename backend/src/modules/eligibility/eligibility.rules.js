const ruleFields = new Set([
  'minimum_age',
  'maximum_age',
  'minimum_completion_year',
  'maximum_completion_year',
  'previous_program_id',
  'previous_program_status',
  'required_education',
  'placement_status',
  'eligible_locations',
  'required_documents',
]);

function normalized(value) {
  return String(value || '').trim().toLocaleLowerCase();
}

function hasRule(value) {
  return value !== undefined && value !== null && value !== '';
}

function dateOnly(value) {
  if (!(value instanceof Date)) return String(value).slice(0, 10);
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, '0'),
    String(value.getDate()).padStart(2, '0'),
  ].join('-');
}

function validateEligibilityRules(value) {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    const error = new Error('eligibility_rules must be an object');
    error.status = 400;
    throw error;
  }

  for (const key of Object.keys(value)) {
    if (!ruleFields.has(key)) {
      const error = new Error(`Unknown eligibility rule: ${key}`);
      error.status = 400;
      throw error;
    }
  }

  const rules = {};
  for (const key of ['minimum_age', 'maximum_age']) {
    if (!hasRule(value[key])) continue;
    const age = Number(value[key]);
    if (!Number.isInteger(age) || age < 0 || age > 150) {
      const error = new Error(`${key} must be an integer between 0 and 150`);
      error.status = 400;
      throw error;
    }
    rules[key] = age;
  }
  if (
    rules.minimum_age !== undefined
    && rules.maximum_age !== undefined
    && rules.minimum_age > rules.maximum_age
  ) {
    const error = new Error('minimum_age cannot be greater than maximum_age');
    error.status = 400;
    throw error;
  }
  for (const key of ['minimum_completion_year', 'maximum_completion_year']) {
    if (!hasRule(value[key])) continue;
    const year = Number(value[key]);
    if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear()) {
      const error = new Error(`${key} must be an integer between 1900 and ${new Date().getFullYear()}`);
      error.status = 400;
      throw error;
    }
    rules[key] = year;
  }
  if (
    rules.minimum_completion_year !== undefined
    && rules.maximum_completion_year !== undefined
    && rules.minimum_completion_year > rules.maximum_completion_year
  ) {
    const error = new Error('minimum_completion_year cannot be greater than maximum_completion_year');
    error.status = 400;
    throw error;
  }
  if (hasRule(value.previous_program_id)) {
    if (typeof value.previous_program_id !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.previous_program_id)) {
      const error = new Error('previous_program_id must be a valid UUID');
      error.status = 400;
      throw error;
    }
    rules.previous_program_id = value.previous_program_id.toLowerCase();
  }
  if (hasRule(value.previous_program_status)) {
    if (!['active', 'completed', 'exited'].includes(value.previous_program_status)) {
      const error = new Error('previous_program_status must be active, completed, or exited');
      error.status = 400;
      throw error;
    }
    rules.previous_program_status = value.previous_program_status;
  }
  if (rules.previous_program_status && !rules.previous_program_id) {
    const error = new Error('previous_program_id is required when previous_program_status is set');
    error.status = 400;
    throw error;
  }
  for (const key of ['required_education', 'placement_status']) {
    if (!hasRule(value[key])) continue;
    if (typeof value[key] !== 'string' || value[key].trim().length > 100) {
      const error = new Error(`${key} must be a string of 100 characters or fewer`);
      error.status = 400;
      throw error;
    }
    rules[key] = value[key].trim();
  }
  if (value.eligible_locations !== undefined) {
    if (!Array.isArray(value.eligible_locations) || value.eligible_locations.length > 100) {
      const error = new Error('eligible_locations must be an array of 100 items or fewer');
      error.status = 400;
      throw error;
    }
    rules.eligible_locations = value.eligible_locations.map((location) => {
      if (typeof location !== 'string' || location.trim().length === 0 || location.trim().length > 200) {
        const error = new Error('Each eligible location must be a non-empty string of 200 characters or fewer');
        error.status = 400;
        throw error;
      }
      return location.trim();
    });
  }
  if (value.required_documents !== undefined) {
    if (!Array.isArray(value.required_documents) || value.required_documents.length > 50) {
      const error = new Error('required_documents must be an array of 50 items or fewer');
      error.status = 400;
      throw error;
    }
    rules.required_documents = value.required_documents.map((document) => {
      if (typeof document !== 'string' || document.trim().length === 0 || document.trim().length > 120) {
        const error = new Error('Each required document must be a non-empty string of 120 characters or fewer');
        error.status = 400;
        throw error;
      }
      return document.trim();
    });
  }
  return rules;
}

function evaluateEligibility({ beneficiary, program, enrollments, today = new Date() }) {
  const rules = program.eligibility_rules || {};
  const checks = [];
  const addCheck = (key, label, passed, message, details = {}) => {
    checks.push({ key, label, passed, message, ...details });
  };
  const age = beneficiary.age === null || beneficiary.age === undefined
    ? null
    : Number(beneficiary.age);

  if (hasRule(rules.minimum_age) || hasRule(rules.maximum_age)) {
    const inRange = age !== null
      && (rules.minimum_age === undefined || age >= Number(rules.minimum_age))
      && (rules.maximum_age === undefined || age <= Number(rules.maximum_age));
    const range = [
      rules.minimum_age === undefined ? null : `at least ${rules.minimum_age}`,
      rules.maximum_age === undefined ? null : `at most ${rules.maximum_age}`,
    ].filter(Boolean).join(' and ');
    addCheck('age', 'Age requirement', inRange, inRange
      ? `Age ${age} meets the ${range} requirement.`
      : `Age must be ${range}; beneficiary age is ${age === null ? 'not available' : age}.`);
  }

  if (hasRule(rules.previous_program_id)) {
    const requiredStatus = rules.previous_program_status || 'completed';
    const previousEnrollment = enrollments.find((enrollment) => (
      enrollment.program_id === rules.previous_program_id
      && enrollment.status === requiredStatus
    ));
    addCheck(
      'previous_program',
      'Previous program',
      Boolean(previousEnrollment),
      previousEnrollment
        ? `Required previous program is ${formatStatus(requiredStatus)}.`
        : `Beneficiary must have an enrollment marked ${requiredStatus} in the required program.`,
    );
  }

  if (hasRule(rules.required_education)) {
    const recordedEducation = [
      beneficiary.highest_qualification,
      beneficiary.education_status,
    ].filter(Boolean);
    const passed = recordedEducation.some(
      (education) => normalized(education) === normalized(rules.required_education),
    );
    addCheck(
      'education',
      'Education requirement',
      passed,
      passed
        ? `Education matches ${rules.required_education}.`
        : `Required education is ${rules.required_education}; recorded education is ${recordedEducation.join(', ') || 'not available'}.`,
    );
  }

  if (hasRule(rules.minimum_completion_year) || hasRule(rules.maximum_completion_year)) {
    const completionYear = beneficiary.completion_year === null || beneficiary.completion_year === undefined
      ? null
      : Number(beneficiary.completion_year);
    const passed = completionYear !== null
      && (rules.minimum_completion_year === undefined || completionYear >= Number(rules.minimum_completion_year))
      && (rules.maximum_completion_year === undefined || completionYear <= Number(rules.maximum_completion_year));
    const yearRange = rules.minimum_completion_year !== undefined && rules.maximum_completion_year !== undefined
      ? `between ${rules.minimum_completion_year} and ${rules.maximum_completion_year}`
      : rules.minimum_completion_year !== undefined
        ? `${rules.minimum_completion_year} or later`
        : `up to ${rules.maximum_completion_year}`;
    addCheck(
      'completion_year',
      'Passout year requirement',
      passed,
      passed
        ? `Passout year ${completionYear} meets the ${yearRange} requirement.`
        : `Passout year must be ${yearRange}; recorded passout year is ${completionYear === null ? 'not available' : completionYear}.`,
    );
  }

  if (hasRule(rules.placement_status)) {
    const passed = normalized(beneficiary.placement_status) === normalized(rules.placement_status);
    addCheck(
      'placement_status',
      'Placement status',
      passed,
      passed
        ? `Placement status matches ${rules.placement_status}.`
        : `Required placement status is ${rules.placement_status}; recorded status is ${beneficiary.placement_status || 'not available'}.`,
    );
  }

  if (Array.isArray(rules.eligible_locations) && rules.eligible_locations.length > 0) {
    const passed = rules.eligible_locations.some(
      (location) => normalized(location) === normalized(beneficiary.location),
    );
    addCheck(
      'location',
      'Location requirement',
      passed,
      passed
        ? `Location ${beneficiary.location} is eligible.`
        : `Eligible locations are ${rules.eligible_locations.join(', ')}; beneficiary location is ${beneficiary.location || 'not available'}.`,
    );
  }

  if (Array.isArray(rules.required_documents) && rules.required_documents.length > 0) {
    const uploadedDocuments = new Set(
      (beneficiary.uploaded_documents || []).map((document) => normalized(document)),
    );
    const missingDocuments = rules.required_documents.filter(
      (document) => !uploadedDocuments.has(normalized(document)),
    );
    addCheck(
      'documents',
      'Required documents',
      missingDocuments.length === 0,
      missingDocuments.length === 0
        ? 'All required documents are recorded.'
        : `Missing required documents: ${missingDocuments.join(', ')}.`,
      { missing_documents: missingDocuments },
    );
  }

  const todayDate = dateOnly(today);
  const active = program.status === 'active'
    && (!program.start_date || dateOnly(program.start_date) <= todayDate)
    && (!program.end_date || dateOnly(program.end_date) >= todayDate);
  addCheck(
    'program_active',
    'Program availability',
    active,
    active ? 'Program is currently active.' : 'Program is not currently active.',
  );
  return { eligible: checks.every((check) => check.passed), checks };
}

function formatStatus(status) {
  return status.replace(/_/g, ' ');
}

module.exports = { evaluateEligibility, validateEligibilityRules };
