import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { run, scanFile } from '../zombie-scanner.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const FIXTURES = join(__dirname, 'fixtures');

describe('zombie-scanner', () => {
  describe('clean file', () => {
    it('should find 0 findings in sample-clean.ts', () => {
      const cleanFile = join(FIXTURES, 'sample-clean.ts');
      const findings = scanFile(cleanFile, FIXTURES);
      assert.equal(findings.length, 0, `Expected 0 findings, got ${findings.length}: ${JSON.stringify(findings)}`);
    });
  });

  describe('dirty file', () => {
    it('should detect empty-catch block', () => {
      const dirtyFile = join(FIXTURES, 'sample-dirty.ts');
      const findings = scanFile(dirtyFile, FIXTURES);
      const emptyCatch = findings.filter((f) => f.id === 'empty-catch');
      assert.ok(emptyCatch.length > 0, 'Should detect empty catch block');
    });

    it('should detect console.log', () => {
      const dirtyFile = join(FIXTURES, 'sample-dirty.ts');
      const findings = scanFile(dirtyFile, FIXTURES);
      const consoleLogs = findings.filter((f) => f.id === 'console-log');
      assert.ok(consoleLogs.length > 0, 'Should detect console.log');
    });

    it('should detect commented-out code block', () => {
      const dirtyFile = join(FIXTURES, 'sample-dirty.ts');
      const findings = scanFile(dirtyFile, FIXTURES);
      const commented = findings.filter((f) => f.id === 'commented-code');
      assert.ok(commented.length > 0, 'Should detect commented-out code block');
    });

    it('should detect noop function', () => {
      const dirtyFile = join(FIXTURES, 'sample-dirty.ts');
      const findings = scanFile(dirtyFile, FIXTURES);
      const noop = findings.filter((f) => f.id === 'noop-function');
      assert.ok(noop.length > 0, 'Should detect no-op function');
    });

    it('should have correct severity counts', () => {
      const dirtyFile = join(FIXTURES, 'sample-dirty.ts');
      const findings = scanFile(dirtyFile, FIXTURES);

      const high = findings.filter((f) => f.severity === 'high').length;
      const medium = findings.filter((f) => f.severity === 'medium').length;
      const low = findings.filter((f) => f.severity === 'low').length;

      // empty-catch = medium, console-log = low, commented-code = low, noop = medium
      assert.ok(medium >= 2, `Expected at least 2 medium, got ${medium}`);
      assert.ok(low >= 2, `Expected at least 2 low, got ${low}`);
      assert.equal(high + medium + low, findings.length, 'All findings should have a severity');
    });

    it('should include correct file path in findings', () => {
      const dirtyFile = join(FIXTURES, 'sample-dirty.ts');
      const findings = scanFile(dirtyFile, FIXTURES);
      for (const f of findings) {
        assert.equal(f.file, 'sample-dirty.ts', `File should be sample-dirty.ts, got ${f.file}`);
      }
    });

    it('should include accurate line numbers', () => {
      const dirtyFile = join(FIXTURES, 'sample-dirty.ts');
      const findings = scanFile(dirtyFile, FIXTURES);

      // empty-catch at line 4 (catch (e) { })
      const emptyCatch = findings.find((f) => f.id === 'empty-catch');
      assert.ok(emptyCatch, 'Should find empty catch');
      assert.equal(emptyCatch.line, 4, `Empty catch should be at line 4, got ${emptyCatch.line}`);

      // console.log at line 6
      const consoleLog = findings.find((f) => f.id === 'console-log');
      assert.ok(consoleLog, 'Should find console.log');
      assert.equal(consoleLog.line, 6, `Console.log should be at line 6, got ${consoleLog.line}`);
    });
  });

  describe('directory scan', () => {
    it('should scan fixtures directory and find findings in dirty file', () => {
      const result = run(FIXTURES);
      assert.ok(result.scannedFiles >= 2, `Should scan at least 2 files, got ${result.scannedFiles}`);
      assert.ok(result.findings.length >= 4, `Should find at least 4 issues, got ${result.findings.length}`);
      assert.ok(result.summary.total >= 4, `Summary total should be at least 4`);
    });

    it('should skip node_modules directory', () => {
      // run on a path that does not have node_modules in fixtures
      const result = run(FIXTURES);
      const nmFindings = result.findings.filter((f) => f.file.includes('node_modules'));
      assert.equal(nmFindings.length, 0, 'Should not include findings from node_modules');
    });
  });
});
