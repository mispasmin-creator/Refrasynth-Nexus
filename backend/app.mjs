import express from 'express';

export function createBackend(handleRequest) {
  const app = express();
  app.disable('x-powered-by');
  app.use(handleRequest);
  return app;
}
