-- Runs at every server start, so every statement must be safe to repeat.
CREATE TABLE IF NOT EXISTS tasks (
  id          uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  title       varchar(100)  NOT NULL CHECK (title <> ''),
  date        date          NOT NULL,
  description varchar(1000) NOT NULL DEFAULT '',
  status      text          NOT NULL DEFAULT 'Pending'
              CHECK (status IN ('Pending', 'In Progress', 'Done')),
  created_at  timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tasks_date_created_at_idx ON tasks (date, created_at);
