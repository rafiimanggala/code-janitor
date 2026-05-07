#!/usr/bin/env node

import { createInterface } from 'node:readline';

function severityIcon(severity) {
  if (severity === 'high') return '[HIGH]';
  if (severity === 'medium') return '[MED]';
  return '[LOW]';
}

function formatZombieSection(zombie) {
  if (!zombie || !zombie.findings || zombie.findings.length === 0) {
    return '### Layer 3: Zombie Logic\n\nNo zombie patterns detected.\n';
  }

  const lines = ['### Layer 3: Zombie Logic\n'];
  lines.push(`Scanned ${zombie.scannedFiles} files, found ${zombie.summary.total} issues.\n`);
  lines.push('| Severity | File | Line | Pattern | Context |');
  lines.push('|----------|------|------|---------|---------|');

  for (const f of zombie.findings) {
    const ctx = (f.context || '').replace(/\|/g, '\\|').replace(/\n/g, ' ').substring(0, 80);
    lines.push(`| ${severityIcon(f.severity)} | ${f.file} | ${f.line} | ${f.name} | \`${ctx}\` |`);
  }

  return lines.join('\n') + '\n';
}

function formatDeadSection(dead) {
  if (!dead) {
    return '### Layer 1: Dead Code (Knip)\n\nSkipped (knip not available).\n';
  }
  if (!dead.files && !dead.exports && !dead.dependencies) {
    return '### Layer 1: Dead Code (Knip)\n\nNo dead code detected.\n';
  }

  const lines = ['### Layer 1: Dead Code (Knip)\n'];

  if (dead.files && dead.files.length > 0) {
    lines.push(`**Unused files (${dead.files.length}):**`);
    for (const f of dead.files.slice(0, 20)) {
      lines.push(`- ${f}`);
    }
    if (dead.files.length > 20) lines.push(`- ... and ${dead.files.length - 20} more`);
    lines.push('');
  }

  if (dead.exports && dead.exports.length > 0) {
    lines.push(`**Unused exports (${dead.exports.length}):**`);
    for (const e of dead.exports.slice(0, 20)) {
      lines.push(`- ${e.file}: \`${e.name}\``);
    }
    if (dead.exports.length > 20) lines.push(`- ... and ${dead.exports.length - 20} more`);
    lines.push('');
  }

  if (dead.dependencies && dead.dependencies.length > 0) {
    lines.push(`**Unused dependencies (${dead.dependencies.length}):**`);
    for (const d of dead.dependencies) {
      lines.push(`- ${d}`);
    }
    lines.push('');
  }

  return lines.join('\n') + '\n';
}

function formatClonesSection(clones) {
  if (!clones) {
    return '### Layer 2: Code Clones (jscpd)\n\nSkipped (jscpd not available).\n';
  }
  if (!clones.duplicates || clones.duplicates.length === 0) {
    return '### Layer 2: Code Clones (jscpd)\n\nNo code clones detected.\n';
  }

  const lines = ['### Layer 2: Code Clones (jscpd)\n'];
  lines.push(`Found ${clones.duplicates.length} clone(s).\n`);
  lines.push('| # | File A | Lines | File B | Lines | Tokens |');
  lines.push('|---|--------|-------|--------|-------|--------|');

  for (let i = 0; i < Math.min(clones.duplicates.length, 30); i++) {
    const d = clones.duplicates[i];
    const fileA = d.firstFile ? d.firstFile.name : '?';
    const fileB = d.secondFile ? d.secondFile.name : '?';
    const linesA = d.firstFile ? `${d.firstFile.startLoc?.line || '?'}-${d.firstFile.endLoc?.line || '?'}` : '?';
    const linesB = d.secondFile ? `${d.secondFile.startLoc?.line || '?'}-${d.secondFile.endLoc?.line || '?'}` : '?';
    lines.push(`| ${i + 1} | ${fileA} | ${linesA} | ${fileB} | ${linesB} | ${d.tokens || '?'} |`);
  }

  return lines.join('\n') + '\n';
}

function formatSemanticSection(semantic) {
  if (!semantic || !semantic.candidates || semantic.candidates.length === 0) {
    return '### Layer 4: Semantic Clones\n\nNo semantic clone candidates found.\n';
  }

  const lines = ['### Layer 4: Semantic Clones\n'];
  lines.push(`Found ${semantic.candidates.length} candidate pair(s) for review.\n`);
  lines.push('| # | Function A | File A | Function B | File B | Similarity | Reason |');
  lines.push('|---|-----------|--------|-----------|--------|------------|--------|');

  for (let i = 0; i < semantic.candidates.length; i++) {
    const c = semantic.candidates[i];
    lines.push(
      `| ${i + 1} | ${c.a.name} | ${c.a.file}:${c.a.line} | ${c.b.name} | ${c.b.file}:${c.b.line} | ${c.similarity} | ${c.reason} |`
    );
  }

  lines.push('\n*These candidates require manual or LLM-assisted review to confirm semantic equivalence.*');
  return lines.join('\n') + '\n';
}

