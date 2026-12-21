// Test-only access to the server's PostgreSQL database (same default URL as server/src/index.js).
const { Pool } = require('pg');

const DATABASE_URL =
  process.env.DATABASE_URL || 'postgres://taskmanager:taskmanager@localhost:5432/taskmanager';

function createPool() {
  return new Pool({ connectionString: DATABASE_URL, max: 1 });
}

module.exports = { createPool };
