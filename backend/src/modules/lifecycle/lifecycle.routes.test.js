const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const test = require('node:test');

process.env.DB_USER = process.env.DB_USER || 'test';
process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
process.env.DB_NAME = process.env.DB_NAME || 'test';
process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'test';

const pool = require('../../db');
const router = require('./lifecycle.routes');

async function startTestServer(t, query) {
  const originalQuery = pool.query;
  pool.query = query;

  const app = express();
  app.use(express.json());
  app.use(router);
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    return res.status(error.status || 500).json({ error: error.message });
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    pool.query = originalQuery;
  });

  return `http://127.0.0.1:${server.address().port}`;
}

test('enrollment updates save the end date and clear it when reactivated', async (t) => {
  const enrollmentId = 'c5d01f4c-6327-4a14-8bb5-c20d989c9e8a';
  const updateParameters = [];
  const baseUrl = await startTestServer(t, async (query, parameters) => {
    if (query.includes('SELECT started_on::text')) {
      return {
        rows: [{ started_on: '2026-01-01', ended_on: null, current_date: '2026-12-04' }],
      };
    }
    updateParameters.push(parameters);
    return {
      rows: [{
        id: enrollmentId,
        status: parameters[1],
        started_on: '2026-01-01',
        ended_on: parameters[2],
      }],
    };
  });

  const invalidDate = await fetch(`${baseUrl}/enrollments/${enrollmentId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'completed', ended_on: '2026-02-30' }),
  });
  assert.equal(invalidDate.status, 400);

  const completed = await fetch(`${baseUrl}/enrollments/${enrollmentId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'completed', ended_on: '2026-02-20' }),
  });
  assert.equal(completed.status, 200);
  assert.equal((await completed.json()).ended_on, '2026-02-20');
  assert.deepEqual(updateParameters[0], [enrollmentId, 'completed', '2026-02-20']);

  const reactivated = await fetch(`${baseUrl}/enrollments/${enrollmentId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'active', ended_on: '2026-02-20' }),
  });
  assert.equal(reactivated.status, 200);
  assert.equal((await reactivated.json()).ended_on, null);
  assert.deepEqual(updateParameters[1], [enrollmentId, 'active', null]);
});

test('enrollment allows eligible beneficiaries without a review and blocks not_eligible reviews or unmet prerequisites', async (t) => {
  const beneficiaryIds = {
    eligible: 'ad8ca4f0-c7d6-4c36-a039-d4a3f401f4db',
    noReview: '9f8e7d6c-5b4a-4321-8765-43210fedcba9',
    incomplete: 'a57f48be-e2d9-4da9-b493-a46c346a5f8c',
    notApproved: '676c3567-1ddc-4f3b-9a7a-a7bf0c16a564',
    expiredProgram: 'f420de70-f5a5-4132-907b-53a452535ddf',
  };
  const programId = 'c6583cd0-9f4b-4c18-a089-2f4b7757d0cf';
  const expiredProgramId = '4a5e62c9-4051-4376-9762-8e085183ac49';
  const previousProgramId = '86856a9e-04ce-4224-9b46-c5000435bb86';
  const scenarios = {
    [beneficiaryIds.eligible]: { previousStatus: 'completed', reviewStatus: 'eligible' },
    [beneficiaryIds.noReview]: { previousStatus: 'completed', reviewStatus: null },
    [beneficiaryIds.incomplete]: { previousStatus: 'active', reviewStatus: 'eligible' },
    [beneficiaryIds.notApproved]: { previousStatus: 'completed', reviewStatus: 'not_eligible' },
    [beneficiaryIds.expiredProgram]: { previousStatus: 'completed', reviewStatus: 'eligible' },
  };
  const programs = {
    [programId]: {
      id: programId,
      name: 'Skill Development',
      status: 'active',
      start_date: '2020-01-01',
      end_date: '2099-12-31',
      eligibility_rules: {
        previous_program_id: previousProgramId,
        previous_program_status: 'completed',
      },
    },
    [expiredProgramId]: {
      id: expiredProgramId,
      name: 'Expired Program',
      status: 'active',
      start_date: '2020-01-01',
      end_date: '2020-12-31',
      eligibility_rules: {
        previous_program_id: previousProgramId,
        previous_program_status: 'completed',
      },
    },
  };
  let insertCount = 0;
  const baseUrl = await startTestServer(t, async (query, parameters = []) => {
    if (query.includes('SELECT id FROM beneficiaries')) {
      return { rows: [{ id: parameters[0] }] };
    }
    if (query.includes('SELECT id FROM programs')) {
      return { rows: [{ id: parameters[0] }] };
    }
    if (query.includes('SELECT id, full_name')) {
      return {
        rows: [{
          id: parameters[0],
          full_name: 'Test Beneficiary',
          age: 20,
          highest_qualification: null,
          education_status: null,
          placement_status: null,
          location: null,
          uploaded_documents: [],
        }],
      };
    }
    if (query.includes('SELECT id, name, start_date')) {
      return { rows: [programs[parameters[0]]] };
    }
    if (query.includes('SELECT program_id, status FROM enrollments')) {
      return {
        rows: [{
          program_id: previousProgramId,
          status: scenarios[parameters[0]].previousStatus,
        }],
      };
    }
    if (query.includes('SELECT status FROM eligibility_reviews')) {
      const reviewStatus = scenarios[parameters[0]].reviewStatus;
      return { rows: reviewStatus ? [{ status: reviewStatus }] : [] };
    }
    if (query.includes('INSERT INTO enrollments')) {
      insertCount += 1;
      return {
        rows: [{
          id: '2c66f7fa-3e6e-4e31-bc7f-9f19a601b4a7',
          beneficiary_id: parameters[0],
          program_id: parameters[1],
          status: 'active',
          started_on: '2026-12-04',
          ended_on: null,
        }],
      };
    }
    throw new Error(`Unexpected enrollment query: ${query}`);
  });

  const enroll = (beneficiaryId, selectedProgramId = programId) => fetch(`${baseUrl}/beneficiaries/${beneficiaryId}/enrollments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ program_id: selectedProgramId }),
  });

  const eligibleResponse = await enroll(beneficiaryIds.eligible);
  assert.equal(eligibleResponse.status, 201);

  const noReviewResponse = await enroll(beneficiaryIds.noReview);
  assert.equal(noReviewResponse.status, 201);

  const incompleteResponse = await enroll(beneficiaryIds.incomplete);
  assert.equal(incompleteResponse.status, 409);
  assert.match((await incompleteResponse.json()).error, /marked completed/);

  const notApprovedResponse = await enroll(beneficiaryIds.notApproved);
  assert.equal(notApprovedResponse.status, 409);
  assert.match((await notApprovedResponse.json()).error, /marked not eligible/);

  const expiredResponse = await enroll(beneficiaryIds.expiredProgram, expiredProgramId);
  assert.equal(expiredResponse.status, 409);
  assert.match((await expiredResponse.json()).error, /Program is not currently active/);
  assert.equal(insertCount, 2);
});
