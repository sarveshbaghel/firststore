import { spawn } from 'child_process';

const mode = process.argv[2] || 'core';

const services =
  mode === 'all'
    ? [
        { name: 'API', workspace: '@firststore/api', color: '\x1b[36m' },
        { name: 'ADMIN', workspace: '@firststore/admin', color: '\x1b[32m' },
        { name: 'CUSTOMER', workspace: '@firststore/customer', color: '\x1b[33m' },
        { name: 'PARTNER', workspace: '@firststore/partner', color: '\x1b[35m' },
        { name: 'RIDER', workspace: '@firststore/rider', color: '\x1b[34m' },
      ]
    : [
        { name: 'API', workspace: '@firststore/api', color: '\x1b[36m' },
        { name: 'ADMIN', workspace: '@firststore/admin', color: '\x1b[32m' },
        { name: 'CUSTOMER', workspace: '@firststore/customer', color: '\x1b[33m' },
      ];

const reset = '\x1b[0m';
const children = [];

function prefixStream(stream, label, color) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      console.log(`${color}[${label}]${reset} ${line}`);
    }
  });
}

for (const svc of services) {
  const child = spawn('npm', ['--workspace=' + svc.workspace, 'run', 'dev'], {
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  prefixStream(child.stdout, svc.name, svc.color);
  prefixStream(child.stderr, svc.name, svc.color);
  children.push(child);
}

function shutdown() {
  for (const child of children) {
    child.kill();
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
