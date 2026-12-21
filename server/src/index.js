const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { createApp } = require('./app');
const { createRepository } = require('./repository');

const PORT = Number(process.env.PORT) || 8000;
const HOST = process.env.HOST || '0.0.0.0';
const DATABASE_URL =
  process.env.DATABASE_URL || 'postgres://taskmanager:taskmanager@localhost:5432/taskmanager';

async function main() {
  const pool = new Pool({ connectionString: DATABASE_URL });
  try {
    await pool.query(fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8'));
  } catch (err) {
    console.error(`Could not prepare the database (${err.message || err.code}). Is PostgreSQL running?`);
    await pool.end().catch(() => {});
    process.exit(1);
  }

  const app = createApp({ repository: createRepository(pool) });
  const server = app.listen(PORT, HOST, () => {
    console.log(`Task Manager listening on http://${HOST}:${PORT}`);
  });

  function shutdown() {
    server.close(() => pool.end().then(() => process.exit(0)));
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
