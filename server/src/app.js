const path = require('node:path');
const express = require('express');
const { validateTask } = require('./validation');

const ROOT = path.resolve(__dirname, '..', '..');
const OPENAPI_FILE = path.join(__dirname, '..', 'openapi.json');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errorBody(message, field) {
  return { errors: [field ? { field, message } : { message }] };
}

function sendNotFound(res) {
  res.status(404).json(errorBody('Task not found'));
}

// Rejects a missing, non-JSON or non-object body; returns the validation result otherwise.
function readTask(req, res) {
  const body = req.body;
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json(errorBody('Request body must be a JSON object'));
    return null;
  }
  const result = validateTask(body);
  if (result.errors.length) {
    res.status(400).json({ errors: result.errors });
    return null;
  }
  return result.value;
}

function createApiRouter(repository) {
  const api = express.Router();
  api.use(express.json({ limit: '100kb' }));

  api.get('/tasks', async (req, res) => {
    res.json(await repository.list());
  });

  api.post('/tasks', async (req, res) => {
    const value = readTask(req, res);
    if (!value) return;
    const task = await repository.create(value);
    res.status(201).location(`${req.baseUrl}/tasks/${task.id}`).json(task);
  });

  api.get('/tasks/:id', async (req, res) => {
    const task = UUID.test(req.params.id) ? await repository.get(req.params.id) : null;
    if (!task) return sendNotFound(res);
    res.json(task);
  });

  // Validation runs before the existence check, so an invalid body always gets 400.
  api.put('/tasks/:id', async (req, res) => {
    const value = readTask(req, res);
    if (!value) return;
    const task = UUID.test(req.params.id) ? await repository.update(req.params.id, value) : null;
    if (!task) return sendNotFound(res);
    res.json(task);
  });

  api.delete('/tasks/:id', async (req, res) => {
    const removed = UUID.test(req.params.id) && (await repository.remove(req.params.id));
    if (!removed) return sendNotFound(res);
    res.status(204).end();
  });

  api.use((req, res) => {
    res.status(404).json(errorBody('Not found'));
  });

  // Express needs all four parameters to treat this as an error handler.
  // eslint-disable-next-line no-unused-vars
  api.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json(errorBody('Request body must be a JSON object'));
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json(errorBody('Request body is too large'));
    }
    console.error(err);
    res.status(500).json(errorBody('Internal server error'));
  });

  return api;
}

function createApp({ repository }) {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/openapi.json', (req, res) => {
    res.sendFile(OPENAPI_FILE);
  });
  app.use('/api', createApiRouter(repository));

  // Only the web app's own files are public; the rest of the repository is never served.
  const sendIndex = (req, res) => res.sendFile(path.join(ROOT, 'index.html'));
  app.get('/', sendIndex);
  app.get('/index.html', sendIndex);
  app.use('/css', express.static(path.join(ROOT, 'css'), { index: false }));
  app.use('/js', express.static(path.join(ROOT, 'js'), { index: false }));

  app.use((req, res) => {
    res.status(404).type('text/plain').send('Not found');
  });

  return app;
}

module.exports = { createApp };
