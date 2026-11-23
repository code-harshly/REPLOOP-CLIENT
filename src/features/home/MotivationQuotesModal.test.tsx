import { act, create } from 'react-test-renderer';
import { StyleSheet, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { MotivationQuotesModal } from './MotivationQuotesModal';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('MotivationQuotesModal', () => {
  it('renders the premium quote-library cards', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <SafeAreaProvider initialMetrics={METRICS}>
          <ThemeProvider>
            <MotivationQuotesModal
              isOpen
              onClose={() => {}}
              currentQuote="Stay disciplined. — REPLOOP"
              customQuotes={[]}
              onAddCustomQuote={() => {}}
              onDeleteCustomQuote={() => {}}
              onSelectCustomQuote={() => {}}
              onNextQuote={() => {}}
              isPremium
              enabledPackIds={[]}
              onTogglePack={() => {}}
              onFeaturePackQuote={() => {}}
              onOpenPremium={() => {}}
            />
          </ThemeProvider>
        </SafeAreaProvider>,
      );
    });
    expect(JSON.stringify(tree!.toJSON())).toContain('Bhagavad Gita');

    const quoteInput = tree!.root.findByType(TextInput);
    act(() => quoteInput.props.onFocus());
    expect(StyleSheet.flatten(quoteInput.props.style).borderColor).toBe('#00B4D8');

    act(() => tree!.unmount());
  });
});
