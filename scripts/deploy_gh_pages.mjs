import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DIST_GIT_DIR = path.join(DIST_DIR, '.git');

function runGit(args, cwd = ROOT_DIR) {
  return execFileSync('git', args, {
    cwd,
    stdio: 'inherit',
  });
}

function runNpm(args, cwd = ROOT_DIR) {
  return execFileSync('npm', args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

function runCaptureGit(args, cwd = ROOT_DIR) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf-8',
  }).trim();
}

function main() {
  const remoteUrl = runCaptureGit(['remote', 'get-url', 'origin']);
  if (!remoteUrl) {
    throw new Error('Không tìm thấy remote "origin". Hãy cấu hình remote GitHub trước.');
  }

  console.log('1. Building production bundle for GitHub Pages (/teyvat-resonance/)...');
  runNpm(['run', 'build:pages']);

  fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '');

  try {
    fs.rmSync(DIST_GIT_DIR, { recursive: true, force: true });
    console.log('2. Pushing dist/ to branch gh-pages...');
    runGit(['init', '-b', 'gh-pages'], DIST_DIR);
    runGit(['config', 'user.name', 'Vịt đi Láng Hạ'], DIST_DIR);
    runGit(['config', 'user.email', '116006755+DuckLearnIT@users.noreply.github.com'], DIST_DIR);
    runGit(['add', '-A'], DIST_DIR);
    runGit(['commit', '-m', 'Deploy Teyvat Resonance to GitHub Pages'], DIST_DIR);
    runGit(['push', '--force', remoteUrl, 'gh-pages:gh-pages'], DIST_DIR);
    console.log('3. Deployed successfully to gh-pages!');
  } finally {
    fs.rmSync(DIST_GIT_DIR, { recursive: true, force: true });
  }
}

main();
