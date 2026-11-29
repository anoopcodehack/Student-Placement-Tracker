const fs = require('fs');
const path = require('path');
const { run } = require('node:test');
const { spec } = require('node:test/reporters');

const unitDir = path.join(__dirname, 'unit');
const testFiles = fs.readdirSync(unitDir)
  .filter(file => file.endsWith('.test.js'))
  .map(file => path.join(unitDir, file));

console.log(`Running ${testFiles.length} unit test suites...\n`);

run({ files: testFiles })
  .on('test:fail', () => {
    process.exitCode = 1;
  })
  .compose(spec)
  .pipe(process.stdout);
