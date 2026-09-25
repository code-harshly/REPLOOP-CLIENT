export interface Quote {
  id: string;
  text: string;
  author: string;
}

export const QUOTES: readonly Quote[] = [
  { id: 'quote_001', text: "Discipline equals freedom.", author: "Jocko Willink" },
  { id: 'quote_002', text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", author: "Aristotle" },
  { id: 'quote_003', text: "The iron never lies to you.", author: "Henry Rollins" },
  { id: 'quote_004', text: "Action cures fear.", author: "David J. Schwartz" },
  { id: 'quote_005', text: "Consistency is the foundation of progress.", author: "Unknown" },
  { id: 'quote_006', text: "Small disciplines repeated with consistency every day lead to great achievements gained slowly over time.", author: "John C. Maxwell" },
  { id: 'quote_007', text: "Effort is between you and you.", author: "Ray Lewis" },
  { id: 'quote_008', text: "Do not pray for an easy life, pray for the strength to endure a difficult one.", author: "Bruce Lee" },
  { id: 'quote_009', text: "What hurts today makes you stronger tomorrow.", author: "Jay Cutler" },
  { id: 'quote_010', text: "Focus on the work, not the outcome.", author: "Marcus Aurelius" },
  { id: 'quote_011', text: "The resistance that you fight physically in the gym and the resistance that you fight in life can only build a strong character.", author: "Arnold Schwarzenegger" },
  { id: 'quote_012', text: "Strength does not come from winning. Your struggles develop your strengths.", author: "Arnold Schwarzenegger" },
  { id: 'quote_013', text: "No citizen has a right to be an amateur in the matter of physical training.", author: "Socrates" },
  { id: 'quote_014', text: "Waste no more time arguing what a good man should be. Be one.", author: "Marcus Aurelius" },
  { id: 'quote_015', text: "The impediment to action advances action. What stands in the way becomes the way.", author: "Marcus Aurelius" },
  { id: 'quote_016', text: "You have power over your mind - not outside events. Realize this, and you will find strength.", author: "Marcus Aurelius" },
  { id: 'quote_017', text: "Self-control is strength. Right thought is mastery. Calmness is power.", author: "James Allen" },
  { id: 'quote_018', text: "Show up even when you don't feel like it.", author: "David Goggins" },
  { id: 'quote_019', text: "The standard you walk past is the standard you accept.", author: "David Morrison" },
  { id: 'quote_020', text: "Simplicity of life, even the barest, is not a misery, but the very condition of mastery.", author: "Seneca" },
  { id: 'quote_021', text: "First say to yourself what you would be; and then do what you have to do.", author: "Epictetus" },
  { id: 'quote_022', text: "Quality is not an act, it is a habit.", author: "Will Durant" },
  { id: 'quote_023', text: "It is a shame for a man to grow old without seeing the beauty and strength of which his body is capable.", author: "Socrates" },
  { id: 'quote_024', text: "Suffer the pain of discipline or suffer the pain of regret.", author: "Jim Rohn" },
  { id: 'quote_025', text: "Hard work beats talent when talent fails to work hard.", author: "Tim Notke" },
  { id: 'quote_026', text: "Results happen over time, not overnight. Work hard, stay consistent, and be patient.", author: "Dwayne Johnson" },
  { id: 'quote_027', text: "Look in the mirror. That's your competition.", author: "John Cena" },
  { id: 'quote_028', text: "The only bad workout is the one that didn't happen.", author: "Fitness Proverb" },
  { id: 'quote_029', text: "Physical strength builds mental resilience.", author: "Unknown" },
  { id: 'quote_030', text: "The pain you feel today will be the strength you feel tomorrow.", author: "Unknown" },
  { id: 'quote_031', text: "Do the work in the dark to shine in the light.", author: "Kobe Bryant" },
  { id: 'quote_032', text: "Success isn't always about greatness. It's about consistency. Consistent hard work leads to success.", author: "Dwayne Johnson" },
  { id: 'quote_033', text: "Don't count the days, make the days count.", author: "Muhammad Ali" },
  { id: 'quote_034', text: "There are no shortcuts - everything is reps, reps, reps.", author: "Arnold Schwarzenegger" },
  { id: 'quote_035', text: "Earn your rest through effort.", author: "Unknown" },
  { id: 'quote_036', text: "Patience, persistence and perspiration make an unbeatable combination for success.", author: "Napoleon Hill" },
  { id: 'quote_037', text: "Build the machine from the inside out.", author: "Dan John" },
  { id: 'quote_038', text: "Demand more of yourself than anyone else could ever expect.", author: "Tony Robbins" },
  { id: 'quote_039', text: "Mastery requires patience and relentless pursuit.", author: "Robert Greene" },
  { id: 'quote_040', text: "The weight remains constant; it is your capacity that expands.", author: "Iron Proverb" },
  { id: 'quote_041', text: "Stay hungry. Stay humble.", author: "Arnold Schwarzenegger" },
  { id: 'quote_042', text: "The struggle you're in today is developing the strength you need for tomorrow.", author: "Robert Tew" },
  { id: 'quote_043', text: "Form first. Intensity follows.", author: "Mark Rippetoe" },
  { id: 'quote_044', text: "Never sacrifice posture for load.", author: "Stuart McGill" },
  { id: 'quote_045', text: "Leave your ego at the door.", author: "Ed Coan" },
  { id: 'quote_046', text: "Tough times never last, but tough people do.", author: "Robert H. Schuller" },
  { id: 'quote_047', text: "Routine in training produces freedom in performance.", author: "Unknown" },
  { id: 'quote_048', text: "Great works are performed not by strength, but by perseverance.", author: "Samuel Johnson" },
  { id: 'quote_049', text: "Be stronger than your excuses.", author: "Unknown" },
  { id: 'quote_050', text: "Energy flows where attention goes.", author: "Tony Robbins" },
  { id: 'quote_051', text: "Focus on the process and trust the adaptation.", author: "Pavel Tsatsouline" },
  { id: 'quote_052', text: "The body achieves what the mind believes.", author: "Napoleon Hill" },
  { id: 'quote_053', text: "True strength is quiet confidence.", author: "Unknown" },
  { id: 'quote_054', text: "Lift with purpose, eat with intention, rest with discipline.", author: "Athlete Creed" },
  { id: 'quote_055', text: "Progress is earned one set at a time.", author: "Unknown" },
  { id: 'quote_056', text: "Treat every rep as an opportunity for precision.", author: "Jim Wendler" },
  { id: 'quote_057', text: "Do what needs to be done, regardless of how you feel.", author: "Jocko Willink" },
  { id: 'quote_058', text: "The bar is indifferent to feelings. Pull.", author: "Louie Simmons" },
  { id: 'quote_059', text: "Quiet the noise. Execute the set.", author: "Unknown" },
  { id: 'quote_060', text: "Every single plate earned through labor.", author: "Ronnie Coleman" },
  { id: 'quote_061', text: "No drama, just volume.", author: "Chad Nicholls" },
  { id: 'quote_062', text: "Build the foundation deep enough to support the tower.", author: "Unknown" },
  { id: 'quote_063', text: "Patience under tension.", author: "Unknown" },
  { id: 'quote_064', text: "A champion is defined not by their wins, but by how they recover from their falls.", author: "Serena Williams" },
  { id: 'quote_065', text: "Dedication is not an emotion; it is an obligation to oneself.", author: "Dorian Yates" },
  { id: 'quote_066', text: "Do not let comfort rob you of your potential.", author: "David Goggins" },
  { id: 'quote_067', text: "Iron sharpens iron.", author: "Proverbs 27:17" },
  { id: 'quote_068', text: "Precision in form, honesty in loading.", author: "Charles Poliquin" },
  { id: 'quote_069', text: "No applause needed. The logbook knows.", author: "Unknown" },
  { id: 'quote_070', text: "You cannot cheat the bar.", author: "Mark Rippetoe" },
  { id: 'quote_071', text: "Turn sweat into standard.", author: "Unknown" },
  { id: 'quote_072', text: "Momentum starts with the first rep.", author: "James Clear" },
  { id: 'quote_073', text: "He who has a why to live can bear almost any how.", author: "Friedrich Nietzsche" },
  { id: 'quote_074', text: "Conquer yourself before you try to conquer the world.", author: "Descartes" },
  { id: 'quote_075', text: "Calm mind, steady hands, forceful contraction.", author: "Unknown" },
  { id: 'quote_076', text: "Progressive overload is the law of nature.", author: "Milo of Croton" },
  { id: 'quote_077', text: "Adaptation follows demand.", author: "Hans Selye" },
  { id: 'quote_078', text: "Work until your idols become your peers.", author: "Unknown" },
  { id: 'quote_079', text: "Control the eccentric. Explode the concentric.", author: "Dr. Mike Israetel" },
  { id: 'quote_080', text: "A disciplined routine eliminates decision fatigue.", author: "Unknown" },
  { id: 'quote_081', text: "Fuel the body you want, not the body you have.", author: "Unknown" },
  { id: 'quote_082', text: "Small daily improvements over time lead to stunning results.", author: "Robin Sharma" },
  { id: 'quote_083', text: "Earn your self-respect in the rack.", author: "Unknown" },
  { id: 'quote_084', text: "Quiet execution speaks loudest.", author: "Unknown" },
  { id: 'quote_085', text: "The heaviest weight is the one never attempted.", author: "Unknown" },
  { id: 'quote_086', text: "Train smart, train hard, train consistently.", author: "Unknown" },
  { id: 'quote_087', text: "Respect the warmup. Own the working set.", author: "Unknown" },
  { id: 'quote_088', text: "Never mistake motion for progress.", author: "Ernest Hemingway" },
  { id: 'quote_089', text: "Relentless forward momentum.", author: "Tim Grover" },
  { id: 'quote_090', text: "What gets measured gets managed.", author: "Peter Drucker" },
  { id: 'quote_091', text: "Accountability begins with the log.", author: "Unknown" },
  { id: 'quote_092', text: "Your potential is determined by your daily habits.", author: "James Clear" },
  { id: 'quote_093', text: "Keep your standards higher than anyone else expects.", author: "Unknown" },
  { id: 'quote_094', text: "The log never lies.", author: "Unknown" },
  { id: 'quote_095', text: "Show up. Execute. Repeat.", author: "Athlete Creed" },
  { id: 'quote_096', text: "Physical discipline is the root of mental composure.", author: "Unknown" },
  { id: 'quote_097', text: "Clear mind. Pure intention.", author: "Unknown" },
  { id: 'quote_098', text: "There is no finish line, only a continuous pursuit.", author: "Unknown" },
  { id: 'quote_099', text: "Own the journey. Respect the craft.", author: "Unknown" },
  { id: 'quote_100', text: "Ain't nothing to it but to do it.", author: "Ronnie Coleman" }
];

/**
 * Fast lookup: quote text (trimmed) -> full Quote object.
 * Single source of truth for text -> author resolution.
 */
const QUOTE_BY_TEXT = new Map<string, Quote>(QUOTES.map(q => [q.text.trim(), q]));

/**
 * Get the full Quote object for a given text, if it exists in the dataset.
 */
export function getQuoteByText(text: string): Quote | undefined {
  if (!text) return undefined;
  return QUOTE_BY_TEXT.get(text.trim());
}

/**
 * Get the author for a given quote text from the dataset.
 * Falls back to parsing embedded "—" / " - " separators, then 'Unknown'.
 */
export function getQuoteAuthor(rawText: string): string {
  if (!rawText) return '';
  const trimmed = rawText.trim();
  const found = QUOTE_BY_TEXT.get(trimmed);
  if (found) return found.author;

  if (trimmed.includes('—')) {
    const parts = trimmed.split('—');
    return parts.slice(1).join('—').trim() || 'Unknown';
  }
  if (trimmed.includes(' - ')) {
    const parts = trimmed.split(' - ');
    return parts.slice(1).join(' - ').trim() || 'Unknown';
  }
  return 'Unknown';
}

/**
 * Split a raw stored string into { text, author } using the dataset as
 * the single source of truth. Handles:
 *  - exact dataset matches (author from QUOTES)
 *  - embedded "text — author" / "text - author" custom quotes
 *  - plain custom quotes (author 'Unknown')
 */
export function parseQuoteText(rawQuote: string): { text: string; author: string } {
  if (!rawQuote) return { text: 'Tap to set your daily motivation.', author: '' };
  const trimmed = rawQuote.trim();

  const found = QUOTE_BY_TEXT.get(trimmed);
  if (found) {
    return { text: found.text, author: found.author };
  }

  if (trimmed.includes('—')) {
    const parts = trimmed.split('—');
    return { text: parts[0].trim(), author: parts.slice(1).join('—').trim() || 'Unknown' };
  }
  if (trimmed.includes(' - ')) {
    const parts = trimmed.split(' - ');
    return { text: parts[0].trim(), author: parts.slice(1).join(' - ').trim() || 'Unknown' };
  }

  return { text: trimmed, author: 'Unknown' };
}

/**
 * Array of quote text strings for backwards-compatibility with existing screens
 */
export const MOTIVATIONAL_QUOTES: string[] = QUOTES.map(q => q.text);

/**
 * Get a random quote string
 */
export function getRandomQuote(): string {
  const index = Math.floor(Math.random() * QUOTES.length);
  return QUOTES[index].text;
}

/**
 * Get a random full Quote object
 */
export function getRandomQuoteObject(): Quote {
  const index = Math.floor(Math.random() * QUOTES.length);
  return QUOTES[index];
}
