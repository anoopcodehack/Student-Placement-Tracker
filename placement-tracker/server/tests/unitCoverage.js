const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const unitDir = path.join(__dirname, 'unit');
const testFiles = fs.readdirSync(unitDir)
  .filter(file => file.endsWith('.test.js'))
  .map(file => path.join('tests', 'unit', file));

const args = ['--test', '--experimental-test-coverage', ...testFiles];
const result = spawnSync('node', args, { stdio: 'inherit', shell: true });
process.exit(result.status || 0);
