const express = require('express');
const cors = require('cors');
const path = require('path');
const pool = require('./db');
const beneficiariesRouter = require('./modules/beneficiaries/beneficiary.routes');
const programsRouter = require('./modules/programs/program.routes');
const eligibilityRouter = require('./modules/eligibility/eligibility.routes');
const reportsRouter = require('./modules/reports/report.routes');
const lifecycleRouter = require('./modules/lifecycle/lifecycle.routes');
const geoRouter = require('./modules/geo/geo.routes');

const app = express();
const apiRouter = express.Router();

app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
}));
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  if (req.body === undefined) {
    req.body = {};
  } else if (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Request body must be a JSON object' });
  }
  return next();
});

apiRouter.get('/health', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
});
apiRouter.use('/beneficiaries', beneficiariesRouter);
apiRouter.use('/programs', programsRouter);
apiRouter.use('/eligibility', eligibilityRouter);
apiRouter.use('/dashboard', reportsRouter);
apiRouter.use('/reports/impact', reportsRouter);
apiRouter.use('/geo', geoRouter);
apiRouter.use('/', lifecycleRouter);

app.use('/api', apiRouter);
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ error: 'Request body must be valid JSON' });
  }
  if (error.status) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error.code === '23505') {
    return res.status(409).json({ error: 'A record with these values already exists' });
  }
  console.error(error);
  return res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
