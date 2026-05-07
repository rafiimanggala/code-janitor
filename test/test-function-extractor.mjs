import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { run, extractFunctions } from '../function-extractor.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const FIXTURES = join(__dirname, 'fixtures');

describe('function-extractor', () => {
  const functionsFile = join(FIXTURES, 'sample-functions.ts');

  describe('function types', () => {
    it('should extract regular function declaration', () => {
      const fns = extractFunctions(functionsFile, FIXTURES);
      const formatDate = fns.find((f) => f.name === 'formatDate');
      assert.ok(formatDate, 'Should find formatDate');
      assert.equal(formatDate.exported, true, 'formatDate should be exported');
    });

    it('should extract arrow function', () => {
      const fns = extractFunctions(functionsFile, FIXTURES);
      const toISODate = fns.find((f) => f.name === 'toISODate');
      assert.ok(toISODate, 'Should find toISODate');
      assert.equal(toISODate.exported, true, 'toISODate should be exported');
    });

    it('should extract async function', () => {
      const fns = extractFunctions(functionsFile, FIXTURES);
      const fetchUser = fns.find((f) => f.name === 'fetchUserData');
      assert.ok(fetchUser, 'Should find fetchUserData');
      assert.equal(fetchUser.exported, false, 'fetchUserData should not be exported');
    });

    it('should extract class method', () => {
      const fns = extractFunctions(functionsFile, FIXTURES);
      const formatTs = fns.find((f) => f.name === 'formatTimestamp');
      assert.ok(formatTs, 'Should find formatTimestamp class method');
    });

    it('should extract exported arrow function', () => {
      const fns = extractFunctions(functionsFile, FIXTURES);
      const getUserById = fns.find((f) => f.name === 'getUserById');
      assert.ok(getUserById, 'Should find getUserById');
      assert.equal(getUserById.exported, true, 'getUserById should be exported');
    });
  });

  describe('count and structure', () => {
    it('should count total functions correctly', () => {
      const result = run(FIXTURES);
      // sample-functions.ts has: formatDate, toISODate, fetchUserData, getUserById,
      // formatTimestamp, parseTimestamp, processItems = 7 functions
      // sample-clean.ts has: add, multiply = 2 functions
      // sample-dirty.ts has: processData, unusedHelper = 2 functions (unusedHelper is noop but still a function)
      assert.ok(
        result.totalFunctions >= 7,
        `Should find at least 7 functions, got ${result.totalFunctions}`
      );
    });

    it('should include file path and line number', () => {
      const fns = extractFunctions(functionsFile, FIXTURES);
      for (const fn of fns) {
        assert.ok(fn.file, 'Function should have file path');
        assert.ok(fn.line > 0, 'Function should have line number > 0');
      }
    });

    it('should truncate body preview to max 200 chars', () => {
      const fns = extractFunctions(functionsFile, FIXTURES);
      for (const fn of fns) {
        assert.ok(
          fn.bodyPreview.length <= 200,
          `Body preview should be <= 200 chars, got ${fn.bodyPreview.length} for ${fn.name}`
        );
      }
    });

    it('should include params', () => {
      const fns = extractFunctions(functionsFile, FIXTURES);
      const formatDate = fns.find((f) => f.name === 'formatDate');
      assert.ok(formatDate, 'Should find formatDate');
      assert.ok(
        formatDate.params.includes('d'),
        `Params should include 'd', got '${formatDate.params}'`
      );
    });
  });

  describe('function expression', () => {
    it('should extract function expression (const name = function)', () => {
      const fns = extractFunctions(functionsFile, FIXTURES);
      const processItems = fns.find((f) => f.name === 'processItems');
      assert.ok(processItems, 'Should find processItems function expression');
    });
  });
});
