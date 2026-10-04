import React from 'react';
import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { safeStorage } from '../../storage/storageAdapter';
import { ThemeProvider, DARK_THEME, LIGHT_THEME } from '../../theme/tokens';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Dimensions, Keyboard } from 'react-native';
import { AnchoredMenu, BottomSheet, Dialog } from './Modals';

/**
 * Regression cover for the "profile menu turns the screen solid black" report.
 *
 * The scrim was `backgroundColor: '#000000'` at full opacity and hardcoded, so
 * opening the menu painted opaque black across the whole Modal window and hid
 * the dashboard behind it — in both light and dark mode, because the colour
 * ignored the theme entirely.
 *
 * The second defect: `anchorRef` was accepted but never destructured, so the
 * "anchored" menu ignored its trigger and always rendered at a fixed spot.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

/** Mirrors the component's own constants so the clamp is asserted, not guessed. */
const MENU_WIDTH = 192;
const MENU_GAP = 8;

const ITEMS = [
  { label: 'Profile', onPress: () => {} },
  { label: 'Settings', onPress: () => {} },
  { label: 'Logout', onPress: () => {}, destructive: true },
];

/** Alpha of a colour string, or 1 for a 6-digit hex (i.e. fully opaque). */
const alphaOf = (color: string): number => {
  const m = color.match(/^rgba?\(([^)]+)\)$/);
  if (!m) return 1;
  const parts = m[1].split(',').map((p) => p.trim());
  return parts.length === 4 ? parseFloat(parts[3]) : 1;
};

const hostNodes = (node: any, out: any[] = []): any[] => {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((c) => hostNodes(c, out)); return out; }
  if (typeof node.type === 'string') out.push(node);
  hostNodes(node.children, out);
  return out;
};

const flat = (style: any, acc: Record<string, any> = {}): Record<string, any> => {
  if (!style) return acc;
  if (Array.isArray(style)) { style.forEach((s) => flat(s, acc)); return acc; }
  if (typeof style === 'object') Object.assign(acc, style);
  return acc;
};

/**
 * ThemeProvider resolves its mode from device storage, so seeding the stored
 * preference is the way to exercise both themes through the real code path.
 */
const THEME_STORAGE_KEY = 'reploop_device_theme_mode';

const render = async (ui: React.ReactElement, theme: 'light' | 'dark' = 'light') => {
  await safeStorage.setItem(THEME_STORAGE_KEY, theme);
  let tree: any;
  await act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>{ui}</ThemeProvider>
      </SafeAreaProvider>
    );
  });
  return tree;
};

/** The full-screen scrim is the first absolutely-positioned host view. */
const scrimOf = (tree: any) => {
  const nodes = hostNodes(tree.toJSON());
  const withAbsolute = nodes.find((n) => {
    const st = flat(n.props?.style);
    return st.position === 'absolute' && st.top === 0 && st.left === 0;
  });
  return withAbsolute ? flat(withAbsolute.props.style) : undefined;
};

