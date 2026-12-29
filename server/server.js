import { createApp } from './app.js';

const app = createApp();
const host = process.env.HOST || '127.0.0.1';
const server = app.listen(Number(process.env.PORT || 3102), host, () => {
  console.log(`Orbit running at http://${host}:${server.address().port}`);
});
function stop() {
  server.close(() => app.locals.db.close());
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
