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
  highlightColor = '#FFFFFF',
  baseColor = '#272B35',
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

  // ==========================================
  // 1. DEDICATED BICEP VIEW (Curled/Flexed Upper Arm Peak)
  // ==========================================
  if (isBiceps) {
    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Path
            d="M12 28 C11 20 18 14 26 15 C31 16 34 19 36 24 C32 26 27 28 20 29 C15 29 13 29 12 28 Z"
            fill={baseColor}
          />
          <Path
            d="M12 29 C10 38 12 48 16 54 C18 55 20 54 22 52 C20 46 19 38 18 30 Z"
            fill={baseColor}
            opacity={0.35}
          />
          <Path
            d="M18 30 C19 36 21 44 26 48 C28 46 29 41 29 36 C28 32 26 30 24 29 Z"
            fill={baseColor}
          />
          <Path
            d="M26 23 C30 19 38 19 43 23 C46 26 47 31 44 35 C41 38 35 39 30 36 C27 34 25 28 26 23 Z"
            fill={highlightColor}
          />
          <Path
            d="M33 22 C37 25 39 30 38 35"
            stroke="#0D0F14"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <Path
            d="M28 35 C32 38 37 39 39 41 C37 43 33 44 30 42 Z"
            fill={highlightColor}
            opacity={0.85}
          />
          <Path
            d="M44 34 C49 32 54 26 53 20 C50 19 46 22 42 27 C40 30 42 33 44 34 Z"
            fill={baseColor}
          />
          <Circle cx="53" cy="18" r="4.5" fill={baseColor} />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 2. DEDICATED BACK VIEW (Lats V-Taper, Trapezius & Spine)
  // ==========================================
  if (isBack || isRearDelts) {
    const latFill = isBack ? highlightColor : baseColor;
    const rearDeltFill = isRearDelts ? highlightColor : baseColor;

    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Ellipse cx="32" cy="10" rx="4.5" ry="5.5" fill={baseColor} />
          <Path d="M29 15 H35 V20 H29 Z" fill={baseColor} />
          <Path
            d="M29 17 L21 21 L27 30 L32 28 L37 30 L43 21 L35 17 Z"
            fill={latFill}
          />
          <Line x1="32" y1="18" x2="32" y2="28" stroke="#0D0F14" strokeWidth="1" />
          <Path
            d="M19 21 C14 23 13 27 15 31 C17 32 20 29 22 25 Z"
            fill={rearDeltFill}
          />
          <Path
            d="M45 21 C50 23 51 27 49 31 C47 32 44 29 42 25 Z"
            fill={rearDeltFill}
          />
          <Path
            d="M23 28 C16 33 16 41 23 48 C26 44 27 37 26 29 Z"
            fill={latFill}
          />
          <Path
            d="M41 28 C48 33 48 41 41 48 C38 44 37 37 38 29 Z"
            fill={latFill}
          />
          <Path d="M27 38 H31 V52 H27 Z" fill={latFill} opacity={0.8} />
          <Path d="M33 38 H37 V52 H33 Z" fill={latFill} opacity={0.8} />
          <Path d="M14 31 C11 36 12 42 14 46 C16 44 16 38 16 32 Z" fill={baseColor} />
          <Path d="M50 31 C53 36 52 42 50 46 C48 44 48 38 48 32 Z" fill={baseColor} />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 3. DEDICATED SQUAT / QUADS VIEW (Anterior Thighs, Teardrop Vasti & Sweep)
  // ==========================================
  if (isSquatOrQuads) {
    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Path d="M20 12 C26 10 38 10 44 12 L46 19 C38 21 26 21 18 19 Z" fill={baseColor} />
          <Path
            d="M17 21 C13 27 14 36 18 42 C20 42 22 39 22 34 C21 27 20 23 17 21 Z"
            fill={highlightColor}
          />
          <Path
            d="M21 21 C24 21 27 22 27 30 C27 36 25 40 23 41 C21 38 20 32 21 21 Z"
            fill={highlightColor}
          />
          <Path
            d="M26 35 C28 35 30 38 29 42 C27 44 24 43 24 41 C24 38 25 35 26 35 Z"
            fill={highlightColor}
          />
          <Path
            d="M47 21 C51 27 50 36 46 42 C44 42 42 39 42 34 C43 27 44 23 47 21 Z"
            fill={highlightColor}
          />
          <Path
            d="M43 21 C40 21 37 22 37 30 C37 36 39 40 41 41 C43 38 44 32 43 21 Z"
            fill={highlightColor}
          />
          <Path
            d="M38 35 C36 35 34 38 35 42 C37 44 40 43 40 41 C40 38 39 35 38 35 Z"
            fill={highlightColor}
          />
          <Circle cx="21" cy="45" r="2.5" fill={baseColor} />
          <Circle cx="43" cy="45" r="2.5" fill={baseColor} />
          <Path d="M19 48 C18 52 19 57 21 60 C23 60 24 57 24 52 C23 49 20 48 19 48 Z" fill={baseColor} />
          <Path d="M45 48 C46 52 45 57 43 60 C41 60 40 57 40 52 C41 49 44 48 45 48 Z" fill={baseColor} />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 4. DEDICATED HAMSTRING VIEW (Posterior Thighs & Glutes)
  // ==========================================
  if (isHamstrings) {
    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Path d="M25 11 H39 V16 H25 Z" fill={baseColor} />
          <Path
            d="M20 16 C26 15 31 16 31 22 C31 27 25 29 19 28 C16 26 16 20 20 16 Z"
            fill={baseColor}
          />
          <Path
            d="M44 16 C38 15 33 16 33 22 C33 27 39 29 45 28 C48 26 48 20 44 16 Z"
            fill={baseColor}
          />
          <Path
            d="M19 29 C17 34 17 41 20 46 C22 46 24 43 24 38 C24 33 23 29 19 29 Z"
            fill={highlightColor}
          />
          <Path
            d="M25 29 C24 34 25 41 27 46 C29 45 30 42 30 36 C30 32 29 29 25 29 Z"
            fill={highlightColor}
          />
          <Path
            d="M45 29 C47 34 47 41 44 46 C42 46 40 43 40 38 C40 33 41 29 45 29 Z"
            fill={highlightColor}
          />
          <Path
            d="M39 29 C40 34 39 41 37 46 C35 45 34 42 34 36 C34 32 35 29 39 29 Z"
            fill={highlightColor}
          />
          <Line x1="20" y1="47" x2="27" y2="47" stroke={baseColor} strokeWidth="1.5" />
          <Line x1="37" y1="47" x2="44" y2="47" stroke={baseColor} strokeWidth="1.5" />
          <Path d="M19 49 C17 53 18 58 21 61 C24 61 26 57 26 51 C24 49 21 49 19 49 Z" fill={baseColor} />
          <Path d="M45 49 C47 53 46 58 43 61 C40 61 38 57 38 51 C40 49 43 49 45 49 Z" fill={baseColor} />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 5. DEDICATED TRICEPS VIEW (Horseshoe Lateral & Long Head)
  // ==========================================
  if (isTriceps) {
    return (
      <View style={{ width: size, height: size }}>
        <Svg width="100%" height="100%" viewBox="0 0 64 64">
          <Path d="M22 13 C29 11 36 12 40 16 C38 21 34 24 28 24 C23 23 21 18 22 13 Z" fill={baseColor} />
          <Path
            d="M36 21 C41 24 42 31 39 37 C36 38 34 35 34 30 C34 25 35 22 36 21 Z"
            fill={highlightColor}
          />
          <Path
            d="M27 24 C31 23 34 25 34 32 C33 38 29 42 26 41 C24 38 24 31 27 24 Z"
            fill={highlightColor}
          />
          <Path d="M30 33 C33 33 35 36 34 41 C31 43 29 42 29 37 C29 34 30 33 30 33 Z" fill="#0D0F14" opacity={0.65} />
          <Circle cx="28" cy="45" r="3" fill={baseColor} />
          <Path d="M28 47 C29 52 30 58 31 61 C27 60 25 55 26 49 Z" fill={baseColor} />
        </Svg>
      </View>
    );
  }

  // ==========================================
  // 6. ANTERIOR TORSO VIEW: CHEST, FRONT DELTS, SIDE DELTS, ABS
  // ==========================================
  const chestFill = isChest ? highlightColor : baseColor;
  const frontDeltsFill = isFrontDelts ? highlightColor : baseColor;
  const sideDeltsFill = isSideDelts ? highlightColor : baseColor;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width="100%" height="100%" viewBox="0 0 64 64">
        <Ellipse cx="32" cy="11" rx="4" ry="5" fill={baseColor} />
        <Path d="M29 15 H35 V20 H29 Z" fill={baseColor} />
        <Path d="M27 18 L21 21 L26 24 H38 L43 21 L37 18 Z" fill={baseColor} />
        <Path
          d="M20 21 C16 23 15 27 17 31 C19 32 22 30 23 27 C24 24 23 22 20 21 Z"
          fill={frontDeltsFill}
        />
        <Path
          d="M44 21 C48 23 49 27 47 31 C45 32 42 30 41 27 C40 24 41 22 44 21 Z"
          fill={frontDeltsFill}
        />
        <Path
          d="M16 23 C12 25 11 29 12 33 C14 34 16 32 17 30 C16 26 16 24 16 23 Z"
          fill={sideDeltsFill}
        />
        <Path
          d="M48 23 C52 25 53 29 52 33 C50 34 48 32 47 30 C48 26 48 24 48 23 Z"
          fill={sideDeltsFill}
        />
        <Path
          d="M23 23 C27 23 31 24 31 29 C31 34 26 36 21 34 C20 31 20 27 23 23 Z"
          fill={chestFill}
        />
        <Path
          d="M41 23 C37 23 33 24 33 29 C33 34 38 36 43 34 C44 31 44 27 41 23 Z"
          fill={chestFill}
        />
        <Path d="M14 33 C12 37 12 43 15 46 C17 45 18 41 18 36 C17 33 15 32 14 33 Z" fill={baseColor} />
        <Path d="M50 33 C52 37 52 43 49 46 C47 45 46 41 46 36 C47 33 49 32 50 33 Z" fill={baseColor} />
        <Rect x="27" y="36" width="4" height="4" rx="1" fill={baseColor} />
        <Rect x="33" y="36" width="4" height="4" rx="1" fill={baseColor} />
        <Rect x="27" y="42" width="4" height="4" rx="1" fill={baseColor} />
        <Rect x="33" y="42" width="4" height="4" rx="1" fill={baseColor} />
        <Rect x="28" y="48" width="3.5" height="4" rx="1" fill={baseColor} />
        <Rect x="32.5" y="48" width="3.5" height="4" rx="1" fill={baseColor} />
        <Path d="M22 36 C24 43 25 49 27 54 H37 C39 49 40 43 42 36 Z" fill={baseColor} opacity={0.35} />
      </Svg>
    </View>
  );
};