describe('AnchoredMenu scrim', () => {
  it('is translucent in light mode, so the dashboard stays visible', async () => {
    const tree = await render(<AnchoredMenu isOpen onClose={() => {}} items={ITEMS} />, 'light');
    const scrim = scrimOf(tree);
    expect(scrim).toBeDefined();
    expect(scrim!.backgroundColor).toBe(LIGHT_THEME.scrim);
    expect(alphaOf(scrim!.backgroundColor)).toBeLessThan(1);
    expect(alphaOf(scrim!.backgroundColor)).toBeGreaterThan(0);
  });

  it('is translucent in dark mode too', async () => {
    const tree = await render(<AnchoredMenu isOpen onClose={() => {}} items={ITEMS} />, 'dark');
    const scrim = scrimOf(tree);
    expect(scrim!.backgroundColor).toBe(DARK_THEME.scrim);
    expect(alphaOf(scrim!.backgroundColor)).toBeLessThan(1);
  });

  it('never paints an opaque black scrim in either theme', async () => {
    for (const theme of ['light', 'dark'] as const) {
      const tree = await render(<AnchoredMenu isOpen onClose={() => {}} items={ITEMS} />, theme);
      const scrim = scrimOf(tree)!;
      expect(scrim.backgroundColor).not.toMatch(/^#000000$/i);
      expect(scrim.backgroundColor).not.toBe('rgba(0, 0, 0, 1)');
    }
  });

  it('still renders every menu item', async () => {
    const tree = await render(<AnchoredMenu isOpen onClose={() => {}} items={ITEMS} />);
    const labels = hostNodes(tree.toJSON())
      .filter((n) => n.type === 'Text')
      .map((n) => n.children?.[0])
      .filter(Boolean);
    expect(labels).toEqual(expect.arrayContaining(['Profile', 'Settings', 'Logout']));
  });
});

describe('AnchoredMenu positioning', () => {
  const anchor = (x: number, y: number, w: number, h: number) => {
    const ref: any = { current: { measureInWindow: (cb: any) => cb(x, y, w, h) } };
    return ref;
  };

  const menuOf = (tree: any) =>
    hostNodes(tree.toJSON()).find((n) => flat(n.props?.style).borderRadius === 20);

  it('right-aligns with the anchor and sits below it', async () => {
    const windowWidth = Dimensions.get('window').width;
    const x = 300, y = 100, w = 40, h = 40;
    const ref = anchor(x, y, w, h);
    const tree = await render(<AnchoredMenu isOpen onClose={() => {}} items={ITEMS} anchorRef={ref} />);
    const menu = flat(menuOf(tree).props.style);

    // The menu's right edge must land on the anchor's right edge. `right` is an
    // inset from the parent's right edge, while measureInWindow reports from
    // the left — so the expected value is the window width minus the anchor's
    // right edge, NOT the anchor's right edge itself.
    const anchorRightFromLeft = x + w;
    expect(windowWidth - menu.right).toBe(anchorRightFromLeft);
    expect(menu.right).toBe(windowWidth - anchorRightFromLeft);

    // `top` shares the anchor's coordinate space, so it maps straight across.
    expect(menu.top).toBe(y + h + MENU_GAP);
  });

  it('appears top-right for a top-right trigger, as the avatar is', async () => {
    // Mirrors the real call site: the avatar sits in the header's top-right, so
    // the menu must hug the right edge, not drift to the left of the screen.
    const windowWidth = Dimensions.get('window').width;
    const avatarW = 36, avatarRight = windowWidth - 16;
    const ref = anchor(avatarRight - avatarW, 100, avatarW, avatarW);
    const tree = await render(<AnchoredMenu isOpen onClose={() => {}} items={ITEMS} anchorRef={ref} />);
    const menu = flat(menuOf(tree).props.style);

    // Right edge of the menu == right edge of the avatar, i.e. a small inset
    // from the screen edge rather than half-way across.
    expect(windowWidth - menu.right).toBe(avatarRight);
    expect(menu.right).toBe(windowWidth - avatarRight);
    expect(menu.right).toBeLessThan(windowWidth / 3);
    // And the whole menu is on screen.
    expect(windowWidth - menu.right - MENU_WIDTH).toBeGreaterThanOrEqual(0);
  });

  it('clamps to the right edge when the anchor is partly off-screen', async () => {
    const windowWidth = Dimensions.get('window').width;
    // Anchor wider than the gap allows, pushing its right edge past the screen.
    const ref = anchor(windowWidth - 10, 60, 40, 40);
    const tree = await render(<AnchoredMenu isOpen onClose={() => {}} items={ITEMS} anchorRef={ref} />);
    const menu = flat(menuOf(tree).props.style);
    // Clamped to the inset minimum, and the menu still fits horizontally.
    expect(menu.right).toBe(MENU_GAP);
    expect(windowWidth - menu.right - MENU_WIDTH).toBeGreaterThanOrEqual(0);
  });

  it('clamps to the screen instead of overflowing off the right edge', async () => {
    const windowWidth = Dimensions.get('window').width;
    // Anchor far enough right that the unclamped position would overflow.
    const ref = anchor(windowWidth - 10, 60, 40, 40);
    const tree = await render(<AnchoredMenu isOpen onClose={() => {}} items={ITEMS} anchorRef={ref} />);
    const menu = flat(menuOf(tree).props.style);
    expect(menu.right).toBeLessThanOrEqual(windowWidth - MENU_WIDTH - MENU_GAP);
    expect(menu.right).toBeGreaterThanOrEqual(MENU_GAP);
  });

  it('falls back to a sane corner when no anchor is supplied', async () => {
    const tree = await render(<AnchoredMenu isOpen onClose={() => {}} items={ITEMS} />);
    const menu = flat(menuOf(tree).props.style);
    expect(typeof menu.right).toBe('number');
    expect(typeof menu.top).toBe('number');
    expect(menu.top).toBeGreaterThanOrEqual(0);
  });
});

describe('backdrop style definition', () => {
  it('carries no backgroundColor of its own', () => {
    // The behaviour assertions above pass even if someone re-adds an opaque
    // fill here, because the per-call-site tokens.scrim overrides it. Pin the
    // root cause too: the shared backdrop must not hardcode a colour.
    const src = readFileSync(path.join(__dirname, 'Modals.tsx'), 'utf8');
    const block = src.slice(src.indexOf('  backdrop: {'), src.indexOf('  bottomSheetContainer:'));
    expect(block).toBeTruthy();
    expect(block).not.toMatch(/backgroundColor/);
  });
});

describe('BottomSheet keyboard avoidance', () => {
  const listeners: Record<string, (event?: unknown) => void> = {};
  let spy: jest.SpyInstance;

  beforeEach(() => {
    for (const k of Object.keys(listeners)) delete listeners[k];
    spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, cb: (event?: unknown) => void) => {
      listeners[event] = cb;
      return { remove: jest.fn() };
    }) as any);
  });

  afterEach(() => {
    spy.mockRestore();
  });

  const sheetHeightOf = (tree: any): number => {
    const container = hostNodes(tree.toJSON()).find(
      (n) => flat(n.props?.style).borderTopLeftRadius === 24
    );
    return flat(container.props.style).height;
  };

  const fireKeyboard = (height: number) => {
    const showKey = Object.keys(listeners).find((k) => k.toLowerCase().includes('show'));
    const hideKey = Object.keys(listeners).find((k) => k.toLowerCase().includes('hide'));
    expect(showKey).toBeTruthy();
    expect(hideKey).toBeTruthy();
    act(() => {
      if (height > 0) listeners[showKey!]({ endCoordinates: { height } });
      else listeners[hideKey!]();
    });
  };

  it('shrinks the sheet while the keyboard is open so inputs stay visible', async () => {
    const tree = await render(
      <BottomSheet isOpen onClose={() => {}} title="Search">
        <></>
      </BottomSheet>
    );
    const full = sheetHeightOf(tree);
    expect(full).toBeGreaterThan(320);

    fireKeyboard(300);
    expect(sheetHeightOf(tree)).toBe(full - 300);

    act(() => tree.unmount());
  });

  it('restores full height when the keyboard closes', async () => {
    const tree = await render(
      <BottomSheet isOpen onClose={() => {}} title="Search">
        <></>
      </BottomSheet>
    );
    const full = sheetHeightOf(tree);
    fireKeyboard(300);
    expect(sheetHeightOf(tree)).toBeLessThan(full);
    fireKeyboard(0);
    expect(sheetHeightOf(tree)).toBe(full);

    act(() => tree.unmount());
  });

  it('never shrinks below a usable minimum', async () => {
    const tree = await render(
      <BottomSheet isOpen onClose={() => {}} title="Search">
        <></>
      </BottomSheet>
    );
    fireKeyboard(5000);
    expect(sheetHeightOf(tree)).toBe(320);

    act(() => tree.unmount());
  });
});

