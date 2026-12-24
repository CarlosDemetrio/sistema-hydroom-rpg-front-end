// Roda o ESLint, com cache, so nos arquivos alterados em relacao a HEAD (inclui os novos).
import { execFileSync, spawnSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean);
const arquivos = [
  ...git('diff', '--name-only', '--relative', '--diff-filter=ACMR', '-z', 'HEAD', '--', 'src'),
  ...git('ls-files', '--others', '--exclude-standard', '-z', '--', 'src'),
].filter((f) => /\.(ts|html)$/.test(f));

if (arquivos.length === 0) {
  console.log('lint: nenhum arquivo alterado em src');
  process.exit(0);
}

const { status } = spawnSync(
  process.execPath,
  ['node_modules/eslint/bin/eslint.js', '--cache', '--cache-location', 'node_modules/.cache/eslint/', ...arquivos],
  { stdio: 'inherit' },
);
process.exit(status ?? 1);
