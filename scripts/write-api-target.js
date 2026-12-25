const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const envLocalPath = path.join(projectRoot, '.env.local');

function currentGitBranch() {
  const fromEas = process.env.EAS_BUILD_GIT_BRANCH?.trim();
  if (fromEas) {
    return fromEas;
  }

  try {
    const branch = execSync('git rev-parse --abbrev-ref HEAD', {
      cwd: projectRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (branch && branch !== 'HEAD') {
      return branch;
    }
  } catch {
    // Git is unavailable in some packaged or CI environments.
  }

  return '';
}

function apiTargetForBranch(branch) {
  if (process.env.EAS_BUILD_PROFILE === 'production') {
    return 'production';
  }
  if (branch === 'main' || branch === 'master') {
    return 'production';
  }
  return 'local';
}

function writeApiTarget() {
  const branch = currentGitBranch();
  const apiTarget = apiTargetForBranch(branch);
  process.env.EXPO_PUBLIC_API_TARGET = apiTarget;

  const existing = fs.existsSync(envLocalPath) ? fs.readFileSync(envLocalPath, 'utf8') : '';
  const kept = existing
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.startsWith('EXPO_PUBLIC_API_TARGET='))
    .join('\n');
  const next = `${kept}${kept ? '\n' : ''}EXPO_PUBLIC_API_TARGET=${apiTarget}\n`;
  fs.writeFileSync(envLocalPath, next);
  return { branch, apiTarget };
}

if (require.main === module) {
  const result = writeApiTarget();
  console.log(`API target for ${result.branch || 'unknown branch'}: ${result.apiTarget}`);
}

module.exports = { writeApiTarget, currentGitBranch, apiTargetForBranch };
