export type PaywallTheme = 'light' | 'dark';

export interface PaywallPalette {
  primary: string;
  primaryInk: string;
  heroBg: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  badgeVersion: string;
  sheetBg: string;
  sheetBorderTop: string;
  floatingBarBg: string;
  floatingBarBorder: string;
  toggleLabel: string;
  standardBadgeBg: string;
  standardBadgeText: string;
  switchTrackOff: string;
  priceText: string;
  priceUnit: string;
  footerPillBg: string;
  footerPillBorder: string;
  footerPillText: string;
  modalCardBg: string;
  modalCardBorder: string;
  modalTitle: string;
  modalBody: string;
  modalMuted: string;
  modalInputBg: string;
  modalInputBorder: string;
  modalSecondaryBorder: string;
}

export function getPaywallPalette(theme: PaywallTheme): PaywallPalette {
  if (theme === 'dark') {
    return {
      primary: '#00b4d8',
      primaryInk: '#021820',
      heroBg: '#000000',
      badgeBg: '#0d0d0d',
      badgeBorder: 'rgba(0, 180, 216, 0.75)',
      badgeText: '#ffffff',
      badgeVersion: '#90e0ef',
      sheetBg: '#000000',
      sheetBorderTop: 'rgba(0, 180, 216, 0.35)',
      floatingBarBg: '#161B1E',
      floatingBarBorder: '#303A40',
      toggleLabel: '#ffffff',
      standardBadgeBg: '#252D32',
      standardBadgeText: '#D4DDE1',
      switchTrackOff: 'rgba(255,255,255,0.25)',
      priceText: '#ffffff',
      priceUnit: '#a3a3a3',
      footerPillBg: '#0d0d0d',
      footerPillBorder: 'rgba(255, 255, 255, 0.16)',
      footerPillText: '#d4d4d4',
      modalCardBg: '#0a0a0a',
      modalCardBorder: 'rgba(255, 255, 255, 0.15)',
      modalTitle: '#ffffff',
      modalBody: '#d4d4d4',
      modalMuted: '#a3a3a3',
      modalInputBg: '#000000',
      modalInputBorder: 'rgba(255, 255, 255, 0.18)',
      modalSecondaryBorder: 'rgba(255, 255, 255, 0.18)',
    };
  }

  return {
    primary: '#00b4d8',
    primaryInk: '#021820',
    heroBg: '#031016',
    badgeBg: '#ffffff',
    badgeBorder: 'rgba(0, 180, 216, 0.75)',
    badgeText: '#0f172a',
    badgeVersion: '#64748b',
    sheetBg: '#ffffff',
    sheetBorderTop: 'transparent',
    floatingBarBg: '#F8FAFC',
    floatingBarBorder: '#D9DEE5',
    toggleLabel: '#111827',
    standardBadgeBg: '#EEF1F4',
    standardBadgeText: '#64748B',
    switchTrackOff: '#CBD5E1',
    priceText: '#111827',
    priceUnit: '#64748b',
    footerPillBg: '#ffffff',
    footerPillBorder: '#e2e8f0',
    footerPillText: '#64748b',
    modalCardBg: '#ffffff',
    modalCardBorder: '#e2e8f0',
    modalTitle: '#0f172a',
    modalBody: '#475569',
    modalMuted: '#64748b',
    modalInputBg: '#ffffff',
    modalInputBorder: '#cbd5e1',
    modalSecondaryBorder: '#cbd5e1',
  };
}
