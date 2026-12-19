'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { createApp } = require('./app');
const { createRepository } = require('./tasks.repository');

const SCHEMA_FILE = path.join(__dirname, '..', 'schema.sql');

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function main() {
  const { DATABASE_URL, PORT = '3000', HOST = '127.0.0.1' } = process.env;
  if (!DATABASE_URL) fail('DATABASE_URL is required, e.g. postgres://user:password@localhost:5432/taskmanager');

  const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5000 });
  // Without a handler, an idle connection dropped by the database would crash the server.
  pool.on('error', (err) => console.error('Idle database connection failed:', err.message));

  try {
    await pool.query(fs.readFileSync(SCHEMA_FILE, 'utf8'));
  } catch (err) {
    fail(`Could not prepare the database: ${err.message || err.code}`);
  }

  const server = createApp(createRepository(pool)).listen(Number(PORT), HOST, (err) => {
    if (err) fail(`Could not listen on ${HOST}:${PORT}: ${err.message}`);
    console.log(`Task Manager is running at http://${HOST}:${PORT}`);
  });

  let stopping = false;
  function shutDown() {
    if (stopping) return;
    stopping = true;
    server.close(() => pool.end().finally(() => process.exit(0)));
  }
  process.on('SIGINT', shutDown);
  process.on('SIGTERM', shutDown);
}

main();
