import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, RefreshControl } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  DietProfile,
  FoodLog,
  CustomFood,
  MealSlot,
} from '../../types';
import { localDb } from '../../db/localDb';
import { ProgressRing } from '../../components/ui/DataVisuals';
import {
  Button,
  Card,
  SectionHeader,
  IconButton,
  Screen,
  Input,
} from '../../components/ui/BasicComponents';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Dialog } from '../../components/ui/Modals';
import { toLocalDateKey, shiftDateKey } from '../../lib/dates';
import { defaultMealSlot } from '../../lib/mealSlot';
import {
  Plus,
  Minus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Droplet,
  Compass,
} from 'lucide-react-native';

// Internal subcomponents moved to separate files
import { CustomFoodsModal } from './CustomFoodsModal';
import { DietOnboardingModal } from './DietOnboardingModal';
import { ensureDietProfile } from '../onboarding/onboardingService';
import { syncEngine } from '../../sync/syncEngine';
import { tap, warn } from '../../lib/feedback';

interface DietScreenProps {
  onOpenAddFood: (slot: MealSlot, date: string) => void;
  onOpenExplore: (date: string) => void;
}

export const DietScreen: React.FC<DietScreenProps> = ({ onOpenAddFood, onOpenExplore }) => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const user = localDb.getUser();

  // Selected date YYYY-MM-DD (local calendar day, never UTC).
  const [selectedDate, setSelectedDate] = useState(() => toLocalDateKey());

  // State
  // Seeded synchronously — see the note in HomeScreen. The store is already
  // loaded by the time a tab mounts, so starting empty costs an extra render
  // and a visible empty-then-populated flash.
  const [dietProfile, setDietProfile] = useState<DietProfile | null>(() => localDb.getDietProfile());
  const [foodLogs, setFoodLogs] = useState<FoodLog[]>(() => localDb.getFoodLogs(selectedDate));
  const [waterTotalMl, setWaterTotalMl] = useState<number>(() => localDb.getWaterTotal(selectedDate));
  const [customFoods, setCustomFoods] = useState<CustomFood[]>(() => localDb.getCustomFoods());

  // Modals
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showCustomFoodModal, setShowCustomFoodModal] = useState(false);
  const [showWaterEditDialog, setShowWaterEditDialog] = useState(false);
  const [waterEditInput, setWaterEditInput] = useState('0');
  // Pending food-log delete (confirmed via Dialog below).
  const [deleteLogTarget, setDeleteLogTarget] = useState<FoodLog | null>(null);
  const [targetsError, setTargetsError] = useState<string | null>(null);
  const [targetsRetrying, setTargetsRetrying] = useState(false);

  // Ring display mode: 'remaining' vs 'consumed'
  const [ringDisplayMode, setRingDisplayMode] = useState<'remaining' | 'consumed'>('remaining');

  // Load from localDb
  const refreshDietData = () => {
    setDietProfile(localDb.getDietProfile());
    setFoodLogs(localDb.getFoodLogs(selectedDate));
    setWaterTotalMl(localDb.getWaterTotal(selectedDate));
    setCustomFoods(localDb.getCustomFoods());
  };

  // Pull-to-refresh: force a cloud sync, then repaint from the store.
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    tap();
    setRefreshing(true);
    syncEngine
      .triggerSync('diet_ptr')
      .catch(() => {})
      .finally(() => {
        refreshDietData();
        setRefreshing(false);
      });
  };

  useEffect(() => {
    refreshDietData();
    const unsub = localDb.subscribe(() => {
      refreshDietData();
    });
    return unsub;
  }, [selectedDate]);

  // Macros come from onboarding (User + DietProfile). If no profile exists
  // (legacy account / fresh install), silently backfill from the User row —
  // never pop up a form on first entry to this tab.
  useEffect(() => {
    if (!localDb.getDietProfile() && localDb.getUser()) {
      ensureDietProfile();
    }
  }, []);

  // Compute daily totals
  const dailyTotals = useMemo(() => {
    return foodLogs.reduce(
      (acc, log) => {
        acc.kcal += log.kcal;
        acc.protein += log.proteinG;
        acc.carbs += log.carbsG;
        acc.fat += log.fatG;
        return acc;
      },
      { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [foodLogs]);

  // Date bounds: logging lives on today only — no future days, and the
  // past is browsable for the last 7 days. Editing (food + water) is
  // allowed for today and yesterday; older days are view-only.
  const todayKey = toLocalDateKey();
  const earliestKey = shiftDateKey(todayKey, -6);
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const canGoForward = selectedDate < todayKey;
  const canGoBack = selectedDate > earliestKey;
  const canEdit = selectedDate === todayKey || selectedDate === yesterdayKey;

  // Date nav helpers
  const handleDateShift = (deltaDays: number) => {
    setSelectedDate((prev) => {
      const next = shiftDateKey(prev, deltaDays);
      if (next > todayKey) return todayKey;
      if (next < earliestKey) return earliestKey;
      return next;
    });
  };

  const isToday = selectedDate === todayKey;

  // Roll over to the new day automatically: the screen stays mounted across
  // midnight (keep-mounted tabs), so without this new logs would keep landing
  // on yesterday's date and "today" would look empty / unsaved.
  useEffect(() => {
    const rollover = () => {
      const today = toLocalDateKey();
      setSelectedDate((prev) => (prev < today ? today : prev));
    };
    rollover();
    const timer = setInterval(rollover, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // Water helpers (+500ml quick add / -500ml undo)
  const handleAddWater = (deltaMl: number) => {
    const current = localDb.getWaterTotal(selectedDate);
    const updated = Math.max(0, current + deltaMl);
    localDb.setWaterTotalForDay(selectedDate, updated);
  };

  // Grouped logs by meal slot
  const mealSlots: { id: MealSlot; label: string }[] = [
    { id: 'breakfast', label: 'Breakfast' },
    { id: 'lunch', label: 'Lunch' },
    { id: 'dinner', label: 'Dinner' },
    { id: 'snack', label: 'Snacks' },
  ];

  const targetKcal = dietProfile?.calorieTarget || 2400;
  const targetProtein = dietProfile?.proteinG || 160;
  const targetCarbs = dietProfile?.carbsG || 240;
  const targetFat = dietProfile?.fatG || 65;
  const targetsEstimated = dietProfile == null;

  const kcalRemaining = targetKcal - dailyTotals.kcal;
  const kcalOver = dailyTotals.kcal - targetKcal;
  const isKcalOver = kcalOver > 0;

  const retryTargets = async () => {
    setTargetsRetrying(true);
    setTargetsError(null);
    try {
      await ensureDietProfile();
      refreshDietData();
      if (!localDb.getDietProfile()) {
        setTargetsError('Still no targets — set them manually below.');
      }
    } catch {
      setTargetsError('Could not calculate targets. Check your connection and retry.');
    } finally {
      setTargetsRetrying(false);
    }
  };

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 12) + 96 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.textSecondary} />
        }
      >
        {/* Date Navigator Header */}
        <View style={styles.dateHeader}>
          <View style={styles.dateNav}>
            <IconButton
              size="sm"
              label="Previous Day"
              icon={<ChevronLeft size={18} color={tokens.textPrimary} />}
              onPress={() => handleDateShift(-1)}
              disabled={!canGoBack}
            />
            <Text style={[styles.dateText, { color: tokens.textPrimary }]}>
              {isToday
                ? 'Today'
                : new Date(selectedDate + 'T00:00:00').toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    weekday: 'short',
                  })}
            </Text>
            <IconButton
              size="sm"
              label="Next Day"
              icon={<ChevronRight size={18} color={tokens.textPrimary} />}
              onPress={() => handleDateShift(1)}
              disabled={!canGoForward}
            />
          </View>

          <View style={styles.headerActions}>
            <Button
              size="sm"
              variant="secondary"
              onPress={() => setShowOnboarding(true)}
            >
              Targets
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onPress={() => setShowCustomFoodModal(true)}
            >
              Custom
            </Button>
          </View>
        </View>

        {/* 1. Large Central Calorie Ring */}
        {targetsEstimated && (
          <Card style={styles.targetsNoticeCard}>
            <Text style={[styles.targetsNoticeText, { color: tokens.textSecondary }]}>
              {targetsError ?? 'Targets aren’t set yet — showing estimates.'}
            </Text>
            <View style={styles.targetsNoticeActions}>
              <Button
                size="sm"
                variant="secondary"
                onPress={() => void retryTargets()}
                disabled={targetsRetrying}
              >
                {targetsRetrying ? 'Retrying…' : 'Retry'}
              </Button>
              <Button size="sm" variant="secondary" onPress={() => setShowOnboarding(true)}>
                Set targets
              </Button>
            </View>
          </Card>
        )}
        <Card style={styles.energyCard}>
          <Text style={[styles.energyLabel, { color: tokens.textSecondary }]}>
            Energy Balance
          </Text>

          <ProgressRing
            size={180}
            strokeWidth={14}
            progress={dailyTotals.kcal / (targetKcal || 1)}
            label={
              ringDisplayMode === 'remaining'
                ? `${isKcalOver ? '+' : ''}${Math.round(isKcalOver ? kcalOver : kcalRemaining)}`
                : `${Math.round(dailyTotals.kcal)}`
            }
            sublabel={
              ringDisplayMode === 'remaining'
                ? isKcalOver ? 'Kcal Over' : 'Kcal Left'
                : 'Kcal Consumed'
            }
            color={isKcalOver ? tokens.destructive : '#EC4899'}
            onPress={() =>
              setRingDisplayMode(ringDisplayMode === 'remaining' ? 'consumed' : 'remaining')
            }
          />

          <View style={styles.energyStats}>
            <Text style={[styles.energyStatText, { color: tokens.textSecondary }]}>
              Consumed: <Text style={{ color: tokens.textPrimary, fontWeight: '700' }}>{Math.round(dailyTotals.kcal)}</Text>
            </Text>
            <Text style={[styles.energyDivider, { color: tokens.textSecondary }]}>•</Text>
            <Text style={[styles.energyStatText, { color: tokens.textSecondary }]}>
              Target: <Text style={{ color: tokens.textPrimary, fontWeight: '700' }}>{targetKcal}</Text>
              {(dietProfile as any)?.assignedBy ? (
                <Text style={{ color: tokens.textSecondary }}> · by coach</Text>
              ) : null}
            </Text>
          </View>
        </Card>

        {/* Add Meal Button */}
        {canEdit ? (
          <Button
            onPress={() => onOpenAddFood(defaultMealSlot(), selectedDate)}
            fullWidth
            size="lg"
            icon={<Plus size={20} color="#000000" />}
            style={[styles.addMealButton, { backgroundColor: '#22C55E', borderColor: '#22C55E' }]}
            textColor="#000000"
          >
            Add Meal
          </Button>
        ) : (
          <Card style={{ alignItems: 'center', paddingVertical: 12 }}>
            <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
              Viewing a past day — read-only
            </Text>
          </Card>
        )}

        {/* 2. Three Smaller Macro Rings */}
        <View style={styles.macroGrid}>
          {/* Protein */}
          <Card style={styles.macroCard}>
            <Text style={[styles.macroLabel, { color: tokens.textPrimary }]}>Protein</Text>
            <ProgressRing
              size={80}
              strokeWidth={8}
              progress={dailyTotals.protein / (targetProtein || 1)}
              label={`${Math.round(dailyTotals.protein)}`}
              sublabel="g"
              color={tokens.success}
            />
            <Text style={[styles.macroTarget, { color: tokens.textSecondary }]}>
              Target: {targetProtein}g
            </Text>
          </Card>

          {/* Carbs */}
          <Card style={styles.macroCard}>
            <Text style={[styles.macroLabel, { color: tokens.textPrimary }]}>Carbs</Text>
            <ProgressRing
              size={80}
              strokeWidth={8}
              progress={dailyTotals.carbs / (targetCarbs || 1)}
              label={`${Math.round(dailyTotals.carbs)}`}
              sublabel="g"
              color="#0EA5E9"
            />
            <Text style={[styles.macroTarget, { color: tokens.textSecondary }]}>
              Target: {targetCarbs}g
            </Text>
          </Card>

          {/* Fat */}
          <Card style={styles.macroCard}>
            <Text style={[styles.macroLabel, { color: tokens.textPrimary }]}>Fat</Text>
            <ProgressRing
              size={80}
              strokeWidth={8}
              progress={dailyTotals.fat / (targetFat || 1)}
              label={`${Math.round(dailyTotals.fat)}`}
              sublabel="g"
              color="#F59E0B"
            />
            <Text style={[styles.macroTarget, { color: tokens.textSecondary }]}>
              Target: {targetFat}g
            </Text>
          </Card>
        </View>

        {/* 3. Water Tracker */}
        <Card style={styles.waterCard}>
          <View style={styles.waterInfo}>
            <View style={[styles.waterIconBox, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
              <Droplet size={20} color="#0EA5E9" />
            </View>
            <View>
              <Pressable
                onPress={canEdit ? () => {
                  tap();
                  setWaterEditInput(String(waterTotalMl));
                  setShowWaterEditDialog(true);
                } : undefined}
                disabled={!canEdit}
                accessibilityLabel="Edit exact water amount"
                accessibilityRole={canEdit ? 'button' : undefined}
                hitSlop={8}
                style={({ pressed }) => ({ opacity: pressed && canEdit ? 0.6 : 1 })}
              >
                <Text style={[styles.waterVolume, { color: tokens.textPrimary }]}>
                  {waterTotalMl} ml
                </Text>
              </Pressable>
              <Text style={[styles.waterHint, { color: tokens.textSecondary }]}>
                {canEdit ? 'Tap to edit exact' : 'Read-only'}
              </Text>
            </View>
          </View>

          <View style={styles.waterActions}>
            <Button
              size="sm"
              variant="secondary"
              onPress={() => handleAddWater(-500)}
              disabled={!canEdit || waterTotalMl <= 0}
              icon={<Minus size={14} color={tokens.textPrimary} />}
            >
              500
            </Button>
            <Button
              size="sm"
              onPress={() => handleAddWater(500)}
              disabled={!canEdit}
              icon={<Plus size={14} color={tokens.onAccent} />}
            >
              500 ml
            </Button>
          </View>
        </Card>

        {/* Explore entry */}
        <Pressable
          onPress={() => onOpenExplore(selectedDate)}
          accessibilityLabel="Open Explore"
          style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
        >
          <Card style={styles.exploreCard}>
            <View style={[styles.exploreIconBox, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
              <Compass size={20} color={tokens.textPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.exploreTitle, { color: tokens.textPrimary }]}>
                Explore
              </Text>
              <Text style={[styles.exploreSubtitle, { color: tokens.textSecondary }]}>
                Discover more
              </Text>
            </View>
            <ChevronRight size={18} color={tokens.textSecondary} />
          </Card>
        </Pressable>

        {/* 4. Meal Groups */}
        <SectionHeader
          title="Logged Meals"
          subtitle="Snapshotted nutrition records"
          style={styles.sectionHeader}
        />

        <View style={styles.mealSlotList}>
          {mealSlots.map((slot) => {
            const slotLogs = foodLogs.filter((l) => l.mealSlot === slot.id);
            const slotKcal = Math.round(slotLogs.reduce((sum, l) => sum + l.kcal, 0));

            return (
              <Card key={slot.id} style={styles.slotCard}>
                <View style={styles.slotHeader}>
                  <View>
                    <Text style={[styles.slotTitle, { color: tokens.textPrimary }]}>{slot.label}</Text>
                    <Text style={[styles.slotMeta, { color: tokens.textSecondary }]}>
                      {slotLogs.length} item{slotLogs.length === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={[styles.slotKcal, { color: tokens.textPrimary }]}>{slotKcal} kcal</Text>
                    {canEdit && (
                      <IconButton
                        size="sm"
                        variant="default"
                        label={`Add food to ${slot.label}`}
                        icon={<Plus size={14} color={tokens.textPrimary} />}
                        onPress={() => onOpenAddFood(slot.id as MealSlot, selectedDate)}
                        style={{ width: 30, height: 30, borderRadius: 8 }}
                      />
                    )}
                  </View>
                </View>

                {slotLogs.length > 0 ? (
                  <View style={[styles.slotItems, { borderTopColor: tokens.border }]}>
                    {slotLogs.map((log) => (
                      <View
                        key={log.id}
                        style={[styles.foodRow, { backgroundColor: tokens.surfaceElevated }]}
                      >
                        <View style={styles.foodInfo}>
                          <Text style={[styles.foodName, { color: tokens.textPrimary }]} numberOfLines={1}>
                            {log.name}
                          </Text>
                          <Text style={[styles.foodMeta, { color: tokens.textSecondary }]}>
                            {log.grams ? `${log.grams}g • ` : ''}P: {Math.round(log.proteinG)}g | C: {Math.round(log.carbsG)}g | F: {Math.round(log.fatG)}g
                          </Text>
                          {!!log.notes && (
                            <Text style={[styles.foodNote, { color: tokens.textSecondary }]} numberOfLines={2}>
                              {log.notes}
                            </Text>
                          )}
                        </View>

                        <View style={styles.foodActions}>
                          <Text style={[styles.foodKcal, { color: tokens.textPrimary }]}>
                            {Math.round(log.kcal)}
                          </Text>
                          {canEdit && (
                            <IconButton
                              size="sm"
                              variant="destructive"
                              label="Delete food item"
                              icon={<Trash2 size={14} color="#FFFFFF" />}
                              onPress={() => {
                                warn();
                                setDeleteLogTarget(log);
                              }}
                              style={{ backgroundColor: tokens.destructive, width: 28, height: 28 }}
                            />
                          )}
                        </View>
                      </View>
                    ))}
                  </View>
                ) : canEdit ? (
                  <Pressable
                    onPress={() => onOpenAddFood(slot.id as MealSlot, selectedDate)}
                    accessibilityRole="button"
                    accessibilityLabel={`Log food for ${slot.label}`}
                    style={({ pressed }) => [
                      styles.slotEmptyCta,
                      { borderColor: tokens.border, opacity: pressed ? 0.7 : 1 },
                    ]}
                  >
                    <Plus size={14} color={tokens.textSecondary} />
                    <Text style={[styles.slotEmptyCtaText, { color: tokens.textSecondary }]}>
                      Log your first item
                    </Text>
                  </Pressable>
                ) : null}
              </Card>
            );
          })}
        </View>
      </ScrollView>

      {/* Modals */}
      {showCustomFoodModal && (
        <CustomFoodsModal
          isOpen={showCustomFoodModal}
          onClose={() => setShowCustomFoodModal(false)}
          customFoods={customFoods}
        />
      )}

      {showOnboarding && (
        <DietOnboardingModal
          isOpen={showOnboarding}
          onClose={() => setShowOnboarding(false)}
          user={user}
          currentProfile={dietProfile}
          onSaveProfile={(profile) => {
            localDb.saveDietProfile(profile);
            setShowOnboarding(false);
          }}
        />
      )}

      {/* Delete Food Log Confirm */}
      <Dialog
        isOpen={deleteLogTarget !== null}
        onClose={() => setDeleteLogTarget(null)}
        title="Delete this entry?"
        description={deleteLogTarget ? `"${deleteLogTarget.name}" (${Math.round(deleteLogTarget.kcal)} kcal) will be removed from this day.` : undefined}
        confirmText="Delete"
        confirmVariant="destructive"
        onConfirm={() => {
          if (deleteLogTarget) localDb.deleteFoodLog(deleteLogTarget.id);
          setDeleteLogTarget(null);
        }}
      />

      {/* Edit Water Dialog */}
      <Dialog
        isOpen={showWaterEditDialog}
        onClose={() => setShowWaterEditDialog(false)}
        title="Exact Water Volume"
        confirmText="Save"
        onConfirm={() => {
          const val = parseInt(waterEditInput) || 0;
          localDb.setWaterTotalForDay(selectedDate, Math.max(0, val));
          setShowWaterEditDialog(false);
        }}
      >
        <Input
          label="Milliliters today (ml)"
          type="number"
          value={waterEditInput}
          onChange={setWaterEditInput}
        />
      </Dialog>
    </Screen>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    gap: SPACING.sectionGap,
  },
  dateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 0,
    marginBottom: SPACING.xs,
  },
  dateNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateText: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 80,
    textAlign: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  energyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
    borderRadius: BORDER_RADIUS.lg,
  },
  targetsNoticeCard: {
    gap: SPACING.sm,
    borderRadius: BORDER_RADIUS.lg,
    alignItems: 'center',
  },
  targetsNoticeText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  targetsNoticeActions: {
    flexDirection: 'row',
    gap: 8,
  },
  energyLabel: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: SPACING.lg,
  },
  energyStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.elementGap,
    marginTop: SPACING.lg,
  },
  energyStatText: {
    fontSize: 12,
  },
  energyDivider: {
    fontSize: 12,
    opacity: 0.5,
  },
  addMealButton: {
  },
  macroGrid: {
    flexDirection: 'row',
    gap: SPACING.elementGap,
  },
  macroCard: {
    flex: 1,
    alignItems: 'center',
    padding: SPACING.elementGap,
    gap: SPACING.sm,
    borderRadius: BORDER_RADIUS.lg,
  },
  macroLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  macroTarget: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 4,
  },
  waterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.cardPadding,
    borderRadius: BORDER_RADIUS.lg,
  },
  waterInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.elementGap,
  },
  waterIconBox: {
    width: 44,
    height: 44,
    borderRadius: BORDER_RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  waterVolume: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  waterHint: {
    fontSize: 10,
    marginTop: 2,
  },
  waterActions: {
    flexDirection: 'row',
    gap: 8,
  },
  exploreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.elementGap,
    padding: SPACING.cardPadding,
    borderRadius: BORDER_RADIUS.lg,
  },
  exploreIconBox: {
    width: 44,
    height: 44,
    borderRadius: BORDER_RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  exploreTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  exploreSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  sectionHeader: {
    marginBottom: 0,
  },
  mealSlotList: {
    gap: SPACING.elementGap,
  },
  slotCard: {
    padding: SPACING.cardPadding,
    gap: SPACING.cardPadding,
    borderRadius: BORDER_RADIUS.lg,
  },
  slotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  slotTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  slotMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  slotKcal: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  slotItems: {
    borderTopWidth: 1,
    paddingTop: SPACING.elementGap,
    gap: SPACING.sm,
  },
  slotEmptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: BORDER_RADIUS.md,
    paddingVertical: 12,
  },
  slotEmptyCtaText: {
    fontSize: 13,
    fontWeight: '600',
  },
  foodRow: {
    padding: SPACING.elementGap,
    borderRadius: BORDER_RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  foodInfo: {
    flex: 1,
    marginRight: 12,
  },
  foodName: {
    fontSize: 13,
    fontWeight: '600',
  },
  foodMeta: {
    fontSize: 10,
    marginTop: 2,
  },
  foodNote: {
    fontSize: 11,
    marginTop: 4,
    fontStyle: 'italic',
    lineHeight: 15,
  },
  foodActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  foodKcal: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