describe('BottomSheet side margins', () => {
  const containerOf = (tree: any) =>
    hostNodes(tree.toJSON()).find((n) => flat(n.props?.style).borderTopLeftRadius === 24);

  it('stays edge-to-edge by default', async () => {
    const tree = await render(
      <BottomSheet isOpen onClose={() => {}} title="Sheet">
        <></>
      </BottomSheet>
    );
    const style = flat(containerOf(tree).props.style);
    expect(style.marginHorizontal).toBeUndefined();
    expect(style.borderRadius).toBeUndefined();
    act(() => tree.unmount());
  });

  it('floats with side margins when sideMargin is set', async () => {
    const tree = await render(
      <BottomSheet isOpen onClose={() => {}} title="Sheet" sideMargin={12}>
        <></>
      </BottomSheet>
    );
    const style = flat(containerOf(tree).props.style);
    expect(style.marginHorizontal).toBe(12);
    expect(style.borderRadius).toBe(24);
    expect(style.borderWidth).toBe(1);
    expect(style.marginBottom).toBeGreaterThanOrEqual(12);
    act(() => tree.unmount());
  });
});

describe('Dialog scrim', () => {
  it('is translucent, not opaque black', async () => {
    const tree = await render(
      <Dialog isOpen onClose={() => {}} title="T" onConfirm={() => {}}>
        <></>
      </Dialog>
    );
    const scrim = scrimOf(tree);
    expect(scrim).toBeDefined();
    expect(alphaOf(scrim!.backgroundColor)).toBeLessThan(1);
  });
});
