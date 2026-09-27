import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MealSlot, CustomFood, Recipe } from '../../types';
import { localDb } from '../../db/localDb';
import { AddFoodForm } from './AddFoodModal';
import { ChevronLeft, Search } from 'lucide-react-native';

interface AddFoodScreenProps {
  date: string;
  initialMealSlot?: MealSlot;
  onBack: () => void;
}

export const AddFoodScreen: React.FC<AddFoodScreenProps> = ({
  date,
  initialMealSlot = 'breakfast',
  onBack,
}) => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [topQuery, setTopQuery] = useState('');
  const [customFoods, setCustomFoods] = useState<CustomFood[]>(localDb.getCustomFoods());
  const [recipes, setRecipes] = useState<Recipe[]>(localDb.getRecipes());

  useEffect(() => {
    const unsub = localDb.subscribe(() => {
      setCustomFoods(localDb.getCustomFoods());
      setRecipes(localDb.getRecipes());
    });
    return unsub;
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 10,
          borderBottomWidth: 1,
          borderBottomColor: tokens.border,
          gap: 12,
        }}
      >
        <Pressable
          onPress={onBack}
          accessibilityLabel="Back"
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: tokens.surfaceElevated,
            borderWidth: 1,
            borderColor: tokens.border,
          }}
        >
          <ChevronLeft size={20} color={tokens.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: tokens.textPrimary }}>
            Log Food
          </Text>
          <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
            {initialMealSlot.charAt(0).toUpperCase() + initialMealSlot.slice(1)} • {date}
          </Text>
        </View>
      </View>

      {/* Top search bar — typing jumps the form into search mode */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <View className="relative">
          <View className="absolute left-4 top-3.5 z-10">
            <Search size={18} color={tokens.textDisabled} />
          </View>
          <TextInput
            value={topQuery}
            onChangeText={setTopQuery}
            placeholder="Search foods, meals..."
            placeholderTextColor={tokens.textDisabled}
            className="w-full pl-11 pr-4 py-3 rounded-2xl border"
            style={{
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.border,
              color: tokens.textPrimary,
            }}
          />
        </View>
      </View>

      {/* Same form UI as the sheet, filling the page */}
      <View
        style={{
          flex: 1,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 12) + 8,
        }}
      >
        <AddFoodForm
          date={date}
          customFoods={customFoods}
          recipes={recipes}
          initialMealSlot={initialMealSlot}
          onClose={onBack}
          fill
          hideSearchInput
          searchQuery={topQuery}
          onSearchQueryChange={setTopQuery}
        />
      </View>
    </View>
  );
};
