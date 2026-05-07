#!/usr/bin/env node

import { createInterface } from 'node:readline';

const DEFAULT_TOP_N = 20;

// Split camelCase/snake_case/PascalCase into keywords
function extractKeywords(name) {
  // Split on underscores, then on camelCase boundaries
  return name
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

// Jaccard similarity between two keyword sets
function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 && setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

// Levenshtein distance
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

// Normalized Levenshtein similarity (0 to 1)
function nameSimilarity(a, b) {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;
  return 1 - levenshtein(a, b) / maxLen;
}

// Count parameters (split by comma, ignoring empty)
function paramCount(params) {
  if (!params || !params.trim()) return 0;
  return params.split(',').filter((p) => p.trim()).length;
}

// Check if function body suggests it returns a value
function hasReturn(bodyPreview) {
  return /return\s+[^;]/.test(bodyPreview || '');
}

function buildReason(fnA, fnB, scores) {
  const parts = [];
  if (scores.keyword > 0) {
    const kwA = extractKeywords(fnA.name);
    const kwB = extractKeywords(fnB.name);
    const overlap = kwA.filter((k) => kwB.includes(k));
    if (overlap.length > 0) {
      parts.push(`Both contain '${overlap.join("', '")}' in name`);
    }
  }
  if (scores.paramMatch) {
    parts.push(`same param count (${paramCount(fnA.params)})`);
  }
  if (scores.returnMatch) {
    parts.push('both return a value');
  }
  if (scores.levenshtein > 0.5) {
    parts.push('similar name spelling');
  }
  return parts.join(', ') || 'structural similarity';
}

function findCandidates(functions, topN) {
  const candidates = [];

  for (let i = 0; i < functions.length; i++) {
    for (let j = i + 1; j < functions.length; j++) {
      const a = functions[i];
      const b = functions[j];

      // Skip self-file same-name (overloads)
      if (a.file === b.file && a.name === b.name) continue;

      // Calculate similarity components
      const kwA = new Set(extractKeywords(a.name));
      const kwB = new Set(extractKeywords(b.name));
      const keywordScore = jaccardSimilarity(kwA, kwB);
      const levScore = nameSimilarity(a.name.toLowerCase(), b.name.toLowerCase());
      const sameParamCount = paramCount(a.params) === paramCount(b.params);
      const sameReturn = hasReturn(a.bodyPreview) === hasReturn(b.bodyPreview);

      // Weighted composite score
      let similarity = 0;
      similarity += keywordScore * 0.4;
      similarity += levScore * 0.3;
      if (sameParamCount) similarity += 0.15;
      if (sameReturn) similarity += 0.15;

      // Minimum threshold
      if (similarity < 0.3) continue;

      const scores = {
        keyword: keywordScore,
        levenshtein: levScore,
        paramMatch: sameParamCount,
        returnMatch: sameReturn,
      };

      candidates.push({
        a: { name: a.name, file: a.file, line: a.line },
        b: { name: b.name, file: b.file, line: b.line },
        similarity: Math.round(similarity * 100) / 100,
        reason: buildReason(a, b, scores),
      });
    }
  }

  // Sort descending by similarity
  candidates.sort((x, y) => y.similarity - x.similarity);

  return { candidates: candidates.slice(0, topN) };
}

// Read from stdin
function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    const rl = createInterface({ input: process.stdin });
    rl.on('line', (line) => { data += line + '\n'; });
    rl.on('close', () => resolve(data));
  });
}

async function main() {
  const topN = parseInt(process.argv[2], 10) || DEFAULT_TOP_N;
  const input = await readStdin();
  const parsed = JSON.parse(input);
  const functions = parsed.functions || [];
  const result = findCandidates(functions, topN);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((err) => {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(1);
});

export { findCandidates, extractKeywords, jaccardSimilarity, nameSimilarity, paramCount };
