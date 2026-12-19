'use strict';

// `date` is formatted in SQL: the driver would turn it into a local-time Date and could
// shift it by a day.
const COLUMNS = `id, title, to_char(date, 'YYYY-MM-DD') AS date, description, status,
  created_at AS "createdAt"`;

function createRepository(pool) {
  return {
    async create({ title, date, description, status }) {
      const { rows } = await pool.query(
        `INSERT INTO tasks (title, date, description, status)
         VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
        [title, date, description, status]
      );
      return rows[0];
    },

    async list() {
      const { rows } = await pool.query(
        `SELECT ${COLUMNS} FROM tasks ORDER BY tasks.date, tasks.created_at, tasks.id`
      );
      return rows;
    },

    async get(id) {
      const { rows } = await pool.query(`SELECT ${COLUMNS} FROM tasks WHERE id = $1`, [id]);
      return rows[0] ?? null;
    },

    async update(id, { title, date, description, status }) {
      const { rows } = await pool.query(
        `UPDATE tasks SET title = $2, date = $3, description = $4, status = $5
         WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, title, date, description, status]
      );
      return rows[0] ?? null;
    },

    async remove(id) {
      const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1', [id]);
      return rowCount > 0;
    },
  };
}

module.exports = { createRepository };
