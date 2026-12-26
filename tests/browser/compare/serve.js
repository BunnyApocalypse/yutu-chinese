// Serves the app in the current folder for the comparison (run.js), without
// watching the files or reloading the page. In a process of its own, since
// vite.config.js reads the version it serves from the current folder.
//   node serve.js <port> <cache folder>
import { createServer } from 'vite';

const [port, cacheDir] = process.argv.slice(2);
const server = await createServer({
  // Of its own: two servers sharing one would write over each other.
  cacheDir,
  logLevel: 'error',
  server: { host: '127.0.0.1', port: Number(port), strictPort: true, watch: null, hmr: false },
});
await server.listen();
console.log('ready');
