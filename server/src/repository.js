const pg = require('pg');

// Return DATE columns as the raw 'YYYY-MM-DD' string so the server's time zone never shifts them.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

const COLUMNS = 'id, title, date, description, status, created_at, updated_at';

function toTask(row) {
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    description: row.description,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function createRepository(pool) {
  return {
    async list() {
      const { rows } = await pool.query(`SELECT ${COLUMNS} FROM tasks ORDER BY date, created_at, id`);
      return rows.map(toTask);
    },

    async get(id) {
      const { rows } = await pool.query(`SELECT ${COLUMNS} FROM tasks WHERE id = $1`, [id]);
      return rows.length ? toTask(rows[0]) : null;
    },

    async create({ title, date, description, status }) {
      const { rows } = await pool.query(
        `INSERT INTO tasks (title, date, description, status) VALUES ($1, $2, $3, $4)
         RETURNING ${COLUMNS}`,
        [title, date, description, status],
      );
      return toTask(rows[0]);
    },

    async update(id, { title, date, description, status }) {
      const { rows } = await pool.query(
        `UPDATE tasks SET title = $2, date = $3, description = $4, status = $5, updated_at = now()
         WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, title, date, description, status],
      );
      return rows.length ? toTask(rows[0]) : null;
    },

    async remove(id) {
      const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1', [id]);
      return rowCount === 1;
    },
  };
}

module.exports = { createRepository };
