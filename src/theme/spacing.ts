/**
 * Unified Spacing System for Reploop
 * All values are multiples of 4px for mathematical consistency.
 */

export const SPACING = {
  xs: 4,        // Icon gaps, tiny nudges
  sm: 8,        // Related item spacing
  md: 12,       // Element spacing within a section
  lg: 16,       // Card padding, section gaps (primary unit)
  xl: 20,       // Large section gaps
  xxl: 24,      // Extra-large breathing room
  xxxl: 32,     // Hero / header spacing

  // Semantic aliases
  screenPadding: 16,   // Horizontal screen edge padding
  cardPadding: 16,     // Card internal padding
  sectionGap: 16,      // Gap between major sections
  elementGap: 12,      // Gap between elements within a section
  minorGap: 8,         // Gap between tightly related items
} as const;

export const BORDER_RADIUS = {
  sm: 8,        // Small UI elements (tags, inputs, badges)
  md: 12,       // Buttons, chips
  lg: 16,       // Cards (primary)
  xl: 20,       // Premium / hero cards
  full: 999,    // Pills, avatars, circular elements
} as const;

export const SHADOWS = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  light: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  medium: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
} as const;
