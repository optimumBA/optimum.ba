import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const INPUT_DIRS = ['content', 'data', 'assets', 'src', 'lib', 'functions', 'scripts', 'static'];
const DIR_MTIME_SKIP = new Set(['scripts', 'static']);
const INPUT_FILES = ['package.json', 'agent-site.json', 'astro.config.mjs'];
const SKIP_NAMES = new Set(['__pycache__', '.DS_Store']);
const SKIP_REL_PATHS = new Set(['static/css/app.css']);

function newestMtimeInDir(rootDir, dirPath, includeDirMtime) {
  let newest = 0;
  if (!fs.existsSync(dirPath)) return newest;
  if (includeDirMtime) {
    newest = fs.statSync(dirPath).mtimeMs;
  }
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (SKIP_NAMES.has(entry.name)) continue;
    const full = path.join(dirPath, entry.name);
    const rel = path.relative(rootDir, full).replace(/\\/g, '/');
    if (SKIP_REL_PATHS.has(rel)) continue;
    if (entry.isDirectory()) {
      const sub = newestMtimeInDir(rootDir, full, includeDirMtime);
      if (sub > newest) newest = sub;
    } else if (entry.isFile()) {
      const mtime = fs.statSync(full).mtimeMs;
      if (mtime > newest) newest = mtime;
    }
  }
  return newest;
}

function needsBuild(rootDir) {
  const indexPath = path.join(rootDir, 'dist', 'index.html');
  const routesPath = path.join(rootDir, 'dist', '_routes.json');
  if (!fs.existsSync(indexPath) || !fs.existsSync(routesPath)) return true;
  const routesMtime = fs.statSync(routesPath).mtimeMs;
  for (const file of INPUT_FILES) {
    const full = path.join(rootDir, file);
    if (fs.existsSync(full) && fs.statSync(full).mtimeMs > routesMtime) return true;
  }
  for (const dir of INPUT_DIRS) {
    if (newestMtimeInDir(rootDir, path.join(rootDir, dir), !DIR_MTIME_SKIP.has(dir)) > routesMtime) return true;
  }
  return false;
}

export function ensureBuild(rootDir = process.cwd()) {
  const indexPath = path.join(rootDir, 'dist', 'index.html');
  const routesPath = path.join(rootDir, 'dist', '_routes.json');
  if (!needsBuild(rootDir)) return { rebuilt: false };
  fs.rmSync(path.join(rootDir, 'dist'), { recursive: true, force: true });
  execFileSync('npm', ['run', 'build'], {
    cwd: rootDir,
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
    stdio: 'inherit',
  });
  if (!fs.existsSync(indexPath) || !fs.existsSync(routesPath)) {
    throw new Error('Build completed without producing dist/index.html and dist/_routes.json');
  }
  return { rebuilt: true };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  ensureBuild(process.cwd());
}
