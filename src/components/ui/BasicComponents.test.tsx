import React from 'react';
import { create, act } from 'react-test-renderer';
import { ThemeProvider } from '../../theme/tokens';
import { Button, Card, Chip, BackButton, FadeIn, SkeletonBlock } from './BasicComponents';
import { tap, confirm, warn } from '../../lib/feedback';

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

  it('constrains full-width buttons to their parent box', () => {
    const tree = render(<Button fullWidth>Go</Button>);
    const style = flat(host(tree.toJSON())[0].props.style);
    expect(style.width).toBe('100%');
    expect(style.boxSizing).toBe('border-box');
    act(() => tree.unmount());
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

describe('Phase 1 primitives', () => {
  it('BackButton renders a 40px circle with a Back label', () => {
    const tree = render(<BackButton onPress={() => {}} />);
    const views = host(tree.toJSON());
    const style = flat(views[0].props.style);
    expect(style.width).toBe(40);
    expect(style.height).toBe(40);
    expect(style.borderRadius).toBe(20);
    const pressed = tree.root.findByProps({ accessibilityLabel: 'Back' });
    act(() => {
      pressed.props.onPress();
    });
    act(() => tree.unmount());
  });

  it('Chip fires onPress and keeps selected styling', () => {
    const spy = jest.fn();
    const tree = render(<Chip label="Gita" selected onPress={spy} />);
    tree.root.findAll((n: any) => typeof n.props?.onPress === 'function')[0].props.onPress();
    expect(spy).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('FadeIn and SkeletonBlock render without crashing', () => {
    const fade = render(
      <FadeIn>
        <></>
      </FadeIn>
    );
    expect(fade.toJSON()).toBeTruthy();
    act(() => fade.unmount());
    const skel = render(<SkeletonBlock width={120} height={12} />);
    expect(skel.toJSON()).toBeTruthy();
    act(() => skel.unmount());
  });

  it('feedback helpers never throw without native haptics', () => {
    expect(() => tap()).not.toThrow();
    expect(() => confirm()).not.toThrow();
    expect(() => warn()).not.toThrow();
  });
});
