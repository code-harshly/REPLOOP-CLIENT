import { QUOTE_PACKS, QUOTE_PACK_BY_ID, packQuoteTexts, resolveQuotePool } from './quotePacks';
import { MOTIVATIONAL_QUOTES } from './quotes';

describe('quotePacks', () => {
  it('ships the three launch packs, all premium', () => {
    expect(QUOTE_PACKS.map((p) => p.id)).toEqual(['gita', 'bible', 'stoic']);
    for (const pack of QUOTE_PACKS) {
      expect(pack.premium).toBe(true);
      expect(pack.name).toBeTruthy();
      expect(pack.description).toBeTruthy();
    }
  });

  it('bundles ~10 quotes per pack with ids, texts and attributions', () => {
    for (const pack of QUOTE_PACKS) {
      expect(pack.quotes.length).toBeGreaterThanOrEqual(10);
      for (const q of pack.quotes) {
        expect(q.id).toBeTruthy();
        expect(q.text.trim().length).toBeGreaterThan(0);
        expect(q.author.trim().length).toBeGreaterThan(0);
      }
      const ids = pack.quotes.map((q) => q.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    const allIds = QUOTE_PACKS.flatMap((p) => p.quotes.map((q) => q.id));
    expect(new Set(allIds).size).toBe(allIds.length);
  });

  it('does not duplicate free base texts (pool-safe)', () => {
    const base = new Set(MOTIVATIONAL_QUOTES.map((t) => t.trim()));
    for (const pack of QUOTE_PACKS) {
      for (const q of pack.quotes) {
        expect(base.has(q.text.trim())).toBe(false);
      }
    }
  });

  it('packQuoteTexts resolves known packs in order and drops unknown ids', () => {
    const texts = packQuoteTexts(['gita', 'nope', 'bible']);
    const gitaCount = QUOTE_PACK_BY_ID.get('gita')!.quotes.length;
    const bibleCount = QUOTE_PACK_BY_ID.get('bible')!.quotes.length;
    expect(texts).toHaveLength(gitaCount + bibleCount);
    expect(texts[0]).toBe(QUOTE_PACK_BY_ID.get('gita')!.quotes[0].text);
  });
});

describe('resolveQuotePool', () => {
  const base = ['base one', 'base two'];
  const customs = ['mine'];

  it('free users get base + customs only, even with packs enabled', () => {
    expect(resolveQuotePool(base, customs, false, ['gita', 'bible', 'stoic'])).toEqual([
      'base one',
      'base two',
      'mine',
    ]);
  });

  it('premium users get enabled packs appended in order', () => {
    const pool = resolveQuotePool(base, customs, true, ['stoic']);
    const stoicTexts = QUOTE_PACK_BY_ID.get('stoic')!.quotes.map((q) => q.text);
    expect(pool).toEqual(['base one', 'base two', 'mine', ...stoicTexts]);
  });

  it('premium with no packs enabled equals the free pool', () => {
    expect(resolveQuotePool(base, customs, true, [])).toEqual(['base one', 'base two', 'mine']);
  });
});
