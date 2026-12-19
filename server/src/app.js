'use strict';

const path = require('node:path');
const express = require('express');
const { validateTask } = require('./validation');

const SERVER_ROOT = path.join(__dirname, '..');
const WEB_ROOT = path.join(SERVER_ROOT, '..');
const SWAGGER_UI_ROOT = path.dirname(require.resolve('swagger-ui-dist/package.json'));
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function sendError(res, status, message) {
  res.status(status).json({ errors: [{ message }] });
}

function createTasksRouter(repository) {
  const router = express.Router();

  router.param('id', (req, res, next, id) => {
    req.hasValidId = UUID.test(id);
    next();
  });

  router.post('/', async (req, res) => {
    const { task, errors } = validateTask(req.body, { defaultStatus: 'Pending' });
    if (errors.length) return res.status(400).json({ errors });

    const created = await repository.create(task);
    res.status(201).location(`/api/tasks/${created.id}`).json(created);
  });

  router.get('/', async (req, res) => {
    res.json(await repository.list());
  });

  router.get('/:id', async (req, res) => {
    const task = req.hasValidId && (await repository.get(req.params.id));
    if (!task) return sendError(res, 404, 'Task not found');
    res.json(task);
  });

  router.put('/:id', async (req, res) => {
    const { task, errors } = validateTask(req.body);
    if (errors.length) return res.status(400).json({ errors });

    const updated = req.hasValidId && (await repository.update(req.params.id, task));
    if (!updated) return sendError(res, 404, 'Task not found');
    res.json(updated);
  });

  router.delete('/:id', async (req, res) => {
    const removed = req.hasValidId && (await repository.remove(req.params.id));
    if (!removed) return sendError(res, 404, 'Task not found');
    res.status(204).end();
  });

  return router;
}

// The OpenAPI document and a page showing it; only the files the page needs are served.
function addDocumentation(app) {
  const serve = (address, root, file) => app.get(address, (req, res) => res.sendFile(file, { root }));
  serve('/api/openapi.json', SERVER_ROOT, 'openapi.json');
  serve('/api/docs', path.join(SERVER_ROOT, 'docs'), 'index.html');
  serve('/api/docs/assets/docs.js', path.join(SERVER_ROOT, 'docs'), 'docs.js');
  serve('/api/docs/assets/swagger-ui.css', SWAGGER_UI_ROOT, 'swagger-ui.css');
  serve('/api/docs/assets/swagger-ui-bundle.js', SWAGGER_UI_ROOT, 'swagger-ui-bundle.js');
}

// Express recognises error handlers by their four parameters.
function handleError(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') return sendError(res, 400, 'Request body must be valid JSON');
  if (err.type === 'entity.too.large') return sendError(res, 413, 'Request body is too large');
  if (err.status >= 400 && err.status < 500) return sendError(res, err.status, 'Bad request');

  console.error(err);
  sendError(res, 500, 'Internal server error');
}

function createApp(repository) {
  const app = express();
  app.disable('x-powered-by');

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  // strict: false lets validation report JSON that is not an object with its own message.
  app.use('/api', express.json({ limit: '100kb', strict: false }));
  app.use('/api/tasks', createTasksRouter(repository));
  addDocumentation(app);

  // Only the web app's own files are public, never the rest of the repository.
  app.get(['/', '/index.html'], (req, res) => res.sendFile('index.html', { root: WEB_ROOT }));
  app.use('/css', express.static(path.join(WEB_ROOT, 'css')));
  app.use('/js', express.static(path.join(WEB_ROOT, 'js')));

  app.use((req, res) => sendError(res, 404, 'Not found'));
  app.use(handleError);
  return app;
}

module.exports = { createApp };
