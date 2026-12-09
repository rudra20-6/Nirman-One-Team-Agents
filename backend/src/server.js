require('dotenv').config();

const app = require('./app');
const pool = require('./db');
const completeExpiredEnrollments = require('./modules/lifecycle/enrollment-expiry');
const port = Number(process.env.PORT) || 4000;

const runExpirationSweep = async () => {
  const completedCount = await completeExpiredEnrollments();
  if (completedCount > 0) {
    console.info(`Marked ${completedCount} expired program enrollment(s) as completed`);
  }
};

const server = app.listen(port, () => {
  console.log(`Beneficiary API listening on port ${port}`);
});

const expirationInterval = setInterval(() => {
  runExpirationSweep().catch((error) => {
    console.error('Failed to complete expired program enrollments:', error);
  });
}, 60 * 1000);
expirationInterval.unref();
runExpirationSweep().catch((error) => {
  console.error('Failed to complete expired program enrollments:', error);
});

async function shutdown(signal) {
  console.log(`${signal} received; shutting down`);
  clearInterval(expirationInterval);
  server.close(async (error) => {
    if (error) {
      console.error('HTTP server shutdown failed:', error);
      process.exitCode = 1;
    }
    try {
      await pool.end();
    } catch (poolError) {
      console.error('PostgreSQL pool shutdown failed:', poolError);
      process.exitCode = 1;
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
