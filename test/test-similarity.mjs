import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  findCandidates,
  extractKeywords,
  jaccardSimilarity,
  nameSimilarity,
  paramCount,
} from '../similarity.mjs';

describe('similarity', () => {
  describe('extractKeywords', () => {
    it('should split camelCase', () => {
      const kw = extractKeywords('formatDate');
      assert.deepEqual(kw, ['format', 'date']);
    });

    it('should split snake_case', () => {
      const kw = extractKeywords('format_date');
      assert.deepEqual(kw, ['format', 'date']);
    });

    it('should split PascalCase', () => {
      const kw = extractKeywords('FormatDate');
      assert.deepEqual(kw, ['format', 'date']);
    });

    it('should filter single-char keywords', () => {
      const kw = extractKeywords('a_b_format');
      assert.deepEqual(kw, ['format']);
    });
  });

  describe('jaccardSimilarity', () => {
    it('should return 1 for identical sets', () => {
      const s = jaccardSimilarity(new Set(['a', 'b']), new Set(['a', 'b']));
      assert.equal(s, 1);
    });

    it('should return 0 for disjoint sets', () => {
      const s = jaccardSimilarity(new Set(['a']), new Set(['b']));
      assert.equal(s, 0);
    });

    it('should return partial overlap', () => {
      const s = jaccardSimilarity(new Set(['a', 'b']), new Set(['b', 'c']));
      // intersection=1, union=3, 1/3 ~ 0.333
      assert.ok(Math.abs(s - 1 / 3) < 0.01);
    });
  });

  describe('paramCount', () => {
    it('should count params correctly', () => {
      assert.equal(paramCount('a: number, b: number'), 2);
      assert.equal(paramCount(''), 0);
      assert.equal(paramCount('x'), 1);
    });
  });

  describe('findCandidates', () => {
    const functions = [
      {
        name: 'formatDate',
        params: 'd: Date',
        file: 'src/utils/date.ts',
        line: 14,
        exported: true,
        bodyPreview: 'return d.toISOString()',
        lineCount: 3,
      },
      {
        name: 'toISODate',
        params: 'd: Date',
        file: 'src/helpers/time.ts',
        line: 28,
        exported: true,
        bodyPreview: 'return d.toISOString().split("T")[0]',
        lineCount: 3,
      },
      {
        name: 'fetchUsers',
        params: '',
        file: 'src/api/users.ts',
        line: 5,
        exported: true,
        bodyPreview: 'return fetch("/users")',
        lineCount: 2,
      },
      {
        name: 'calculateTotal',
        params: 'items: number[]',
        file: 'src/utils/math.ts',
        line: 1,
        exported: true,
        bodyPreview: 'return items.reduce((a,b) => a+b, 0)',
        lineCount: 1,
      },
    ];

    it('should find similar functions by keyword overlap', () => {
      const result = findCandidates(functions, 20);
      // formatDate and toISODate share "date" keyword
      const datePair = result.candidates.find(
        (c) =>
          (c.a.name === 'formatDate' && c.b.name === 'toISODate') ||
          (c.a.name === 'toISODate' && c.b.name === 'formatDate')
      );
      assert.ok(datePair, 'Should find formatDate/toISODate as candidates');
      assert.ok(datePair.similarity > 0.3, `Similarity should be > 0.3, got ${datePair.similarity}`);
    });

    it('should rank by similarity descending', () => {
      const result = findCandidates(functions, 20);
      for (let i = 1; i < result.candidates.length; i++) {
        assert.ok(
          result.candidates[i - 1].similarity >= result.candidates[i].similarity,
          'Candidates should be sorted by similarity descending'
        );
      }
    });

    it('should not include self-pairs', () => {
      const result = findCandidates(functions, 20);
      for (const c of result.candidates) {
        const isSelf =
          c.a.name === c.b.name &&
          c.a.file === c.b.file &&
          c.a.line === c.b.line;
        assert.ok(!isSelf, 'Should not include self-pairs');
      }
    });

    it('should boost score for same param count', () => {
      // formatDate(d) and toISODate(d) have same param count = 1
      // fetchUsers() has 0 params
      const result = findCandidates(functions, 20);
      const datePair = result.candidates.find(
        (c) =>
          (c.a.name === 'formatDate' && c.b.name === 'toISODate') ||
          (c.a.name === 'toISODate' && c.b.name === 'formatDate')
      );
      assert.ok(datePair, 'Should find date pair');
      assert.ok(
        datePair.reason.includes('same param count'),
        `Reason should mention same param count, got: ${datePair.reason}`
      );
    });

    it('should return different names with low similarity below threshold', () => {
      const result = findCandidates(functions, 20);
      // fetchUsers and calculateTotal share no keywords
      const unlikely = result.candidates.find(
        (c) =>
          (c.a.name === 'fetchUsers' && c.b.name === 'calculateTotal') ||
          (c.a.name === 'calculateTotal' && c.b.name === 'fetchUsers')
      );
      // This pair should either not appear or have very low similarity
      if (unlikely) {
        assert.ok(unlikely.similarity < 0.5, 'Unrelated functions should have low similarity');
      }
    });
  });
});
