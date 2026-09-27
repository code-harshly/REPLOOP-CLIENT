export interface UsdaFoodItem {
  fdcId: number;
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  category: string;
  /**
   * 'raw' = weigh BEFORE cooking (raw meat, dry grains/flour, raw tubers, dry dals).
   * Anything else (or absent) = ready-to-eat / as-served. Fresh produce, dairy,
   * nuts and oils are ready-to-eat even though uncooked, so they stay unmarked.
   */
  state?: 'raw' | 'cooked';
  /** Common portion presets, e.g. { label: '1 roti', grams: 40 }. */
  servings?: { label: string; grams: number }[];
}

// Curated offline database. Base rows verified against USDA FoodData Central
// (SR Legacy / Foundation, per 100g); Indian staples cross-checked with
// ICMR-NIN Indian Food Composition Tables, home-style as-eaten values.
// fdcId 900001+ = curated rows without a direct USDA entry.
export const USDA_CACHED_FOODS: UsdaFoodItem[] = [
  // ── MEAT & POULTRY ──────────────────────────────────────────────
  { fdcId: 171077, name: "Chicken Breast, skinless, raw", kcalPer100g: 120, proteinPer100g: 22.5, carbsPer100g: 0, fatPer100g: 2.6, category: "Poultry", state: 'raw' },
  { fdcId: 171477, name: "Chicken Breast, cooked, grilled", kcalPer100g: 165, proteinPer100g: 31.0, carbsPer100g: 0, fatPer100g: 3.6, category: "Poultry", state: 'cooked', servings: [{ label: '1 breast ~150g', grams: 150 }, { label: '100g', grams: 100 }] },
  { fdcId: 171060, name: "Chicken Thigh, skinless, raw", kcalPer100g: 121, proteinPer100g: 19.7, carbsPer100g: 0, fatPer100g: 4.1, category: "Poultry", state: 'raw' },
  { fdcId: 900101, name: "Chicken Thigh, cooked, grilled", kcalPer100g: 170, proteinPer100g: 26.5, carbsPer100g: 0, fatPer100g: 6.5, category: "Poultry", state: 'cooked', servings: [{ label: '1 thigh ~120g', grams: 120 }, { label: '100g', grams: 100 }] },
  { fdcId: 900102, name: "Chicken Drumstick, cooked, grilled", kcalPer100g: 160, proteinPer100g: 26.0, carbsPer100g: 0, fatPer100g: 6.0, category: "Poultry", state: 'cooked', servings: [{ label: '1 drumstick ~100g', grams: 100 }] },
  { fdcId: 170942, name: "Ground Beef, 93% lean / 7% fat, raw", kcalPer100g: 152, proteinPer100g: 20.9, carbsPer100g: 0, fatPer100g: 7.0, category: "Beef", state: 'raw' },
  { fdcId: 170938, name: "Ground Beef, 85% lean / 15% fat, raw", kcalPer100g: 215, proteinPer100g: 18.6, carbsPer100g: 0, fatPer100g: 15.0, category: "Beef", state: 'raw' },
  { fdcId: 170945, name: "Beef Sirloin Steak, lean, grilled", kcalPer100g: 183, proteinPer100g: 29.1, carbsPer100g: 0, fatPer100g: 6.7, category: "Beef", state: 'cooked' },
  { fdcId: 171098, name: "Turkey Breast, ground 99% lean, raw", kcalPer100g: 104, proteinPer100g: 23.6, carbsPer100g: 0, fatPer100g: 1.0, category: "Poultry", state: 'raw' },
  { fdcId: 900103, name: "Mutton / Goat, lean, raw", kcalPer100g: 145, proteinPer100g: 20.0, carbsPer100g: 0, fatPer100g: 7.0, category: "Mutton", state: 'raw' },

  // ── FISH & SEAFOOD ──────────────────────────────────────────────
  { fdcId: 175167, name: "Atlantic Salmon, raw", kcalPer100g: 208, proteinPer100g: 20.4, carbsPer100g: 0, fatPer100g: 13.4, category: "Fish", state: 'raw' },
  { fdcId: 175170, name: "Atlantic Salmon, cooked, baked", kcalPer100g: 206, proteinPer100g: 22.1, carbsPer100g: 0, fatPer100g: 12.3, category: "Fish", state: 'cooked' },
  { fdcId: 175176, name: "Canned Chunk Light Tuna in water, drained", kcalPer100g: 116, proteinPer100g: 25.5, carbsPer100g: 0, fatPer100g: 0.8, category: "Fish", state: 'cooked', servings: [{ label: '1 can ~120g', grams: 120 }] },
  { fdcId: 175179, name: "Shrimp, raw, cleaned", kcalPer100g: 71, proteinPer100g: 13.6, carbsPer100g: 0.9, fatPer100g: 1.0, category: "Seafood", state: 'raw' },
  { fdcId: 900104, name: "Prawns / Shrimp, cooked", kcalPer100g: 105, proteinPer100g: 24.0, carbsPer100g: 0, fatPer100g: 1.0, category: "Seafood", state: 'cooked' },
  { fdcId: 175185, name: "Cod, Atlantic, raw", kcalPer100g: 82, proteinPer100g: 17.8, carbsPer100g: 0, fatPer100g: 0.7, category: "Fish", state: 'raw' },
  { fdcId: 900105, name: "Rohu Fish, raw", kcalPer100g: 92, proteinPer100g: 17.5, carbsPer100g: 0, fatPer100g: 2.2, category: "Fish", state: 'raw' },

  // ── EGGS & DAIRY ────────────────────────────────────────────────
  { fdcId: 171287, name: "Whole Egg, fresh, raw", kcalPer100g: 143, proteinPer100g: 12.6, carbsPer100g: 0.7, fatPer100g: 9.5, category: "Eggs", state: 'raw' },
  { fdcId: 900106, name: "Whole Egg, boiled", kcalPer100g: 155, proteinPer100g: 13.0, carbsPer100g: 1.1, fatPer100g: 11.0, category: "Eggs", state: 'cooked', servings: [{ label: '1 egg ~50g', grams: 50 }, { label: '2 eggs', grams: 100 }] },
  { fdcId: 900107, name: "Omelette, 2-egg with oil", kcalPer100g: 180, proteinPer100g: 12.0, carbsPer100g: 2.0, fatPer100g: 14.0, category: "Eggs", state: 'cooked', servings: [{ label: '1 omelette ~120g', grams: 120 }] },
  { fdcId: 172183, name: "Egg Whites, liquid or raw", kcalPer100g: 52, proteinPer100g: 10.9, carbsPer100g: 0.7, fatPer100g: 0.2, category: "Eggs", state: 'raw' },
  { fdcId: 170884, name: "Greek Yogurt, plain, nonfat (0%)", kcalPer100g: 59, proteinPer100g: 10.2, carbsPer100g: 3.6, fatPer100g: 0.4, category: "Dairy", state: 'cooked', servings: [{ label: '1 cup ~200g', grams: 200 }] },
  { fdcId: 170887, name: "Cottage Cheese, low fat (1% milkfat)", kcalPer100g: 72, proteinPer100g: 12.4, carbsPer100g: 2.7, fatPer100g: 1.0, category: "Dairy", state: 'cooked' },
  { fdcId: 171265, name: "Milk, whole (3.25% milkfat)", kcalPer100g: 61, proteinPer100g: 3.2, carbsPer100g: 4.8, fatPer100g: 3.3, category: "Dairy", state: 'cooked', servings: [{ label: '1 glass ~250ml', grams: 250 }] },
  { fdcId: 171269, name: "Milk, nonfat / skim", kcalPer100g: 34, proteinPer100g: 3.4, carbsPer100g: 5.0, fatPer100g: 0.1, category: "Dairy", state: 'cooked', servings: [{ label: '1 glass ~250ml', grams: 250 }] },
  { fdcId: 900108, name: "Yogurt, plain, whole milk", kcalPer100g: 61, proteinPer100g: 3.5, carbsPer100g: 4.7, fatPer100g: 3.3, category: "Dairy", state: 'cooked' },
  { fdcId: 900109, name: "Cheddar Cheese", kcalPer100g: 400, proteinPer100g: 25.0, carbsPer100g: 1.5, fatPer100g: 33.0, category: "Dairy", state: 'cooked', servings: [{ label: '1 slice ~25g', grams: 25 }] },
  { fdcId: 900110, name: "Ice Cream, vanilla", kcalPer100g: 207, proteinPer100g: 3.5, carbsPer100g: 23.6, fatPer100g: 11.0, category: "Dairy", state: 'cooked', servings: [{ label: '1 scoop ~75g', grams: 75 }] },
  { fdcId: 173418, name: "Whey Protein Powder, unflavored isolate", kcalPer100g: 375, proteinPer100g: 90.0, carbsPer100g: 2.0, fatPer100g: 1.0, category: "Supplements", state: 'cooked', servings: [{ label: '1 scoop ~30g', grams: 30 }] },

  // ── INDIAN BREADS (cooked, as-eaten) ────────────────────────────
  { fdcId: 900201, name: "Roti / Chapati, whole wheat, no oil", kcalPer100g: 265, proteinPer100g: 8.5, carbsPer100g: 52.0, fatPer100g: 1.2, category: "Indian", state: 'cooked', servings: [{ label: '1 roti ~40g', grams: 40 }, { label: '2 rotis', grams: 80 }] },
  { fdcId: 900202, name: "Paratha, plain with oil", kcalPer100g: 280, proteinPer100g: 7.0, carbsPer100g: 44.0, fatPer100g: 8.5, category: "Indian", state: 'cooked', servings: [{ label: '1 pc ~60g', grams: 60 }] },
  { fdcId: 900203, name: "Naan, plain", kcalPer100g: 265, proteinPer100g: 8.0, carbsPer100g: 50.0, fatPer100g: 3.5, category: "Indian", state: 'cooked', servings: [{ label: '1 pc ~80g', grams: 80 }] },
  { fdcId: 900204, name: "Puri, deep-fried", kcalPer100g: 350, proteinPer100g: 7.0, carbsPer100g: 45.0, fatPer100g: 16.0, category: "Indian", state: 'cooked', servings: [{ label: '2 puris ~50g', grams: 50 }] },
  { fdcId: 900205, name: "Bhatura", kcalPer100g: 330, proteinPer100g: 8.0, carbsPer100g: 50.0, fatPer100g: 11.0, category: "Indian", state: 'cooked', servings: [{ label: '1 pc ~80g', grams: 80 }] },
  { fdcId: 900206, name: "Pav / Dinner Roll", kcalPer100g: 260, proteinPer100g: 9.0, carbsPer100g: 50.0, fatPer100g: 2.5, category: "Indian", state: 'cooked', servings: [{ label: '1 pav ~40g', grams: 40 }] },

  // ── INDIAN RICE, DAL & CURRIES (cooked, home-style) ─────────────
  { fdcId: 900210, name: "Jeera Rice (with oil)", kcalPer100g: 148, proteinPer100g: 3.0, carbsPer100g: 28.0, fatPer100g: 2.5, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900211, name: "Dal Tadka (with tadka oil)", kcalPer100g: 110, proteinPer100g: 7.0, carbsPer100g: 15.0, fatPer100g: 2.5, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900212, name: "Moong Dal, plain cooked, no tadka", kcalPer100g: 100, proteinPer100g: 7.5, carbsPer100g: 16.0, fatPer100g: 0.8, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900213, name: "Toor Dal, plain cooked, no tadka", kcalPer100g: 100, proteinPer100g: 7.0, carbsPer100g: 16.5, fatPer100g: 1.0, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900214, name: "Rajma Curry, home-style", kcalPer100g: 120, proteinPer100g: 7.5, carbsPer100g: 19.0, fatPer100g: 1.5, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900215, name: "Chole Masala, home-style", kcalPer100g: 130, proteinPer100g: 7.0, carbsPer100g: 20.0, fatPer100g: 2.5, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900216, name: "Khichdi (dal-rice)", kcalPer100g: 120, proteinPer100g: 4.5, carbsPer100g: 22.0, fatPer100g: 1.5, category: "Indian", state: 'cooked', servings: [{ label: '1 bowl ~200g', grams: 200 }] },
  { fdcId: 900217, name: "Sambar", kcalPer100g: 60, proteinPer100g: 3.0, carbsPer100g: 10.0, fatPer100g: 1.0, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900218, name: "Rasam", kcalPer100g: 28, proteinPer100g: 1.5, carbsPer100g: 5.0, fatPer100g: 0.3, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900219, name: "Curd Rice", kcalPer100g: 105, proteinPer100g: 4.0, carbsPer100g: 18.0, fatPer100g: 2.0, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~200g', grams: 200 }] },

  // ── PANEER & DAIRY, INDIAN-STYLE ────────────────────────────────
  { fdcId: 900220, name: "Paneer, whole milk", kcalPer100g: 265, proteinPer100g: 18.0, carbsPer100g: 3.6, fatPer100g: 20.0, category: "Indian", state: 'cooked', servings: [{ label: '100g', grams: 100 }] },
  { fdcId: 900221, name: "Paneer Butter Masala, home-style", kcalPer100g: 160, proteinPer100g: 8.0, carbsPer100g: 8.0, fatPer100g: 11.0, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900222, name: "Palak Paneer, home-style", kcalPer100g: 120, proteinPer100g: 7.0, carbsPer100g: 7.0, fatPer100g: 7.0, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 900223, name: "Paneer Tikka", kcalPer100g: 150, proteinPer100g: 14.0, carbsPer100g: 5.0, fatPer100g: 8.0, category: "Indian", state: 'cooked', servings: [{ label: '6 pcs ~150g', grams: 150 }] },
  { fdcId: 900224, name: "Dahi / Curd, whole milk", kcalPer100g: 60, proteinPer100g: 3.5, carbsPer100g: 4.5, fatPer100g: 3.2, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~200g', grams: 200 }] },
  { fdcId: 900225, name: "Chaas / Buttermilk, salted", kcalPer100g: 30, proteinPer100g: 1.8, carbsPer100g: 3.5, fatPer100g: 1.0, category: "Indian", state: 'cooked', servings: [{ label: '1 glass ~250ml', grams: 250 }] },
  { fdcId: 900226, name: "Lassi, sweet", kcalPer100g: 95, proteinPer100g: 3.0, carbsPer100g: 16.0, fatPer100g: 2.0, category: "Indian", state: 'cooked', servings: [{ label: '1 glass ~250ml', grams: 250 }] },
  { fdcId: 900227, name: "Ghee", kcalPer100g: 876, proteinPer100g: 0.2, carbsPer100g: 0, fatPer100g: 99.5, category: "Fats", state: 'cooked', servings: [{ label: '1 tsp ~5g', grams: 5 }, { label: '1 tbsp ~14g', grams: 14 }] },
  { fdcId: 900228, name: "Butter", kcalPer100g: 717, proteinPer100g: 0.9, carbsPer100g: 0.1, fatPer100g: 81.0, category: "Fats", state: 'cooked', servings: [{ label: '1 tbsp ~14g', grams: 14 }] },

  // ── INDIAN BREAKFAST, SNACKS & DRINKS ───────────────────────────
  { fdcId: 900230, name: "Poha, cooked", kcalPer100g: 130, proteinPer100g: 2.5, carbsPer100g: 27.0, fatPer100g: 1.5, category: "Indian", state: 'cooked', servings: [{ label: '1 plate ~200g', grams: 200 }] },
  { fdcId: 900231, name: "Upma, cooked", kcalPer100g: 130, proteinPer100g: 3.5, carbsPer100g: 25.0, fatPer100g: 2.0, category: "Indian", state: 'cooked', servings: [{ label: '1 plate ~200g', grams: 200 }] },
  { fdcId: 900232, name: "Idli", kcalPer100g: 150, proteinPer100g: 5.0, carbsPer100g: 31.0, fatPer100g: 0.5, category: "Indian", state: 'cooked', servings: [{ label: '2 idlis ~80g', grams: 80 }] },
  { fdcId: 900233, name: "Dosa, plain", kcalPer100g: 170, proteinPer100g: 4.0, carbsPer100g: 32.0, fatPer100g: 3.0, category: "Indian", state: 'cooked', servings: [{ label: '1 dosa ~150g', grams: 150 }] },
  { fdcId: 900234, name: "Medu Vada", kcalPer100g: 280, proteinPer100g: 7.0, carbsPer100g: 30.0, fatPer100g: 15.0, category: "Indian", state: 'cooked', servings: [{ label: '2 vadas ~100g', grams: 100 }] },
  { fdcId: 900235, name: "Samosa", kcalPer100g: 260, proteinPer100g: 4.5, carbsPer100g: 32.0, fatPer100g: 13.0, category: "Indian", state: 'cooked', servings: [{ label: '1 pc ~90g', grams: 90 }] },
  { fdcId: 900236, name: "Veg Pakora, fried", kcalPer100g: 280, proteinPer100g: 6.0, carbsPer100g: 28.0, fatPer100g: 16.0, category: "Indian", state: 'cooked', servings: [{ label: '1 plate ~100g', grams: 100 }] },
  { fdcId: 900237, name: "Chai with milk & sugar", kcalPer100g: 50, proteinPer100g: 1.7, carbsPer100g: 8.0, fatPer100g: 1.3, category: "Indian", state: 'cooked', servings: [{ label: '1 cup ~150ml', grams: 150 }] },
  { fdcId: 900238, name: "Filter Coffee with milk & sugar", kcalPer100g: 55, proteinPer100g: 2.0, carbsPer100g: 9.0, fatPer100g: 1.2, category: "Indian", state: 'cooked', servings: [{ label: '1 cup ~150ml', grams: 150 }] },
  { fdcId: 900239, name: "Coffee, black, no sugar", kcalPer100g: 2, proteinPer100g: 0.3, carbsPer100g: 0, fatPer100g: 0, category: "Beverages", state: 'cooked', servings: [{ label: '1 cup ~240ml', grams: 240 }] },
  { fdcId: 900240, name: "Tender Coconut Water", kcalPer100g: 19, proteinPer100g: 0.7, carbsPer100g: 3.7, fatPer100g: 0.2, category: "Beverages", state: 'cooked', servings: [{ label: '1 glass ~250ml', grams: 250 }] },
  { fdcId: 900241, name: "Sugarcane Juice", kcalPer100g: 70, proteinPer100g: 0.2, carbsPer100g: 17.0, fatPer100g: 0.1, category: "Beverages", state: 'cooked', servings: [{ label: '1 glass ~250ml', grams: 250 }] },

  // ── INDIAN NON-VEG, HOME-STYLE (cooked) ─────────────────────────
  { fdcId: 900250, name: "Tandoori Chicken", kcalPer100g: 150, proteinPer100g: 25.0, carbsPer100g: 2.0, fatPer100g: 5.0, category: "Indian", state: 'cooked', servings: [{ label: '1 leg pc ~150g', grams: 150 }] },
  { fdcId: 900251, name: "Chicken Curry, home-style with oil", kcalPer100g: 140, proteinPer100g: 15.0, carbsPer100g: 5.0, fatPer100g: 7.0, category: "Indian", state: 'cooked', servings: [{ label: '1 serving ~200g', grams: 200 }] },
  { fdcId: 900252, name: "Chicken Tikka", kcalPer100g: 148, proteinPer100g: 24.0, carbsPer100g: 2.0, fatPer100g: 5.0, category: "Indian", state: 'cooked', servings: [{ label: '6 pcs ~150g', grams: 150 }] },
  { fdcId: 900253, name: "Egg Curry, home-style", kcalPer100g: 130, proteinPer100g: 9.0, carbsPer100g: 5.0, fatPer100g: 8.0, category: "Indian", state: 'cooked', servings: [{ label: '1 serving ~200g', grams: 200 }] },
  { fdcId: 900254, name: "Mutton Curry, home-style", kcalPer100g: 195, proteinPer100g: 20.0, carbsPer100g: 4.0, fatPer100g: 11.0, category: "Indian", state: 'cooked', servings: [{ label: '1 serving ~200g', grams: 200 }] },
  { fdcId: 900255, name: "Fish Curry, home-style", kcalPer100g: 115, proteinPer100g: 16.0, carbsPer100g: 4.0, fatPer100g: 4.0, category: "Indian", state: 'cooked', servings: [{ label: '1 serving ~200g', grams: 200 }] },
  { fdcId: 900256, name: "Soya Chunk Curry, cooked", kcalPer100g: 110, proteinPer100g: 12.0, carbsPer100g: 8.0, fatPer100g: 3.0, category: "Indian", state: 'cooked', servings: [{ label: '1 katori ~150g', grams: 150 }] },

  // ── GRAINS & STARCHES ───────────────────────────────────────────
  { fdcId: 168878, name: "White Rice, long-grain, raw", kcalPer100g: 365, proteinPer100g: 7.1, carbsPer100g: 80.0, fatPer100g: 0.7, category: "Grains", state: 'raw' },
  { fdcId: 168879, name: "White Rice, cooked", kcalPer100g: 130, proteinPer100g: 2.7, carbsPer100g: 28.2, fatPer100g: 0.3, category: "Grains", state: 'cooked', servings: [{ label: '1 cup ~185g', grams: 185 }, { label: '1 katori ~150g', grams: 150 }] },
  { fdcId: 169704, name: "Brown Rice, cooked", kcalPer100g: 123, proteinPer100g: 2.7, carbsPer100g: 25.6, fatPer100g: 1.0, category: "Grains", state: 'cooked', servings: [{ label: '1 cup ~195g', grams: 195 }] },
  { fdcId: 170588, name: "Rolled Oats / Oatmeal, dry", kcalPer100g: 389, proteinPer100g: 16.9, carbsPer100g: 66.3, fatPer100g: 6.9, category: "Grains", state: 'raw', servings: [{ label: '1 bowl ~40g', grams: 40 }] },
  { fdcId: 900260, name: "Oats, cooked with water", kcalPer100g: 70, proteinPer100g: 2.5, carbsPer100g: 12.0, fatPer100g: 1.4, category: "Grains", state: 'cooked', servings: [{ label: '1 bowl ~250g', grams: 250 }] },
  { fdcId: 900261, name: "Quinoa, cooked", kcalPer100g: 120, proteinPer100g: 4.4, carbsPer100g: 21.0, fatPer100g: 1.9, category: "Grains", state: 'cooked', servings: [{ label: '1 cup ~185g', grams: 185 }] },
  { fdcId: 900262, name: "Cornflakes", kcalPer100g: 372, proteinPer100g: 7.0, carbsPer100g: 84.0, fatPer100g: 0.5, category: "Grains", state: 'cooked', servings: [{ label: '1 bowl ~30g', grams: 30 }] },
  { fdcId: 170093, name: "Sweet Potato, raw, unprepared", kcalPer100g: 86, proteinPer100g: 1.6, carbsPer100g: 20.1, fatPer100g: 0.1, category: "Vegetables", state: 'raw' },
  { fdcId: 170094, name: "Sweet Potato, baked with skin", kcalPer100g: 90, proteinPer100g: 2.0, carbsPer100g: 20.7, fatPer100g: 0.2, category: "Vegetables", state: 'cooked' },
  { fdcId: 170026, name: "Russet Potato, raw", kcalPer100g: 79, proteinPer100g: 2.1, carbsPer100g: 18.1, fatPer100g: 0.1, category: "Vegetables", state: 'raw' },
  { fdcId: 900263, name: "Potato, boiled", kcalPer100g: 87, proteinPer100g: 1.9, carbsPer100g: 20.1, fatPer100g: 0.1, category: "Vegetables", state: 'cooked' },
  { fdcId: 168936, name: "Whole Wheat Bread", kcalPer100g: 247, proteinPer100g: 13.0, carbsPer100g: 41.3, fatPer100g: 3.4, category: "Grains", state: 'cooked', servings: [{ label: '2 slices ~60g', grams: 60 }] },
  { fdcId: 168928, name: "White Bread", kcalPer100g: 265, proteinPer100g: 9.0, carbsPer100g: 49.0, fatPer100g: 3.2, category: "Grains", state: 'cooked', servings: [{ label: '2 slices ~60g', grams: 60 }] },
  { fdcId: 168912, name: "Pasta, dry / uncooked", kcalPer100g: 371, proteinPer100g: 13.0, carbsPer100g: 74.7, fatPer100g: 1.5, category: "Grains", state: 'raw' },
  { fdcId: 168913, name: "Pasta, cooked", kcalPer100g: 158, proteinPer100g: 5.8, carbsPer100g: 30.9, fatPer100g: 0.9, category: "Grains", state: 'cooked', servings: [{ label: '1 cup ~200g', grams: 200 }] },

  // ── DRY PANTRY: FLOUR, DALS, BEANS (raw — weigh dry) ────────────
  { fdcId: 900270, name: "Whole Wheat Flour (Atta), dry", kcalPer100g: 340, proteinPer100g: 12.0, carbsPer100g: 72.0, fatPer100g: 1.7, category: "Pantry", state: 'raw' },
  { fdcId: 900271, name: "All-Purpose Flour (Maida), dry", kcalPer100g: 360, proteinPer100g: 10.0, carbsPer100g: 76.0, fatPer100g: 1.0, category: "Pantry", state: 'raw' },
  { fdcId: 900272, name: "Semolina (Sooji / Rava), dry", kcalPer100g: 360, proteinPer100g: 10.0, carbsPer100g: 73.0, fatPer100g: 1.1, category: "Pantry", state: 'raw' },
  { fdcId: 900273, name: "Gram Flour (Besan), dry", kcalPer100g: 360, proteinPer100g: 22.0, carbsPer100g: 58.0, fatPer100g: 6.7, category: "Pantry", state: 'raw' },
  { fdcId: 900274, name: "Toor Dal, dry", kcalPer100g: 345, proteinPer100g: 22.0, carbsPer100g: 62.0, fatPer100g: 1.5, category: "Legumes", state: 'raw' },
  { fdcId: 900275, name: "Moong Dal, dry", kcalPer100g: 345, proteinPer100g: 24.0, carbsPer100g: 60.0, fatPer100g: 1.2, category: "Legumes", state: 'raw' },
  { fdcId: 900276, name: "Kabuli Chana (Chickpeas), dry", kcalPer100g: 360, proteinPer100g: 19.0, carbsPer100g: 61.0, fatPer100g: 6.0, category: "Legumes", state: 'raw' },
  { fdcId: 900277, name: "Rajma (Kidney Beans), dry", kcalPer100g: 335, proteinPer100g: 23.0, carbsPer100g: 60.0, fatPer100g: 0.8, category: "Legumes", state: 'raw' },
  { fdcId: 900278, name: "Soya Chunks, dry", kcalPer100g: 340, proteinPer100g: 52.0, carbsPer100g: 30.0, fatPer100g: 1.0, category: "Legumes", state: 'raw', servings: [{ label: '½ cup dry ~50g', grams: 50 }] },
  { fdcId: 900279, name: "Flattened Rice (Poha), dry", kcalPer100g: 350, proteinPer100g: 7.0, carbsPer100g: 77.0, fatPer100g: 1.0, category: "Pantry", state: 'raw' },
  { fdcId: 900280, name: "Sugar, white", kcalPer100g: 387, proteinPer100g: 0, carbsPer100g: 100.0, fatPer100g: 0, category: "Pantry", state: 'cooked', servings: [{ label: '1 tsp ~4g', grams: 4 }] },
  { fdcId: 900281, name: "Jaggery (Gur)", kcalPer100g: 380, proteinPer100g: 0.4, carbsPer100g: 98.0, fatPer100g: 0.1, category: "Pantry", state: 'cooked', servings: [{ label: '1 cube ~10g', grams: 10 }] },
  { fdcId: 900282, name: "Honey", kcalPer100g: 304, proteinPer100g: 0.3, carbsPer100g: 82.0, fatPer100g: 0, category: "Pantry", state: 'cooked', servings: [{ label: '1 tbsp ~21g', grams: 21 }] },
  { fdcId: 900283, name: "Salt", kcalPer100g: 0, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 0, category: "Pantry", state: 'cooked' },

  // ── NUTS, SEEDS, FATS & OILS ────────────────────────────────────
  { fdcId: 170567, name: "Peanut Butter, smooth, natural", kcalPer100g: 588, proteinPer100g: 25.1, carbsPer100g: 20.0, fatPer100g: 50.4, category: "Nuts", state: 'cooked', servings: [{ label: '1 tbsp ~16g', grams: 16 }] },
  { fdcId: 170569, name: "Almonds, raw", kcalPer100g: 579, proteinPer100g: 21.2, carbsPer100g: 21.6, fatPer100g: 49.9, category: "Nuts", state: 'cooked', servings: [{ label: '10 pcs ~12g', grams: 12 }, { label: 'handful ~30g', grams: 30 }] },
  { fdcId: 170575, name: "Walnuts, raw halves", kcalPer100g: 654, proteinPer100g: 15.2, carbsPer100g: 13.7, fatPer100g: 65.2, category: "Nuts", state: 'cooked', servings: [{ label: 'handful ~30g', grams: 30 }] },
  { fdcId: 900290, name: "Peanuts, roasted", kcalPer100g: 585, proteinPer100g: 26.0, carbsPer100g: 17.0, fatPer100g: 49.0, category: "Nuts", state: 'cooked', servings: [{ label: 'handful ~30g', grams: 30 }] },
  { fdcId: 900291, name: "Cashews, raw", kcalPer100g: 553, proteinPer100g: 18.0, carbsPer100g: 30.0, fatPer100g: 44.0, category: "Nuts", state: 'cooked', servings: [{ label: 'handful ~30g', grams: 30 }] },
  { fdcId: 900292, name: "Pistachios", kcalPer100g: 562, proteinPer100g: 20.0, carbsPer100g: 28.0, fatPer100g: 45.0, category: "Nuts", state: 'cooked', servings: [{ label: 'handful ~30g', grams: 30 }] },
  { fdcId: 900293, name: "Dates", kcalPer100g: 282, proteinPer100g: 2.5, carbsPer100g: 75.0, fatPer100g: 0.4, category: "Fruits", state: 'cooked', servings: [{ label: '2 pcs ~16g', grams: 16 }] },
  { fdcId: 900294, name: "Raisins", kcalPer100g: 299, proteinPer100g: 3.0, carbsPer100g: 79.0, fatPer100g: 0.5, category: "Fruits", state: 'cooked', servings: [{ label: 'small box ~40g', grams: 40 }] },
  { fdcId: 900295, name: "Dark Chocolate (70%)", kcalPer100g: 545, proteinPer100g: 5.0, carbsPer100g: 60.0, fatPer100g: 31.0, category: "Snacks", state: 'cooked', servings: [{ label: '2 squares ~20g', grams: 20 }] },
  { fdcId: 171413, name: "Olive Oil, extra virgin", kcalPer100g: 884, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 100.0, category: "Fats", state: 'cooked', servings: [{ label: '1 tbsp ~14g', grams: 14 }] },
  { fdcId: 900296, name: "Mustard Oil", kcalPer100g: 884, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 100.0, category: "Fats", state: 'cooked', servings: [{ label: '1 tbsp ~14g', grams: 14 }] },
  { fdcId: 900297, name: "Sunflower Oil", kcalPer100g: 884, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 100.0, category: "Fats", state: 'cooked', servings: [{ label: '1 tbsp ~14g', grams: 14 }] },
  { fdcId: 900298, name: "Coconut Oil", kcalPer100g: 862, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 100.0, category: "Fats", state: 'cooked', servings: [{ label: '1 tbsp ~14g', grams: 14 }] },
  { fdcId: 900299, name: "Coconut, fresh, raw", kcalPer100g: 354, proteinPer100g: 3.3, carbsPer100g: 15.2, fatPer100g: 33.5, category: "Fruits", state: 'cooked' },
  { fdcId: 171415, name: "Avocado, raw", kcalPer100g: 160, proteinPer100g: 2.0, carbsPer100g: 8.5, fatPer100g: 14.7, category: "Fruits", state: 'cooked', servings: [{ label: '½ pc ~75g', grams: 75 }] },
  { fdcId: 900300, name: "Tofu, firm", kcalPer100g: 78, proteinPer100g: 8.0, carbsPer100g: 1.9, fatPer100g: 4.8, category: "Protein", state: 'cooked' },
  { fdcId: 900301, name: "Green Peas, boiled", kcalPer100g: 81, proteinPer100g: 5.4, carbsPer100g: 14.5, fatPer100g: 0.4, category: "Vegetables", state: 'cooked' },

  // ── FRUITS ──────────────────────────────────────────────────────
  { fdcId: 173944, name: "Banana, fresh, raw", kcalPer100g: 89, proteinPer100g: 1.1, carbsPer100g: 22.8, fatPer100g: 0.3, category: "Fruits", state: 'cooked', servings: [{ label: '1 pc ~120g', grams: 120 }] },
  { fdcId: 171688, name: "Apple, with skin, raw", kcalPer100g: 52, proteinPer100g: 0.3, carbsPer100g: 13.8, fatPer100g: 0.2, category: "Fruits", state: 'cooked', servings: [{ label: '1 pc ~180g', grams: 180 }] },
  { fdcId: 173946, name: "Blueberries, raw", kcalPer100g: 57, proteinPer100g: 0.7, carbsPer100g: 14.5, fatPer100g: 0.3, category: "Fruits", state: 'cooked', servings: [{ label: '1 cup ~150g', grams: 150 }] },
  { fdcId: 900310, name: "Mango, raw", kcalPer100g: 60, proteinPer100g: 0.8, carbsPer100g: 15.0, fatPer100g: 0.4, category: "Fruits", state: 'cooked', servings: [{ label: '1 pc ~200g', grams: 200 }] },
  { fdcId: 900311, name: "Papaya, raw", kcalPer100g: 43, proteinPer100g: 0.5, carbsPer100g: 10.8, fatPer100g: 0.3, category: "Fruits", state: 'cooked' },
  { fdcId: 900312, name: "Grapes", kcalPer100g: 69, proteinPer100g: 0.7, carbsPer100g: 18.0, fatPer100g: 0.2, category: "Fruits", state: 'cooked', servings: [{ label: '1 cup ~150g', grams: 150 }] },
  { fdcId: 900313, name: "Pomegranate", kcalPer100g: 83, proteinPer100g: 1.7, carbsPer100g: 18.7, fatPer100g: 1.2, category: "Fruits", state: 'cooked', servings: [{ label: '1 pc ~280g', grams: 280 }] },
  { fdcId: 900314, name: "Watermelon, raw", kcalPer100g: 30, proteinPer100g: 0.6, carbsPer100g: 7.6, fatPer100g: 0.2, category: "Fruits", state: 'cooked', servings: [{ label: '1 wedge ~300g', grams: 300 }] },
  { fdcId: 900315, name: "Guava, raw", kcalPer100g: 68, proteinPer100g: 2.6, carbsPer100g: 14.3, fatPer100g: 1.0, category: "Fruits", state: 'cooked', servings: [{ label: '1 pc ~100g', grams: 100 }] },
  { fdcId: 900316, name: "Pineapple, raw", kcalPer100g: 50, proteinPer100g: 0.5, carbsPer100g: 13.0, fatPer100g: 0.1, category: "Fruits", state: 'cooked' },
  { fdcId: 900317, name: "Orange, raw", kcalPer100g: 47, proteinPer100g: 0.9, carbsPer100g: 11.8, fatPer100g: 0.1, category: "Fruits", state: 'cooked', servings: [{ label: '1 pc ~130g', grams: 130 }] },
  { fdcId: 900318, name: "Kiwi, raw", kcalPer100g: 61, proteinPer100g: 1.1, carbsPer100g: 14.7, fatPer100g: 0.5, category: "Fruits", state: 'cooked' },
  { fdcId: 900319, name: "Strawberries, raw", kcalPer100g: 32, proteinPer100g: 0.7, carbsPer100g: 7.7, fatPer100g: 0.3, category: "Fruits", state: 'cooked', servings: [{ label: '1 cup ~150g', grams: 150 }] },
  { fdcId: 900320, name: "Lemon, raw", kcalPer100g: 29, proteinPer100g: 1.1, carbsPer100g: 9.3, fatPer100g: 0.3, category: "Fruits", state: 'cooked' },

  // ── VEGETABLES & AROMATICS ──────────────────────────────────────
  { fdcId: 170379, name: "Broccoli, raw florets", kcalPer100g: 34, proteinPer100g: 2.8, carbsPer100g: 6.6, fatPer100g: 0.4, category: "Vegetables", state: 'cooked' },
  { fdcId: 170417, name: "Spinach, baby, raw", kcalPer100g: 23, proteinPer100g: 2.9, carbsPer100g: 3.6, fatPer100g: 0.4, category: "Vegetables", state: 'cooked' },
  { fdcId: 900330, name: "Cucumber, raw", kcalPer100g: 15, proteinPer100g: 0.7, carbsPer100g: 3.6, fatPer100g: 0.1, category: "Vegetables", state: 'cooked' },
  { fdcId: 900331, name: "Capsicum / Bell Pepper, raw", kcalPer100g: 31, proteinPer100g: 1.0, carbsPer100g: 6.0, fatPer100g: 0.3, category: "Vegetables", state: 'cooked' },
  { fdcId: 900332, name: "Onion, raw", kcalPer100g: 40, proteinPer100g: 1.1, carbsPer100g: 9.3, fatPer100g: 0.1, category: "Vegetables", state: 'cooked' },
  { fdcId: 900333, name: "Tomato, raw", kcalPer100g: 18, proteinPer100g: 0.9, carbsPer100g: 3.9, fatPer100g: 0.2, category: "Vegetables", state: 'cooked' },
  { fdcId: 900334, name: "Carrot, raw", kcalPer100g: 41, proteinPer100g: 0.9, carbsPer100g: 9.6, fatPer100g: 0.2, category: "Vegetables", state: 'cooked' },
  { fdcId: 900335, name: "Cauliflower, raw", kcalPer100g: 25, proteinPer100g: 1.9, carbsPer100g: 5.0, fatPer100g: 0.3, category: "Vegetables", state: 'cooked' },
  { fdcId: 900336, name: "Cabbage, raw", kcalPer100g: 25, proteinPer100g: 1.3, carbsPer100g: 5.8, fatPer100g: 0.1, category: "Vegetables", state: 'cooked' },
  { fdcId: 900337, name: "Okra / Bhindi, raw", kcalPer100g: 33, proteinPer100g: 1.9, carbsPer100g: 7.5, fatPer100g: 0.2, category: "Vegetables", state: 'cooked' },
  { fdcId: 900338, name: "Brinjal / Eggplant, raw", kcalPer100g: 25, proteinPer100g: 1.0, carbsPer100g: 5.9, fatPer100g: 0.2, category: "Vegetables", state: 'cooked' },
  { fdcId: 900339, name: "Pumpkin, raw", kcalPer100g: 26, proteinPer100g: 1.0, carbsPer100g: 6.5, fatPer100g: 0.1, category: "Vegetables", state: 'cooked' },
  { fdcId: 900340, name: "Mushrooms, raw", kcalPer100g: 22, proteinPer100g: 3.1, carbsPer100g: 3.3, fatPer100g: 0.3, category: "Vegetables", state: 'cooked' },
  { fdcId: 900341, name: "Ginger, raw", kcalPer100g: 80, proteinPer100g: 1.8, carbsPer100g: 17.8, fatPer100g: 0.8, category: "Vegetables", state: 'cooked' },
  { fdcId: 900342, name: "Garlic, raw", kcalPer100g: 149, proteinPer100g: 6.4, carbsPer100g: 33.0, fatPer100g: 0.5, category: "Vegetables", state: 'cooked' },
  { fdcId: 900343, name: "Green Chili, raw", kcalPer100g: 40, proteinPer100g: 2.0, carbsPer100g: 9.5, fatPer100g: 0.2, category: "Vegetables", state: 'cooked' },
  { fdcId: 900344, name: "Coriander Leaves, raw", kcalPer100g: 23, proteinPer100g: 2.1, carbsPer100g: 3.7, fatPer100g: 0.5, category: "Vegetables", state: 'cooked' },
];
