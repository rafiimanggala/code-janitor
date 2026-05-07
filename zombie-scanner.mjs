#!/usr/bin/env node

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.nuxt',
]);

const EXTENSIONS = new Set(['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs']);

const PATTERNS = [
  {
    id: 'empty-catch',
    name: 'Empty catch block',
    severity: 'medium',
    regex: /catch\s*\([^)]*\)\s*\{\s*(\/\/[^\n]*)?\s*\}/g,
  },
  {
    id: 'console-log',
    name: 'Console.log left behind',
    severity: 'low',
    regex: /console\.(log|debug|info)\(/g,
    excludeFiles: ['**/logger.*', '**/log.*', '**/debug.*'],
  },
  {
    id: 'commented-code',
    name: 'Commented-out code block',
    severity: 'low',
    regex: /(^[ \t]*\/\/.*\n){3,}/gm,
  },
  {
    id: 'unreachable-after-return',
    name: 'Code after return statement',
    severity: 'high',
    // Match return statement followed by code on next line at same/deeper indent
    // Exclude: guard returns (if (...) return ...; followed by code)
    // Exclude: return new Promise / return { / return [ (multi-line patterns)
    regex: /^([ \t]+)return\s+[^;{[\n]+;\s*\n\1\s+[a-zA-Z]/gm,
  },
  {
    id: 'noop-function',
    name: 'Empty/no-op function',
    severity: 'medium',
    // function name() { } OR const name = () => { } OR const name = function() { }
    regex: /(?:function\s+\w+\s*\([^)]*\)|(?:const|let|var)\s+\w+\s*=\s*(?:async\s+)?(?:function\s*)?\([^)]*\)\s*(?:=>)?)\s*\{\s*\}/g,
  },
  {
    id: 'todo-fixme',
    name: 'TODO/FIXME left behind',
    severity: 'low',
    regex: /\/\/\s*(TODO|FIXME|HACK|XXX|TEMP)\b/gi,
  },
];

function matchesGlob(filePath, pattern) {
  // Simple glob: **/name.* matches any path ending with /name.<ext>
  const globName = pattern.replace('**/', '').replace('.*', '');
  const baseName = filePath.split('/').pop().split('.')[0];
  return baseName.toLowerCase() === globName.toLowerCase();
}

function getLineNumber(content, index) {
  return content.substring(0, index).split('\n').length;
}

function getContextLine(content, index) {
  const start = content.lastIndexOf('\n', index) + 1;
  let end = content.indexOf('\n', index);
  if (end === -1) end = content.length;
  // Extend context to capture surrounding lines for better readability
  const prevStart = content.lastIndexOf('\n', start - 2) + 1;
  let nextEnd = content.indexOf('\n', end + 1);
  if (nextEnd === -1) nextEnd = content.length;
  return content.substring(prevStart, nextEnd).trim().substring(0, 200);
}

function collectFiles(dir, basePath) {
  const files = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry)) continue;
    const fullPath = join(dir, entry);
    let stat;
    try {
      stat = statSync(fullPath);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      files.push(...collectFiles(fullPath, basePath));
    } else if (EXTENSIONS.has(extname(entry))) {
      files.push(fullPath);
    }
  }
  return files;
}

function scanFile(filePath, basePath) {
  const findings = [];
  let content;
  try {
    content = readFileSync(filePath, 'utf-8');
  } catch {
    return findings;
  }
  const relPath = relative(basePath, filePath);

  for (const pattern of PATTERNS) {
    // Check file exclusions
    if (pattern.excludeFiles) {
      const excluded = pattern.excludeFiles.some((glob) =>
        matchesGlob(relPath, glob)
      );
      if (excluded) continue;
    }

    // Reset regex lastIndex
    pattern.regex.lastIndex = 0;
    let match;
    while ((match = pattern.regex.exec(content)) !== null) {
      findings.push({
        id: pattern.id,
        name: pattern.name,
        severity: pattern.severity,
        file: relPath,
        line: getLineNumber(content, match.index),
        match: match[0].substring(0, 100),
        context: getContextLine(content, match.index),
      });
    }
  }
  return findings;
}

function run(targetPath) {
  const files = collectFiles(targetPath, targetPath);
  const allFindings = [];

  for (const file of files) {
    allFindings.push(...scanFile(file, targetPath));
  }

  const summary = { high: 0, medium: 0, low: 0, total: 0 };
  for (const f of allFindings) {
    summary[f.severity]++;
    summary.total++;
  }

  return {
    scannedFiles: files.length,
    findings: allFindings,
    summary,
  };
}

// CLI entry point — only run when executed directly
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*\//, ''));
if (isMain) {
  const targetPath = process.argv[2] || process.cwd();
  const result = run(targetPath);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

export { run, scanFile, collectFiles, PATTERNS };