function estimateImpact(data) {
  let removableLines = 0;
  let consolidatableLines = 0;

  // Zombie findings
  if (data.zombie && data.zombie.findings) {
    for (const f of data.zombie.findings) {
      if (f.id === 'noop-function') removableLines += 3;
      else if (f.id === 'commented-code') removableLines += 5;
      else if (f.id === 'console-log') removableLines += 1;
      else if (f.id === 'unreachable-after-return') removableLines += 2;
      else if (f.id === 'empty-catch') removableLines += 1;
      else if (f.id === 'todo-fixme') removableLines += 0; // not removable, just actionable
    }
  }

  // Clone consolidation
  if (data.clones && data.clones.duplicates) {
    for (const d of data.clones.duplicates) {
      consolidatableLines += d.lines || 10;
    }
  }

  // Dead code
  if (data.dead && data.dead.files) {
    removableLines += data.dead.files.length * 50; // estimate 50 lines per unused file
  }

  return { removableLines, consolidatableLines };
}

function generateReport(data) {
  const lines = [];
  const timestamp = data.scannedAt || new Date().toISOString();

  lines.push(`# Code Janitor Report: ${data.project || 'Unknown Project'}`);
  lines.push(`\nScanned at: ${timestamp}\n`);

  // Summary table
  lines.push('## Summary\n');
  lines.push('| Layer | Status | Findings |');
  lines.push('|-------|--------|----------|');

  const zombieCount = data.zombie ? (data.zombie.summary?.total || 0) : 0;
  const deadCount = data.dead
    ? (data.dead.files?.length || 0) + (data.dead.exports?.length || 0) + (data.dead.dependencies?.length || 0)
    : 0;
  const cloneCount = data.clones ? (data.clones.duplicates?.length || 0) : 0;
  const semanticCount = data.semantic ? (data.semantic.candidates?.length || 0) : 0;

  lines.push(`| Dead Code (Knip) | ${data.dead ? 'Scanned' : 'Skipped'} | ${deadCount} |`);
  lines.push(`| Code Clones (jscpd) | ${data.clones ? 'Scanned' : 'Skipped'} | ${cloneCount} |`);
  lines.push(`| Zombie Logic | ${data.zombie ? 'Scanned' : 'Skipped'} | ${zombieCount} |`);
  lines.push(`| Semantic Clones | ${data.semantic ? 'Scanned' : 'Skipped'} | ${semanticCount} |`);

  const totalFindings = zombieCount + deadCount + cloneCount + semanticCount;
  lines.push(`| **Total** | | **${totalFindings}** |`);

  // Severity breakdown (from zombie)
  if (data.zombie && data.zombie.summary) {
    const s = data.zombie.summary;
    lines.push(`\n**Severity breakdown (zombie):** ${s.high} high, ${s.medium} medium, ${s.low} low\n`);
  }

  // Detailed sections
  lines.push('## Detailed Findings\n');
  lines.push(formatDeadSection(data.dead));
  lines.push(formatClonesSection(data.clones));
  lines.push(formatZombieSection(data.zombie));
  lines.push(formatSemanticSection(data.semantic));

  // Impact estimate
  const impact = estimateImpact(data);
  lines.push('## Estimated Cleanup Impact\n');
  lines.push(`- Removable lines: ~${impact.removableLines}`);
  lines.push(`- Consolidatable lines (clones): ~${impact.consolidatableLines}`);
  lines.push(`- Total potential reduction: ~${impact.removableLines + impact.consolidatableLines} lines\n`);

  // Recommendations
  lines.push('## Recommendations\n');
  if (data.zombie && data.zombie.summary && data.zombie.summary.high > 0) {
    lines.push('1. **Fix high-severity issues first** -- unreachable code after return statements can hide bugs.');
  }
  if (deadCount > 0) {
    lines.push('2. **Remove dead code** -- unused files and exports add maintenance burden.');
  }
  if (cloneCount > 0) {
    lines.push('3. **Consolidate clones** -- extract shared logic into reusable functions.');
  }
  if (zombieCount > 0) {
    lines.push('4. **Clean zombie patterns** -- empty catch blocks mask errors, console.log pollutes output.');
  }
  if (semanticCount > 0) {
    lines.push('5. **Review semantic candidates** -- potential function deduplication opportunities.');
  }
  if (totalFindings === 0) {
    lines.push('Codebase looks clean. No significant issues detected.');
  }

  return lines.join('\n') + '\n';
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
  const input = await readStdin();
  const data = JSON.parse(input);
  const report = generateReport(data);
  process.stdout.write(report);
}

main().catch((err) => {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(1);
});

export { generateReport };
