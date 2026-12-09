const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const test = require('node:test');

process.env.DB_USER = process.env.DB_USER || 'test';
process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
process.env.DB_NAME = process.env.DB_NAME || 'test';
process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'test';

const pool = require('../../db');
const router = require('./program.routes');

test('updating program dates immediately completes its expired enrollments', async (t) => {
  const programId = 'c6583cd0-9f4b-4c18-a089-2f4b7757d0cf';
  const expiryProgramIds = [];
  const originalQuery = pool.query;
  pool.query = async (query, parameters = []) => {
    if (query.includes('SELECT id, start_date, end_date FROM programs')) {
      return {
        rows: [{ id: programId, start_date: '2019-01-01', end_date: '2026-12-31' }],
      };
    }
    if (query.includes('UPDATE programs')) {
      return {
        rows: [{
          id: programId,
          name: 'Skill Development',
          start_date: parameters[6],
          end_date: parameters[8],
        }],
      };
    }
    if (query.includes('UPDATE enrollments e')) {
      expiryProgramIds.push(parameters[0]);
      return { rowCount: 1, rows: [] };
    }
    throw new Error(`Unexpected query: ${query}`);
  };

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

  const response = await fetch(`http://127.0.0.1:${server.address().port}/${programId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ end_date: '2020-12-03' }),
  });

  assert.equal(response.status, 200);
  assert.equal((await response.json()).end_date, '2020-12-03');
  assert.deepEqual(expiryProgramIds, [programId]);
});
