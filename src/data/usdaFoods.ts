export interface UsdaFoodItem {
  fdcId: number;
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  category: string;
}

export const USDA_CACHED_FOODS: UsdaFoodItem[] = [
  // MEAT & POULTRY
  { fdcId: 171077, name: "Chicken Breast, skinless, raw", kcalPer100g: 120, proteinPer100g: 22.5, carbsPer100g: 0, fatPer100g: 2.6, category: "Poultry" },
  { fdcId: 171477, name: "Chicken Breast, cooked, grilled", kcalPer100g: 165, proteinPer100g: 31.0, carbsPer100g: 0, fatPer100g: 3.6, category: "Poultry" },
  { fdcId: 171060, name: "Chicken Thigh, skinless, raw", kcalPer100g: 133, proteinPer100g: 19.7, carbsPer100g: 0, fatPer100g: 5.5, category: "Poultry" },
  { fdcId: 170942, name: "Ground Beef, 93% lean / 7% fat, raw", kcalPer100g: 152, proteinPer100g: 20.9, carbsPer100g: 0, fatPer100g: 7.0, category: "Beef" },
  { fdcId: 170938, name: "Ground Beef, 85% lean / 15% fat, raw", kcalPer100g: 215, proteinPer100g: 18.6, carbsPer100g: 0, fatPer100g: 15.0, category: "Beef" },
  { fdcId: 170945, name: "Beef Sirloin Steak, lean, grilled", kcalPer100g: 183, proteinPer100g: 29.1, carbsPer100g: 0, fatPer100g: 6.7, category: "Beef" },
  { fdcId: 171098, name: "Turkey Breast, ground 99% lean, raw", kcalPer100g: 104, proteinPer100g: 23.6, carbsPer100g: 0, fatPer100g: 1.0, category: "Poultry" },

  // FISH & SEAFOOD
  { fdcId: 175167, name: "Atlantic Salmon, raw", kcalPer100g: 208, proteinPer100g: 20.4, carbsPer100g: 0, fatPer100g: 13.4, category: "Fish" },
  { fdcId: 175170, name: "Atlantic Salmon, cooked, baked", kcalPer100g: 206, proteinPer100g: 22.1, carbsPer100g: 0, fatPer100g: 12.3, category: "Fish" },
  { fdcId: 175176, name: "Canned Chunk Light Tuna in water, drained", kcalPer100g: 116, proteinPer100g: 25.5, carbsPer100g: 0, fatPer100g: 0.8, category: "Fish" },
  { fdcId: 175179, name: "Shrimp, raw, cleaned", kcalPer100g: 85, proteinPer100g: 20.1, carbsPer100g: 0.2, fatPer100g: 0.5, category: "Seafood" },
  { fdcId: 175185, name: "Cod, Atlantic, raw", kcalPer100g: 82, proteinPer100g: 17.8, carbsPer100g: 0, fatPer100g: 0.7, category: "Fish" },

  // EGGS & DAIRY
  { fdcId: 171287, name: "Whole Egg, fresh, raw", kcalPer100g: 143, proteinPer100g: 12.6, carbsPer100g: 0.7, fatPer100g: 9.5, category: "Eggs" },
  { fdcId: 172183, name: "Egg Whites, liquid or raw", kcalPer100g: 52, proteinPer100g: 10.9, carbsPer100g: 0.7, fatPer100g: 0.2, category: "Eggs" },
  { fdcId: 170884, name: "Greek Yogurt, plain, nonfat (0%)", kcalPer100g: 59, proteinPer100g: 10.2, carbsPer100g: 3.6, fatPer100g: 0.4, category: "Dairy" },
  { fdcId: 170887, name: "Cottage Cheese, low fat (1% milkfat)", kcalPer100g: 72, proteinPer100g: 12.4, carbsPer100g: 2.7, fatPer100g: 1.0, category: "Dairy" },
  { fdcId: 171265, name: "Milk, whole (3.25% milkfat)", kcalPer100g: 61, proteinPer100g: 3.2, carbsPer100g: 4.8, fatPer100g: 3.3, category: "Dairy" },
  { fdcId: 171269, name: "Milk, nonfat / skim", kcalPer100g: 34, proteinPer100g: 3.4, carbsPer100g: 5.0, fatPer100g: 0.1, category: "Dairy" },
  { fdcId: 173418, name: "Whey Protein Powder, unflavored isolate", kcalPer100g: 375, proteinPer100g: 88.0, carbsPer100g: 2.0, fatPer100g: 1.0, category: "Supplements" },

  // GRAINS & STARCHES
  { fdcId: 168878, name: "White Rice, long-grain, raw", kcalPer100g: 365, proteinPer100g: 7.1, carbsPer100g: 80.0, fatPer100g: 0.7, category: "Grains" },
  { fdcId: 168879, name: "White Rice, cooked", kcalPer100g: 130, proteinPer100g: 2.7, carbsPer100g: 28.2, fatPer100g: 0.3, category: "Grains" },
  { fdcId: 169704, name: "Brown Rice, cooked", kcalPer100g: 123, proteinPer100g: 2.7, carbsPer100g: 25.6, fatPer100g: 1.0, category: "Grains" },
  { fdcId: 170588, name: "Rolled Oats / Oatmeal, dry", kcalPer100g: 389, proteinPer100g: 16.9, carbsPer100g: 66.3, fatPer100g: 6.9, category: "Grains" },
  { fdcId: 170093, name: "Sweet Potato, raw, unprepared", kcalPer100g: 86, proteinPer100g: 1.6, carbsPer100g: 20.1, fatPer100g: 0.1, category: "Vegetables" },
  { fdcId: 170094, name: "Sweet Potato, baked with skin", kcalPer100g: 90, proteinPer100g: 2.0, carbsPer100g: 20.7, fatPer100g: 0.2, category: "Vegetables" },
  { fdcId: 170026, name: "Russet Potato, raw", kcalPer100g: 79, proteinPer100g: 2.1, carbsPer100g: 18.1, fatPer100g: 0.1, category: "Vegetables" },
  { fdcId: 168936, name: "Whole Wheat Bread", kcalPer100g: 247, proteinPer100g: 13.0, carbsPer100g: 41.3, fatPer100g: 3.4, category: "Grains" },
  { fdcId: 168928, name: "White Bread", kcalPer100g: 265, proteinPer100g: 9.0, carbsPer100g: 49.0, fatPer100g: 3.2, category: "Grains" },
  { fdcId: 168912, name: "Pasta, dry / uncooked", kcalPer100g: 371, proteinPer100g: 13.0, carbsPer100g: 74.7, fatPer100g: 1.5, category: "Grains" },
  { fdcId: 168913, name: "Pasta, cooked", kcalPer100g: 158, proteinPer100g: 5.8, carbsPer100g: 30.9, fatPer100g: 0.9, category: "Grains" },

  // NUTS, SEEDS & FATS
  { fdcId: 170567, name: "Peanut Butter, smooth, natural", kcalPer100g: 588, proteinPer100g: 25.1, carbsPer100g: 20.0, fatPer100g: 50.4, category: "Nuts" },
  { fdcId: 170569, name: "Almonds, raw", kcalPer100g: 579, proteinPer100g: 21.2, carbsPer100g: 21.6, fatPer100g: 49.9, category: "Nuts" },
  { fdcId: 170575, name: "Walnuts, raw halves", kcalPer100g: 654, proteinPer100g: 15.2, carbsPer100g: 13.7, fatPer100g: 65.2, category: "Nuts" },
  { fdcId: 171413, name: "Olive Oil, extra virgin", kcalPer100g: 884, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 100.0, category: "Fats" },
  { fdcId: 171415, name: "Avocado, raw", kcalPer100g: 160, proteinPer100g: 2.0, carbsPer100g: 8.5, fatPer100g: 14.7, category: "Fruits" },

  // FRUITS & VEGETABLES
  { fdcId: 173944, name: "Banana, fresh, raw", kcalPer100g: 89, proteinPer100g: 1.1, carbsPer100g: 22.8, fatPer100g: 0.3, category: "Fruits" },
  { fdcId: 171688, name: "Apple, with skin, raw", kcalPer100g: 52, proteinPer100g: 0.3, carbsPer100g: 13.8, fatPer100g: 0.2, category: "Fruits" },
  { fdcId: 173946, name: "Blueberries, raw", kcalPer100g: 57, proteinPer100g: 0.7, carbsPer100g: 14.5, fatPer100g: 0.3, category: "Fruits" },
  { fdcId: 170379, name: "Broccoli, raw florets", kcalPer100g: 34, proteinPer100g: 2.8, carbsPer100g: 6.6, fatPer100g: 0.4, category: "Vegetables" },
  { fdcId: 170417, name: "Spinach, baby, raw", kcalPer100g: 23, proteinPer100g: 2.9, carbsPer100g: 3.6, fatPer100g: 0.4, category: "Vegetables" }
];
