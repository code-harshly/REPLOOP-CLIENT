import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * The store's getters are reference-stable between writes (see localDb.ts), so
 * the array a caller receives is shared. An in-place mutation — `sort()` is the
 * easy mistake, since it sorts in place unlike `toSorted()` — would be visible
 * to every other caller and would linger until the next write.
 *
 * This scan keeps that contract honest. It looks for a mutating array method
 * called directly on a `localDb.getX()` result, or on a variable assigned from
 * one within the same function.
 */

const root = path.resolve(__dirname, '../..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      return entry === 'node_modules' ? [] : sourceFiles(full);
    }
    return full.endsWith('.ts') || full.endsWith('.tsx') ? [full] : [];
  });
}

const MUTATORS = ['sort', 'reverse', 'splice', 'push', 'pop', 'shift', 'unshift'];
// localDb.getSessions().sort(...)
const DIRECT = new RegExp(
  String.raw`localDb\.get[A-Za-z]+\([^)]*\)\s*(?:\.\s*)?\.?\s*(${MUTATORS.join('|')})\s*\(`,
  'g'
);

describe('local store read-only contract', () => {
  const files = sourceFiles(root).filter(
    (f) => !f.includes('.test.') && !f.includes('node_modules') && !f.includes(`${path.sep}bench${path.sep}`)
  );

  it('has files to scan', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('never mutates a getter result in place', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const src = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      DIRECT.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = DIRECT.exec(src))) {
        offenders.push(`${path.relative(root, file)}:${src.slice(0, m.index).split('\n').length} (${m[1]})`);
      }
    }
    // Empty on success; the diff lists every offending file:line.
    expect(offenders).toEqual([]);
  });

  it('does not alias a getter result into a mutating method anywhere', () => {
    // Second pass: `const rows = localDb.getX(); ... rows.sort(...)`.
    const offenders: string[] = [];
    for (const file of files) {
      const src = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
      const assigned = new Set<string>();
      const decl = /const\s+(\w+)\s*=\s*localDb\.get[A-Za-z]+\([^)]*\)\s*;/g;
      let d: RegExpExecArray | null;
      while ((d = decl.exec(src))) assigned.add(d[1]);
      for (const name of assigned) {
        const use = new RegExp(String.raw`\b${name}\s*\.\s*(${MUTATORS.join('|')})\s*\(`);
        if (use.test(src)) {
          offenders.push(`${path.relative(root, file)} (${name}.…)`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
