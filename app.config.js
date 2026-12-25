const { execSync } = require('child_process');

const PRODUCTION_API_BASE_URL = 'https://api.goalxhub.com/api/v1';

function currentGitBranch() {
  const fromEas = process.env.EAS_BUILD_GIT_BRANCH?.trim();
  if (fromEas) {
    return fromEas;
  }

  try {
    const branch = execSync('git rev-parse --abbrev-ref HEAD', {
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

function usesProductionApi(branch) {
  if (process.env.EAS_BUILD_PROFILE === 'production') {
    return true;
  }
  return branch === 'main' || branch === 'master';
}

module.exports = ({ config }) => {
  const gitBranch = currentGitBranch();
  const apiTarget = usesProductionApi(gitBranch) ? 'production' : 'local';

  return {
    ...config,
    extra: {
      ...config.extra,
      gitBranch,
      apiTarget,
      apiBaseUrl: apiTarget === 'production' ? PRODUCTION_API_BASE_URL : null,
    },
  };
};
