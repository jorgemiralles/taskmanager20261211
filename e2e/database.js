// The PostgreSQL database used by the tests, shared by playwright.config.js and the steps.
const DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgres://taskmanager:taskmanager@localhost:5432/taskmanager_test';

// Tests empty the tasks table, so never let them near a database that is not for testing.
if (!new URL(DATABASE_URL).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must name a database ending in "_test"');
}

module.exports = { DATABASE_URL };
