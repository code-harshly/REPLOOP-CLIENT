import { transformSync } from '@babel/core';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Guards the NativeWind build step.
 *
 * `nativewind/babel` locates the Tailwind config through Tailwind's
 * `resolveConfigPath`. If that file is missing the plugin does not fail — it
 * emits plain JSX, every `className` becomes an inert string, and layouts
 * collapse to unstyled block flow. There is no build error and no runtime
 * warning, so this regressed silently once already: the config was deleted
 * while removing the web build, which killed all ~200 className usages
 * app-wide while `tsc`, `eslint` and Metro all stayed green.
 *
 * These assertions run the real Babel pipeline and inspect the emitted
 * stylesheet, so they fail the moment the transform stops resolving.
 */

const root = path.resolve(__dirname, '../..');

const compile = (code: string, filename: string): string => {
  const out = transformSync(code, {
    filename,
    cwd: root,
    root,
    presets: ['babel-preset-expo'],
    plugins: ['nativewind/babel'],
  });
  if (!out?.code) throw new Error(`babel produced no output for ${filename}`);
  return out.code;
};

/** Class names the plugin resolved into a NativeWindStyleSheet, as a Set. */
const resolvedClasses = (code: string): Set<string> => {
  const found = new Set<string>();
  // styles block: NativeWindStyleSheet.create({ styles: { "p-4": {...} , ...
  const start = code.indexOf('NativeWindStyleSheet.create');
  if (start === -1) return found;
  const block = code.slice(start);
  const re = /"((?:[^"\\]|\\.)+)":\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block))) found.add(m[1]);
  return found;
};

describe('NativeWind build pipeline', () => {
  it('has a Tailwind config for the plugin to resolve', () => {
    expect(existsSync(path.join(root, 'tailwind.config.cjs'))).toBe(true);
  });

  it('wraps className in a StyledComponent', () => {
    const out = compile('const a = <View className="flex-row" />;', path.join(root, 'src/__probe__.tsx'));
    expect(out).toContain('StyledComponent');
    // The className is handed to the styled component, not dropped.
    expect(out).toMatch(/className:\s*"flex-row"/);
  });

  it('resolves layout classes into a stylesheet', () => {
    // The plugin emits the resolved NativeWindStyleSheet once a file carries
    // real usage, so this is checked against an actual screen rather than a
    // one-line probe.
    const file = path.join(root, 'src/features/coach/CoachViews.tsx');
    const out = compile(readFileSync(file, 'utf8'), file);
    expect(out).toContain('NativeWindStyleSheet');
    expect(out).toContain('flexDirection');
  });

  it('resolves layout classes on a real screen', () => {
    // CoachViews is the most className-dense file in the app, so a silent
    // no-op shows up here first.
    const file = path.join(root, 'src/features/coach/CoachViews.tsx');
    const out = compile(readFileSync(file, 'utf8'), file);
    const classes = resolvedClasses(out);

    // The 2-up coach grid.
    expect(classes.has('flex-row')).toBe(true);
    expect(classes.has('flex-wrap')).toBe(true);
    expect(classes.has('justify-between')).toBe(true);
    // The card image aspect box.
    expect(classes.has('aspect-[3/4]')).toBe(true);
  });

  it('wraps every className usage on that screen', () => {
    const file = path.join(root, 'src/features/coach/CoachViews.tsx');
    const source = readFileSync(file, 'utf8');
    const out = compile(source, file);

    const usages = (source.match(/className=/g) || []).length;
    const wrapped = (out.match(/StyledComponent,/g) || []).length;
    // Roughly one wrapper per JSX element carrying a className. A no-op
    // transform produces zero.
    expect(wrapped).toBeGreaterThanOrEqual(usages - 5);
  });

  it('does not wrap screens that use no className', () => {
    // Guards the opposite failure: the plugin running on everything adds
    // overhead and would mask a genuinely missing className.
    const out = compile('const a = <View style={{ flex: 1 }} />;', path.join(root, 'src/__probe__.tsx'));
    expect(out).not.toContain('StyledComponent');
  });
});
