import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * NativeWind cannot read a function-form `style` prop.
 *
 * When an element carries both a `className` and
 * `style={({ pressed }) => ...}`, NativeWind wraps it in a StyledComponent that
 * only understands object/array styles — it flattens the function's result to
 * `null`. The element then renders with *no* styles at all: no background, no
 * height, no padding, and the className padding is lost too.
 *
 * This shipped once already. Restoring tailwind.config.cjs re-enabled
 * NativeWind, which turned a previously-inert className into an active
 * StyledComponent and made the bug live: every `Button`, every pressable `Card`,
 * and the quote-preview tile collapsed to zero-height transparent boxes, so the
 * green Quick Start buttons simply vanished. No build error, no runtime warning.
 *
 * The fix in each case is to track pressed state with `useState` and pass an
 * array style. This test keeps anyone from reintroducing the function form.
 */

const root = path.resolve(__dirname, '../..');
const srcDir = path.join(root, 'src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return full.endsWith('.tsx') && !full.includes('.test.') ? [full] : [];
  });
}

const FUNCTION_STYLE = /style=\{\s*\(\s*\{?\s*pressed/;

/**
 * Strip comments so the scan reads code, not prose. Several of these comments
 * quote the exact pattern they warn about, which would otherwise self-trigger.
 */
const stripComments = (src: string): string =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

/** The opening tag of the element a `style={({pressed})` belongs to. */
function openingTagBefore(src: string, index: number): string {
  let depth = 0;
  for (let j = index - 1; j >= 0; j--) {
    const ch = src[j];
    if (ch === '>') depth++;
    else if (ch === '<') {
      if (depth === 0) return src.slice(j, index);
      depth--;
    }
  }
  return '';
}

describe('NativeWind style-prop safety', () => {
  const files = sourceFiles(srcDir);

  it('finds source files to check', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('no element combines className with a function-form style', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const src = stripComments(readFileSync(file, 'utf8'));
      const re = new RegExp(FUNCTION_STYLE.source, 'g');
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const tag = openingTagBefore(src, m.index);
        if (tag.includes('className')) {
          const line = src.slice(0, m.index).split('\n').length;
          offenders.push(`${path.relative(root, file)}:${line}`);
        }
      }
    }
    // Empty on success; the diff lists every offending file:line.
    expect(offenders).toEqual([]);
  });

  it('the Button and pressable Card use array styles', () => {
    // Direct regression cover for the two shared components that had it.
    const src = stripComments(
      readFileSync(path.join(srcDir, 'components/ui/BasicComponents.tsx'), 'utf8')
    );
    const block = (name: string): string => {
      const start = src.indexOf(`export const ${name}`);
      expect(start).toBeGreaterThan(-1);
      // Bound to the next export so this only inspects the intended component.
      const rest = src.slice(start + 1);
      const next = rest.search(/\nexport const /);
      return next === -1 ? src.slice(start) : src.slice(start, start + 1 + next);
    };
    expect(block('Button')).not.toMatch(FUNCTION_STYLE);
    expect(block('Card')).not.toMatch(FUNCTION_STYLE);
  });
});
