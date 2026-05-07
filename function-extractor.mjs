#!/usr/bin/env node

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.nuxt',
]);

const EXTENSIONS = new Set(['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs']);

// Patterns to match function declarations
const FUNCTION_PATTERNS = [
  // export async function name(params) {
  // export function name(params) {
  // async function name(params) {
  // function name(params) {
  {
    regex: /^(?<exported>export\s+)?(?<async>async\s+)?function\s+(?<name>\w+)\s*\((?<params>[^)]*)\)\s*(?::\s*[^{]+)?\s*\{/gm,
    type: 'declaration',
  },
  // export const name = (params) => {
  // const name = async (params) => {
  // const name = (params) => {
  // let name = (params) => {
  // var name = (params) => {
  {
    regex: /^(?<exported>export\s+)?(?:const|let|var)\s+(?<name>\w+)\s*=\s*(?<async>async\s+)?\((?<params>[^)]*)\)\s*(?::\s*[^=]+)?\s*=>\s*\{/gm,
    type: 'arrow',
  },
  // export const name = function(params) {
  // const name = function(params) {
  {
    regex: /^(?<exported>export\s+)?(?:const|let|var)\s+(?<name>\w+)\s*=\s*(?<async>async\s+)?function\s*\((?<params>[^)]*)\)\s*(?::\s*[^{]+)?\s*\{/gm,
    type: 'expression',
  },
  // Class methods: methodName(params) {
  // async methodName(params) {
  {
    regex: /^\s+(?<async>async\s+)?(?<name>[a-zA-Z_]\w*)\s*\((?<params>[^)]*)\)\s*(?::\s*[^{]+)?\s*\{/gm,
    type: 'method',
    exported: false,
  },
];

function extractBody(content, startIndex, maxLines) {
  // Find the opening brace after the match
  const braceIndex = content.indexOf('{', startIndex);
  if (braceIndex === -1) return '';

  let depth = 1;
  let i = braceIndex + 1;
  const bodyStart = i;
  let lineCount = 0;

  while (i < content.length && depth > 0) {
    if (content[i] === '{') depth++;
    else if (content[i] === '}') depth--;
    if (content[i] === '\n') lineCount++;
    if (depth === 0) break;
    i++;
  }

  const bodyEnd = i;
  const fullBody = content.substring(bodyStart, bodyEnd).trim();
  const lines = fullBody.split('\n');
  const preview = lines.slice(0, maxLines).join('\n').trim();
  return {
    preview: preview.substring(0, 200),
    lineCount: lines.length,
  };
}

function getLineNumber(content, index) {
  return content.substring(0, index).split('\n').length;
}

function collectFiles(dir) {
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
      files.push(...collectFiles(fullPath));
    } else if (EXTENSIONS.has(extname(entry))) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractFunctions(filePath, basePath) {
  const functions = [];
  let content;
  try {
    content = readFileSync(filePath, 'utf-8');
  } catch {
    return functions;
  }
  const relPath = relative(basePath, filePath);

  for (const pattern of FUNCTION_PATTERNS) {
    pattern.regex.lastIndex = 0;
    let match;
    while ((match = pattern.regex.exec(content)) !== null) {
      const groups = match.groups || {};
      const name = groups.name;
      if (!name) continue;

      // Skip constructor, get, set
      if (name === 'constructor' || name === 'get' || name === 'set') continue;
      // Skip common false positives like if, for, while, switch, catch
      if (['if', 'for', 'while', 'switch', 'catch', 'else'].includes(name)) continue;

      const body = extractBody(content, match.index, 10);
      const isExported = pattern.exported === false
        ? false
        : Boolean(groups.exported);

      functions.push({
        name,
        params: (groups.params || '').trim(),
        file: relPath,
        line: getLineNumber(content, match.index),
        exported: isExported,
        bodyPreview: body.preview || '',
        lineCount: body.lineCount || 0,
      });
    }
  }
  return functions;
}

function run(targetPath) {
  const files = collectFiles(targetPath);
  const allFunctions = [];

  for (const file of files) {
    allFunctions.push(...extractFunctions(file, targetPath));
  }

  return {
    functions: allFunctions,
    totalFunctions: allFunctions.length,
    totalFiles: files.length,
  };
}

// CLI entry point — only run when executed directly
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*\//, ''));
if (isMain) {
  const targetPath = process.argv[2] || process.cwd();
  const result = run(targetPath);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

export { run, extractFunctions, collectFiles };
