const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { loadEnvConfig } = require('@next/env');

const root = path.resolve(__dirname, '..');
const host = '127.0.0.1';
const ports = [3000, 3003, 3004];
const workbenchUrl = port => `http://${host}:${port}/dashboard`;
const logDir = path.join(process.env.LOCALAPPDATA, 'YinghuoCareer');
fs.mkdirSync(logDir, { recursive: true });
process.chdir(root);
loadEnvConfig(root);

async function ready(port) {
  try {
    const response = await fetch(workbenchUrl(port), { signal: AbortSignal.timeout(3000) });
    return response.ok && /萤火职航|Firefly Career/.test(await response.text());
  } catch {
    return false;
  }
}

function run(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: root, env: process.env, windowsHide: true, encoding: 'utf8',
  });
  fs.appendFileSync(path.join(logDir, 'launcher.log'), (result.stdout || '') + (result.stderr || ''));
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('启动准备失败，请查看 ' + logDir);
}

function portInUse(port) {
  return new Promise(resolve => {
    const connection = net.connect({ host, port });
    function done(inUse) {
      connection.destroy();
      resolve(inUse);
    }
    connection.once('connect', () => done(true));
    connection.once('error', () => done(false));
    connection.setTimeout(1000, () => done(false));
  });
}

async function waitForWorkbench(port, timeout, server) {
  const deadline = Date.now() + timeout;
  do {
    if (await ready(port)) return true;
    if (server && (server.exitCode !== null || server.signalCode)) break;
    await new Promise(resolve => setTimeout(resolve, 500));
  } while (Date.now() < deadline);
  return false;
}

function startWorkbench(port) {
  const output = fs.openSync(path.join(logDir, 'server.log'), 'a');
  try {
    const server = spawn(process.execPath, [
      'node_modules/next/dist/bin/next', 'start', '--hostname', host, '--port', String(port),
    ], {
      cwd: root, env: process.env, detached: true, windowsHide: true,
      stdio: ['ignore', output, output],
    });
    server.on('error', error => fs.appendFileSync(path.join(logDir, 'launcher.log'), String(error) + '\n'));
    server.unref();
    return server;
  } finally {
    fs.closeSync(output);
  }
}

async function findWorkbench() {
  const existing = await Promise.all(ports.map(port => ready(port)));
  const activePort = ports.find((port, index) => existing[index]);
  if (activePort !== undefined) return activePort;

  let prepared = false;
  for (const port of ports) {
    if (await portInUse(port)) {
      if (await waitForWorkbench(port, 6500)) return port;
      continue;
    }
    if (!prepared) {
      run(['scripts/migrate.mjs']);
      if (!fs.existsSync(path.join(root, '.next', 'BUILD_ID'))) {
        run(['node_modules/next/dist/bin/next', 'build']);
      }
      prepared = true;
    }
    const server = startWorkbench(port);
    if (await waitForWorkbench(port, 45000, server)) return port;
    if (await portInUse(port) && await waitForWorkbench(port, 6500)) return port;
  }
  throw new Error('本地服务未能启动，请查看 ' + path.join(logDir, 'server.log'));
}

async function main() {
  const url = workbenchUrl(await findWorkbench());
  const opened = spawnSync('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
    windowsHide: true, timeout: 10000,
  });
  if (opened.error) throw opened.error;
  if (opened.status !== 0) throw new Error('无法通过默认浏览器打开 ' + url);
  fs.appendFileSync(path.join(logDir, 'launcher.log'), new Date().toISOString() + ' Opened ' + url + '\n');
}

main().catch(error => {
  fs.appendFileSync(path.join(logDir, 'launcher.log'), new Date().toISOString() + ' ' + String(error) + '\n');
  process.exitCode = 1;
});
