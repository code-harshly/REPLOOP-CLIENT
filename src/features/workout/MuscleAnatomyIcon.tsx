import React from 'react';
import { View } from 'react-native';
import Svg, { Path, Circle, Ellipse, Line, Rect } from 'react-native-svg';

interface MuscleAnatomyIconProps {
  muscle: string; // 'Bicep' | 'Back' | 'Squat' | 'Quads' | 'Hamstring' | 'Chest' | 'Triceps' | 'Front delts' | 'Side delts' | etc.
  size?: number;
  highlightColor?: string;
  baseColor?: string;
}

export const MuscleAnatomyIcon: React.FC<MuscleAnatomyIconProps> = ({
  muscle,
  size = 54,
  highlightColor = '#000000',
  baseColor = '#EEEEEE',
}) => {
  const norm = (muscle || '').toLowerCase().trim();

  const isBiceps = norm.includes('bicep') || (norm.includes('arm') && !norm.includes('tricep'));
  const isBack = norm.includes('back') || norm.includes('lat') || norm.includes('trap') || norm.includes('rhomboid');
  const isSquatOrQuads = norm.includes('squat') || norm.includes('quad') || norm.includes('thigh') || (norm.includes('leg') && !norm.includes('hamstring') && !norm.includes('calf') && !norm.includes('glute'));
  const isHamstrings = norm.includes('hamstring') || norm.includes('glute') || norm.includes('rdl') || norm.includes('posterior');
  const isChest = norm.includes('chest') || norm.includes('pec');
  const isTriceps = norm.includes('tricep');
  const isRearDelts = norm.includes('rear delt') || norm.includes('posterior delt');
  const isSideDelts = norm.includes('side delt') || norm.includes('lateral');
  const isFrontDelts = norm.includes('front delt') || (norm.includes('delt') && !isSideDelts && !isRearDelts) || (norm.includes('shoulder') && !isSideDelts && !isRearDelts);
  const isCalves = norm.includes('calf') || norm.includes('calves');

  // NOTE: detail/crease lines use baseColor drawn ON highlight shapes so they
  // stay visible in both light and dark themes (no hardcoded dark strokes).

  // ==========================================
  // 1. FLEXED ARM (Biceps peak)
  // ==========================================
  if (isBiceps) {
    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Circle cx="44" cy="30" r="7" fill={baseColor} />
          <Path
            d="M44 30 L20 38"
            stroke={baseColor}
            strokeWidth="11"
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M20 38 L20 15"
            stroke={baseColor}
            strokeWidth="10"
            strokeLinecap="round"
            fill="none"
          />
          <Circle cx="20" cy="12" r="4.5" fill={baseColor} />
          <Ellipse
            cx="34"
            cy="23.5"
            rx="7"
            ry="5"
            transform="rotate(-18 34 23.5)"
            fill={highlightColor}
          />
          <Path
            d="M28 27.5 C31 28.5 34 28 36.5 26.5"
            stroke={baseColor}
            strokeWidth="1.5"
            fill="none"
            strokeLinecap="round"
          />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 2. BACK (Lats V-taper + spine)
  // ==========================================
  if (isBack || isRearDelts) {
    const latFill = isBack ? highlightColor : baseColor;
    const rearDeltFill = isRearDelts ? highlightColor : baseColor;

    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Circle cx="32" cy="8" r="5" fill={baseColor} />
          <Rect x="28" y="11" width="8" height="7" rx="2" fill={baseColor} />
          <Path d="M25 15 L39 15 L44 22 L20 22 Z" fill={baseColor} />
          <Path
            d="M30 20 C24 22 19 27 17.5 35 C17 41 19 47 22 50 C24 44 25 32 30 24 Z"
            fill={latFill}
          />
          <Path
            d="M34 20 C40 22 45 27 46.5 35 C47 41 45 47 42 50 C40 44 39 32 34 24 Z"
            fill={latFill}
          />
          <Circle cx="14" cy="26" r="4" fill={rearDeltFill} />
          <Circle cx="50" cy="26" r="4" fill={rearDeltFill} />
          <Line x1="32" y1="20" x2="32" y2="50" stroke={baseColor} strokeWidth="1.5" />
          <Rect x="9.5" y="30" width="5.5" height="16" rx="2.75" fill={baseColor} />
          <Rect x="49" y="30" width="5.5" height="16" rx="2.75" fill={baseColor} />
          <Rect x="28" y="50" width="8" height="5" rx="2.5" fill={baseColor} opacity="0.6" />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 3. QUADS (Anterior thighs)
  // ==========================================
  if (isSquatOrQuads) {
    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Rect x="22" y="7" width="20" height="11" rx="4" fill={baseColor} />
          <Rect x="19" y="18" width="11" height="24" rx="5.5" fill={highlightColor} />
          <Rect x="34" y="18" width="11" height="24" rx="5.5" fill={highlightColor} />
          <Circle cx="24.5" cy="45.5" r="2.5" fill={baseColor} />
          <Circle cx="39.5" cy="45.5" r="2.5" fill={baseColor} />
          <Path d="M21.5 49 L27.5 49 L26 60 L23 60 Z" fill={baseColor} />
          <Path d="M36.5 49 L42.5 49 L41 60 L38 60 Z" fill={baseColor} />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 4. HAMSTRINGS (Posterior thighs + glutes)
  // ==========================================
  if (isHamstrings) {
    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Rect x="24" y="6" width="16" height="7" rx="3" fill={baseColor} />
          <Circle cx="26" cy="15" r="5.5" fill={baseColor} />
          <Circle cx="38" cy="15" r="5.5" fill={baseColor} />
          <Rect x="21" y="20" width="9" height="24" rx="4.5" fill={highlightColor} />
          <Rect x="34" y="20" width="9" height="24" rx="4.5" fill={highlightColor} />
          <Line x1="25.5" y1="23" x2="25.5" y2="41" stroke={baseColor} strokeWidth="1.5" strokeLinecap="round" />
          <Line x1="38.5" y1="23" x2="38.5" y2="41" stroke={baseColor} strokeWidth="1.5" strokeLinecap="round" />
          <Path d="M22 46 L28 46 L26.5 58 L23.5 58 Z" fill={baseColor} />
          <Path d="M36 46 L42 46 L40.5 58 L37.5 58 Z" fill={baseColor} />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 5. TRICEPS (Horseshoe)
  // ==========================================
  if (isTriceps) {
    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Circle cx="32" cy="12" r="7" fill={baseColor} />
          <Rect x="26" y="16" width="12" height="8" fill={baseColor} />
          <Rect x="24" y="25" width="6.5" height="14" rx="3.25" fill={highlightColor} />
          <Rect x="33.5" y="25" width="6.5" height="14" rx="3.25" fill={highlightColor} />
          <Rect x="24" y="37" width="16" height="5" rx="2.5" fill={highlightColor} />
          <Circle cx="32" cy="46" r="3" fill={baseColor} />
          <Rect x="29" y="48" width="6" height="10" rx="3" fill={baseColor} />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 6. CALVES (Lower leg)
  // ==========================================
  if (isCalves) {
    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Rect x="26" y="6" width="12" height="10" rx="4" fill={baseColor} />
          <Circle cx="32" cy="19" r="3.5" fill={baseColor} />
          <Path
            d="M32 22 C38 24 39 32 36 40 C34 44 30 44 28 40 C25 32 26 24 32 22 Z"
            fill={highlightColor}
          />
          <Path
            d="M29.5 27 C28.5 32 28.5 37 29.5 41"
            stroke={baseColor}
            strokeWidth="1.5"
            fill="none"
            strokeLinecap="round"
          />
          <Rect x="28.5" y="43" width="7" height="9" rx="3" fill={baseColor} />
          <Rect x="26" y="51" width="20" height="5" rx="2.5" fill={baseColor} />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 7. ANTERIOR TORSO: CHEST, FRONT/SIDE DELTS (fallback)
  // ==========================================
  const chestFill = isChest ? highlightColor : baseColor;
  const frontDeltsFill = isFrontDelts ? highlightColor : baseColor;
  const sideDeltsFill = isSideDelts ? highlightColor : baseColor;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width="100%" height="100%" viewBox="0 0 64 64">
        <Circle cx="32" cy="8" r="5" fill={baseColor} />
        <Rect x="28" y="11" width="8" height="7" rx="2" fill={baseColor} />
        <Path d="M26 15 L38 15 L43 23 L21 23 Z" fill={baseColor} />
        <Circle cx="16.5" cy="27" r="4.5" fill={frontDeltsFill} />
        <Circle cx="47.5" cy="27" r="4.5" fill={frontDeltsFill} />
        <Circle cx="11.5" cy="33" r="3" fill={sideDeltsFill} />
        <Circle cx="52.5" cy="33" r="3" fill={sideDeltsFill} />
        <Path
          d="M31 24 C27 24 22.5 26 21.5 30 C21 33.5 23.5 36 27.5 36 L31 36 Z"
          fill={chestFill}
        />
        <Path
          d="M33 24 C37 24 41.5 26 42.5 30 C43 33.5 40.5 36 36.5 36 L33 36 Z"
          fill={chestFill}
        />
        <Line x1="32" y1="24" x2="32" y2="30" stroke={baseColor} strokeWidth="1.5" />
        <Rect x="9.5" y="31" width="5.5" height="17" rx="2.75" fill={baseColor} />
        <Rect x="49" y="31" width="5.5" height="17" rx="2.75" fill={baseColor} />
        <Path d="M23 37 L41 37 L39.5 55 L24.5 55 Z" fill={baseColor} opacity="0.45" />
        <Rect x="27.5" y="39" width="4.5" height="5" rx="1" fill={baseColor} />
        <Rect x="32.5" y="39" width="4.5" height="5" rx="1" fill={baseColor} />
        <Rect x="27.5" y="45.5" width="4.5" height="5" rx="1" fill={baseColor} />
        <Rect x="32.5" y="45.5" width="4.5" height="5" rx="1" fill={baseColor} />
      </Svg>
    </View>
  );
};
