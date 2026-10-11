import type { Quote } from './quotes';

/**
 * Quote Library packs: curated bundles of quotes (one pack = many quotes).
 *
 * The free base set lives in src/data/quotes.ts (QUOTES). Library packs are
 * all premium-gated: free users see the pack list locked, premium users can
 * toggle packs into the daily/shuffle rotation. Validated by quotePacks.test.ts.
 */

export type QuotePackId = 'gita' | 'bible' | 'stoic';

export interface QuotePack {
  id: QuotePackId;
  /** Display name, e.g. "Bhagavad Gita". */
  name: string;
  /** Short source line shown under the name, e.g. "Scripture · Verse refs". */
  source: string;
  description: string;
  /** All library packs are premium (free users get the paywall). */
  premium: true;
  quotes: Quote[];
}

const gita: QuotePack = {
  id: 'gita',
  name: 'Bhagavad Gita',
  source: 'Scripture · Chapter · Verse',
  description: 'Duty, discipline and detachment from the Gita.',
  premium: true,
  quotes: [
    { id: 'gita_01', text: 'You have a right to your actions, but never to the fruits of your actions.', author: 'Bhagavad Gita 2.47' },
    { id: 'gita_02', text: 'The mind is restless and difficult to restrain, but it is subdued by practice.', author: 'Bhagavad Gita 6.35' },
    { id: 'gita_03', text: 'A person is made by their belief. As they believe, so they are.', author: 'Bhagavad Gita 17.3' },
    { id: 'gita_04', text: 'The soul is neither born, nor does it die.', author: 'Bhagavad Gita 2.20' },
    { id: 'gita_05', text: 'Calmness, gentleness, silence, self-restraint and purity — these are the disciplines of the mind.', author: 'Bhagavad Gita 17.16' },
    { id: 'gita_06', text: 'For one who has conquered the mind, the mind is the best of friends.', author: 'Bhagavad Gita 6.6' },
    { id: 'gita_07', text: 'There is neither this world, nor the world beyond, nor happiness for the one who doubts.', author: 'Bhagavad Gita 4.40' },
    { id: 'gita_08', text: 'From anger comes delusion; from delusion, confusion of memory.', author: 'Bhagavad Gita 2.63' },
    { id: 'gita_09', text: 'Better is one\u2019s own duty, though imperfect, than another\u2019s duty well performed.', author: 'Bhagavad Gita 3.35' },
    { id: 'gita_10', text: 'Whatever happened was good. Whatever is happening is good. Whatever will happen will also be good.', author: 'Bhagavad Gita' },
  ],
};

const bible: QuotePack = {
  id: 'bible',
  name: 'Bible',
  source: 'Scripture · Book Chapter:Verse',
  description: 'Strength, courage and endurance from the Bible.',
  premium: true,
  quotes: [
    { id: 'bible_01', text: 'I can do all things through Christ who strengthens me.', author: 'Philippians 4:13' },
    { id: 'bible_02', text: 'Be strong and courageous, for the Lord your God is with you wherever you go.', author: 'Joshua 1:9' },
    { id: 'bible_03', text: 'The Lord is my shepherd; I shall not want.', author: 'Psalm 23:1' },
    { id: 'bible_04', text: 'Be still, and know that I am God.', author: 'Psalm 46:10' },
    { id: 'bible_05', text: 'Let all that you do be done in love.', author: '1 Corinthians 16:14' },
    { id: 'bible_06', text: 'His mercies are new every morning.', author: 'Lamentations 3:23' },
    { id: 'bible_07', text: 'Do not be anxious about anything, but in everything present your requests to God.', author: 'Philippians 4:6' },
    { id: 'bible_08', text: 'Commit your work to the Lord, and your plans will be established.', author: 'Proverbs 16:3' },
    { id: 'bible_09', text: 'Run in such a way as to get the prize.', author: '1 Corinthians 9:24' },
    { id: 'bible_10', text: 'Let us run with endurance the race that is set before us.', author: 'Hebrews 12:1' },
  ],
};

const stoic: QuotePack = {
  id: 'stoic',
  name: 'Stoic Wisdom',
  source: 'Philosophy · Aurelius · Seneca · Epictetus',
  description: 'Control, composure and self-mastery from the Stoics.',
  premium: true,
  quotes: [
    { id: 'stoic_01', text: 'No man is free who is not master of himself.', author: 'Epictetus' },
    { id: 'stoic_02', text: 'It is not what happens to you, but how you react to it that matters.', author: 'Epictetus' },
    { id: 'stoic_03', text: 'The soul becomes dyed with the color of its thoughts.', author: 'Marcus Aurelius' },
    { id: 'stoic_04', text: 'If it is not right, do not do it. If it is not true, do not say it.', author: 'Marcus Aurelius' },
    { id: 'stoic_05', text: 'Luck is what happens when preparation meets opportunity.', author: 'Seneca' },
    { id: 'stoic_06', text: 'While we wait for life, life passes.', author: 'Seneca' },
    { id: 'stoic_07', text: 'Difficulties strengthen the mind, as labor does the body.', author: 'Seneca' },
    { id: 'stoic_08', text: 'He suffers more than necessary, who suffers before it is necessary.', author: 'Seneca' },
    { id: 'stoic_09', text: 'Don\u2019t explain your philosophy. Embody it.', author: 'Epictetus' },
    { id: 'stoic_10', text: 'You could leave life right now. Let that determine what you do and say and think.', author: 'Marcus Aurelius' },
  ],
};

export const QUOTE_PACKS: readonly QuotePack[] = [gita, bible, stoic];

export const QUOTE_PACK_IDS: readonly QuotePackId[] = QUOTE_PACKS.map((p) => p.id);

export const QUOTE_PACK_BY_ID: Map<QuotePackId, QuotePack> = new Map(
  QUOTE_PACKS.map((p) => [p.id, p])
);

/** Quote texts of the given packs, in pack order. Unknown ids are dropped. */
export function packQuoteTexts(ids: readonly string[]): string[] {
  return ids.flatMap((id) => QUOTE_PACK_BY_ID.get(id as QuotePackId)?.quotes.map((q) => q.text) ?? []);
}

/**
 * Full rotation pool: free base + customs, plus enabled pack quotes only for
 * premium users. Single helper so the daily quote and manual shuffle can
 * never disagree about what is unlocked.
 */
export function resolveQuotePool(
  base: readonly string[],
  customs: readonly string[],
  isPremium: boolean,
  enabledPackIds: readonly string[]
): string[] {
  if (!isPremium) return [...base, ...customs];
  return [...base, ...customs, ...packQuoteTexts(enabledPackIds)];
}
