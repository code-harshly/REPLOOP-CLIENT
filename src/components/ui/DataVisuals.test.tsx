import { act, create } from 'react-test-renderer';
import { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { ThemeProvider } from '../../theme/tokens';
import { PRLineChart } from './DataVisuals';

describe('PRLineChart', () => {
  it('uses the RepLoop cyan accent for the series and point outlines', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <ThemeProvider>
          <PRLineChart
            unit="kg"
            data={[
              { date: '2026-01-01', value: 80 },
              { date: '2026-01-08', value: 82 },
            ]}
          />
        </ThemeProvider>,
      );
    });

    expect(tree!.root.findByType(Polyline).props.stroke).toBe('#00B4D8');
    expect(tree!.root.findAllByType(Circle).map((point) => point.props.stroke)).toEqual([
      '#00B4D8',
      '#00B4D8',
    ]);
    act(() => tree!.unmount());
  });

  it('uses neutral monochrome colors when requested', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <ThemeProvider>
          <PRLineChart
            unit="kg"
            monochrome
            data={[
              { date: 'Set 1', value: 80 },
              { date: 'Set 2', value: 82 },
            ]}
          />
        </ThemeProvider>,
      );
    });

    expect(tree!.root.findByType(Polyline).props.stroke).toBe('#FFFFFF');
    expect(tree!.root.findAllByType(Circle).map((point) => point.props.stroke)).toEqual([
      '#FFFFFF',
      '#FFFFFF',
    ]);
    expect(tree!.root.findAllByType(Circle).map((point) => point.props.fill)).toEqual([
      '#000000',
      '#000000',
    ]);
    expect(tree!.root.findAllByType(Line).map((line) => line.props.stroke)).toEqual([
      '#292929',
      '#292929',
      '#292929',
    ]);
    expect(tree!.root.findAllByType(SvgText).every((label) => label.props.fill === '#A0A0A0'))
      .toBe(true);
    act(() => tree!.unmount());
  });
});
