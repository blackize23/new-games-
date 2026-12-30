/** Private game server for test runners: `node tools/capture/serve.mjs --port 5391 [--built]`. */
import { parseArgs, serve } from './harness.mjs';

const args = parseArgs();
const server = await serve({ port: Number(args.port ?? 5391), built: args.built === true });
console.log(`serving ${server.url}`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { void server.close().then(() => process.exit(0)); });
