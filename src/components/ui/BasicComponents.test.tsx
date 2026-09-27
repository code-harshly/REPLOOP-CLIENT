import React from 'react';
import { create, act } from 'react-test-renderer';
import { ThemeProvider } from '../../theme/tokens';
import { Button, Card } from './BasicComponents';

/**
 * Regression cover for the NativeWind function-style bug: an element carrying
 * both `className` and `style={({ pressed }) => ...}` renders with no styles at
 * all, which made every Button and pressable Card collapse to an invisible
 * zero-height box. See src/theme/nativewind-style.test.ts for the static scan.
 *
 * These assertions check the failure mode directly — the resolved style actually
 * reaches the host view.
 */

const host = (node: any): any => {
  const out: any[] = [];
  const walk = (n: any): void => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (typeof n.type === 'string') out.push(n);
    walk(n.children);
  };
  walk(node);
  return out;
};

/** Flatten a React Native style value (nested arrays / objects) into one map. */
const flat = (style: any, acc: Record<string, any> = {}): Record<string, any> => {
  if (!style) return acc;
  if (Array.isArray(style)) { style.forEach(s => flat(s, acc)); return acc; }
  if (typeof style === 'object') Object.assign(acc, style);
  return acc;
};

const render = (ui: React.ReactElement) => {
  let tree: any;
  act(() => { tree = create(<ThemeProvider>{ui}</ThemeProvider>); });
  return tree;
};

const GREEN = '#22C55E';

describe('Button', () => {
  it('keeps a caller-supplied accent fill', () => {
    const tree = render(
      <Button style={{ backgroundColor: GREEN, borderColor: GREEN }} textColor="#000000">
        Quick Start
      </Button>
    );
    const view = host(tree.toJSON())[0];
    const style = flat(view.props.style);
    expect(style.backgroundColor).toBe(GREEN);
    expect(style.borderColor).toBe(GREEN);
  });

  it('is a real laid-out box, not a collapsed one', () => {
    // The bug rendered the button with style [null]: no height, no fill, so it
    // was present in the tree but invisible on screen.
    for (const size of ['sm', 'md', 'lg'] as const) {
      const tree = render(<Button size={size}>Go</Button>);
      const style = flat(host(tree.toJSON())[0].props.style);
      expect(style.height).toBeGreaterThan(0);
      expect(style.opacity).toBeGreaterThan(0);
      expect(style.flexDirection).toBe('row');
      expect(style.backgroundColor).toBeTruthy();
      act(() => tree.unmount());
    }
  });

  it('dims when disabled', () => {
    const tree = render(<Button disabled>Go</Button>);
    expect(flat(host(tree.toJSON())[0].props.style).opacity).toBe(0.4);
    act(() => tree.unmount());
  });

  it('honours textColor over the variant colour', () => {
    const tree = render(<Button textColor="#123456">Go</Button>);
    const texts = host(tree.toJSON()).filter((n: any) => n.type === 'Text');
    expect(texts[0].props.style.color).toBe('#123456');
    act(() => tree.unmount());
  });
});

describe('pressable Card', () => {
  it('keeps its surface, border and padding', () => {
    const tree = render(
      <Card onPress={() => {}}>
        <></>
      </Card>
    );
    const style = flat(host(tree.toJSON())[0].props.style);
    expect(style.backgroundColor).toBeTruthy();
    expect(style.borderWidth).toBe(1);
    expect(style.padding).toBeGreaterThan(0);
    expect(style.borderRadius).toBeGreaterThan(0);
    act(() => tree.unmount());
  });
});
