import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const production = process.argv.includes('--production');
const server = spawn(process.execPath, production ? ['dist/server.js'] : ['--import', 'tsx', 'src/server.ts'], {
  cwd: fileURLToPath(new URL('../apps/api/', import.meta.url)),
  env: { ...process.env, NODE_ENV: production ? 'production' : 'development' },
  stdio: 'inherit',
});
server.on('exit', code => { process.exitCode = code ?? 1; });
