import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable, RefreshControl } from 'react-native';
import { useTheme } from '../../theme/tokens';
import {
  Screen,
  Card,
  Button,
  Input,
  SectionHeader,
  Chip,
  BackButton,
} from '../../components/ui/BasicComponents';
import { Dialog, BottomSheet } from '../../components/ui/Modals';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { localDb, generateId } from '../../db/localDb';
import { syncEngine } from '../../sync/syncEngine';
import {
  fetchMyLinks,
  lookupCoachByCode,
  requestPairing,
  revokePairing,
  updateSharingScope,
  updateAiDataProcessingConsent,
  fetchCoachCard,
  fetchCoachUnreadCount,
  validatePairingFields,
  describeCloudError,
  readMyCoachSnapshot,
  writeMyCoachSnapshot,
} from './myCoachService';
import type { CoachClientLink, CoachCard, SharingScope } from '../../types';
import { isLinkLive, programDaysLeft } from '../../types';
import { MessageCircle, ShieldCheck, UserPlus } from 'lucide-react-native';

const SCOPES: { id: SharingScope; label: string; hint: string }[] = [
  { id: 'workouts', label: 'Workouts', hint: 'Sessions, sets & templates' },
  { id: 'nutrition', label: 'Nutrition', hint: 'Food logs, targets & recipes' },
  { id: 'body', label: 'Body metrics', hint: 'Weight, height & profile' },
];

interface MyCoachScreenProps {
  onBack: () => void;
  onOpenChat: (coachId: string, coachName: string) => void;
}

export const MyCoachScreen: React.FC<MyCoachScreenProps> = ({ onBack, onOpenChat }) => {
  const { tokens } = useTheme();
  // Seeded from the session cache when reopening Settings, so the second
  // open paints instantly with zero network calls instead of reloading.
  const [links, setLinks] = useState<CoachClientLink[]>(() => readMyCoachSnapshot()?.links ?? []);
  const [cards, setCards] = useState<Record<string, CoachCard>>(() => readMyCoachSnapshot()?.cards ?? {});
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<CoachCard | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [firstLoad, setFirstLoad] = useState(() => !readMyCoachSnapshot());
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  const [unreadByCoach, setUnreadByCoach] = useState<Record<string, number>>(
    () => readMyCoachSnapshot()?.unreadByCoach ?? {}
  );
  // Pairing request form (contact + goals + message the coach sees pre-accept).
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqContact, setReqContact] = useState('');
  const [reqGoals, setReqGoals] = useState('');
  const [reqMessage, setReqMessage] = useState('');
  const [reqError, setReqError] = useState<string | null>(null);
  const [aiConsentBusy, setAiConsentBusy] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const rows = await fetchMyLinks();
      setLinks(rows);
      // Mirror pairings into the offline store so the Workout Coach tab can
      // filter programs to currently-linked coaches without a network call.
      localDb.setLinkedCoaches(rows);
      const ids = [...new Set(rows.map((r) => r.coachId))];
      const entries = await Promise.all(
        ids.map(async (id) => [id, await fetchCoachCard(id).catch(() => null)] as const)
      );
      const map: Record<string, CoachCard> = {};
      for (const [id, card] of entries) {
        if (card) map[id] = card;
      }
      setCards(map);
      // Unread dots (coach messages + update cards). Cleared by opening the
      // chat, which marks the thread read.
      const unreadEntries = await Promise.all(
        ids.map(async (id) => [id, await fetchCoachUnreadCount(id)] as const)
      );
      const unreadMap: Record<string, number> = {};
      for (const [id, count] of unreadEntries) {
        if (count > 0) unreadMap[id] = count;
      }
      setUnreadByCoach(unreadMap);
      // Session cache: subsequent Settings opens read this instead of
      // hitting the network again. Mutations rewrite it via refresh().
      writeMyCoachSnapshot({ links: rows, cards: map, unreadByCoach: unreadMap });
    } catch (e) {
      // Warm cache stays on screen — the banner explains, the list remains.
      setError(describeCloudError(e, 'Loading your coaches'));
    } finally {
      setRefreshing(false);
      setFirstLoad(false);
    }
  };

  useEffect(() => {
    // Load-once: a warm session cache paints instantly with zero network
    // calls. Only a cold open (or a new account) fetches. Pull-to-refresh
    // and pairing mutations still force a reload via refresh().
    if (readMyCoachSnapshot()) {
      setFirstLoad(false);
      return;
    }
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLookup = async () => {
    setError(null);
    setPreview(null);
    if (!code.trim()) return;
    setLookingUp(true);
    try {
      const card = await lookupCoachByCode(code);
      if (!card) setError('No coach found with that code. Check it and retry.');
      else setPreview(card);
    } catch {
      setError('Lookup failed. Check your connection and retry.');
    } finally {
      setLookingUp(false);
    }
  };

  const openRequestForm = () => {
    if (!preview || busy) return;
    setReqError(null);
    setShowRequestForm(true);
  };

  const handleRequest = async () => {
    if (!preview || busy) return;
    // The coach reads these before accepting: WhatsApp + goals required,
    // short message optional.
    const fieldError = validatePairingFields(reqContact, reqGoals);
    if (fieldError) {
      setReqError(fieldError);
      return;
    }
    setReqError(null);
    setBusy(true);
    setError(null);
    try {
      await requestPairing(preview.id, {
        name: localDb.getUser()?.name || '',
        contact: reqContact,
        goals: reqGoals,
        message: reqMessage,
      });
      // Consent trail: pairing = explicit data-sharing consent (GDPR Art. 6).
      const user = localDb.getUser();
      if (user) {
        localDb.addConsent({
          id: generateId(),
          userId: user.id,
          type: 'coach_sharing',
          documentVersion: '1.0',
          acceptedAt: new Date().toISOString(),
        });
        syncEngine.triggerSync('coach_pair').catch(() => {});
      }
      setCode('');
      setPreview(null);
      setShowRequestForm(false);
      setReqContact('');
      setReqGoals('');
      setReqMessage('');
      await refresh();
    } catch {
      setError('Pairing request failed. Retry when online.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget || busy) return;
    setBusy(true);
    try {
      await revokePairing(revokeTarget);
      setRevokeTarget(null);
      await refresh();
    } catch {
      setError('Revoke failed. Retry when online — your data stays on this device either way.');
    } finally {
      setBusy(false);
    }
  };

  const handleScopeToggle = async (link: CoachClientLink, scope: SharingScope) => {
    const has = link.sharingScope.includes(scope);
    const next = has ? link.sharingScope.filter((s) => s !== scope) : [...link.sharingScope, scope];
    if (next.length === 0) {
      setError('Keep at least one category, or revoke pairing to stop all sharing.');
      return;
    }
    setLinks((prev) => prev.map((l) => (l.coachId === link.coachId ? { ...l, sharingScope: next } : l)));
    try {
      await updateSharingScope(link.coachId, next);
      // Write-through: the optimistic toggle above bypasses refresh(), so
      // mirror it into the session cache to keep reopen-instant data correct.
      const snap = readMyCoachSnapshot();
      if (snap) {
        writeMyCoachSnapshot({
          links: snap.links.map((l) => (l.coachId === link.coachId ? { ...l, sharingScope: next } : l)),
          cards: snap.cards,
          unreadByCoach: snap.unreadByCoach,
        });
      }
    } catch {
      setError('Scope update failed offline — will retry. Pull to refresh to confirm.');
      await refresh();
    }
  };

  const handleAiConsentToggle = async (link: CoachClientLink) => {
    if (aiConsentBusy) return;
    const enabled = !link.aiDataProcessing;
    setError(null);
    setAiConsentBusy(true);
    setLinks((prev) => prev.map((item) =>
      item.coachId === link.coachId ? { ...item, aiDataProcessing: enabled } : item
    ));
    try {
      await updateAiDataProcessingConsent(link.coachId, enabled);
      const snap = readMyCoachSnapshot();
      if (snap) {
        writeMyCoachSnapshot({
          links: snap.links.map((item) =>
            item.coachId === link.coachId ? { ...item, aiDataProcessing: enabled } : item
          ),
          cards: snap.cards,
          unreadByCoach: snap.unreadByCoach,
        });
      }
    } catch {
      setLinks((prev) => prev.map((item) =>
        item.coachId === link.coachId ? { ...item, aiDataProcessing: link.aiDataProcessing } : item
      ));
      setError('AI data permission could not be updated. Check your connection and pull to refresh.');
    } finally {
      setAiConsentBusy(false);
    }
  };

  const active = links.filter((l) => isLinkLive(l));
  const pending = links.filter((l) => l.status === 'pending');
  const expired = links.filter((l) => !isLinkLive(l) && l.status !== 'pending' && l.status !== 'revoked');

  return (
    <Screen style={{ paddingTop: 4 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: SPACING.sectionGap, paddingBottom: 60, paddingTop: SPACING.md }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={tokens.textSecondary} />
        }
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: SPACING.xs }}>
          <BackButton onPress={onBack} />
          <View>
            <Text style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: tokens.textPrimary }}>
              My Coach
            </Text>
            <Text style={{ fontSize: 12, marginTop: 2, color: tokens.textSecondary }}>
              Pairing, sharing & messages
            </Text>
          </View>
        </View>

        {error && (
          <View
            style={{
              padding: 12, borderRadius: BORDER_RADIUS.md, borderWidth: 1,
              backgroundColor: tokens.surfaceElevated, borderColor: tokens.destructive,
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: tokens.destructive }}>{error}</Text>
          </View>
        )}

        {/* Active pairings */}
        {firstLoad && !error && (
          <>
            {[0, 1].map((i) => (
              <Card key={`skeleton-${i}`} style={{ gap: 8, opacity: 0.7 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View
                    style={{
                      width: 52, height: 52, borderRadius: 26,
                      backgroundColor: tokens.border,
                    }}
                  />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ height: 14, borderRadius: 7, backgroundColor: tokens.border, width: '60%' }} />
                    <View style={{ height: 12, borderRadius: 6, backgroundColor: tokens.border, width: '40%' }} />
                  </View>
                </View>
              </Card>
            ))}
          </>
        )}
        {active.map((link) => {
          const card = cards[link.coachId];
          return (
            <Card key={link.coachId} style={{ gap: SPACING.elementGap }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View
                  style={{
                    width: 52, height: 52, borderRadius: 26,
                    alignItems: 'center', justifyContent: 'center',
                    backgroundColor: tokens.accent,
                  }}
                >
                  <Text style={{ fontWeight: '800', fontSize: 17, color: tokens.onAccent }}>
                    {(card?.name?.trim().split(' ')[0] || 'C').slice(0, 2).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: tokens.textPrimary }} numberOfLines={1}>
                      {card?.name || 'Coach'}
                    </Text>
                    <ShieldCheck size={14} color={tokens.success} />
                    {unreadByCoach[link.coachId] ? (
                      <View
                        accessibilityRole="text"
                        accessibilityLabel={`${unreadByCoach[link.coachId]} unread message${unreadByCoach[link.coachId] === 1 ? '' : 's'}`}
                        style={{
                          minWidth: 20, height: 20, borderRadius: 10,
                          alignItems: 'center', justifyContent: 'center',
                          paddingHorizontal: 6,
                          backgroundColor: tokens.accent,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '800', color: tokens.onAccent }}>
                          {unreadByCoach[link.coachId] > 9 ? '9+' : unreadByCoach[link.coachId]}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={{ fontSize: 12, marginTop: 1, color: tokens.textSecondary }} numberOfLines={1}>
                    {card?.gym ? `${card.gym} · ` : ''}{card?.specialties.slice(0, 2).join(' · ') || 'Paired coach'}
                  </Text>
                  <Text style={{ fontSize: 12, marginTop: 1, fontWeight: '700', color: tokens.textSecondary }}>
                    {programDaysLeft(link)} day{programDaysLeft(link) === 1 ? '' : 's'} left in program
                  </Text>
                </View>
                <View>
                  <Button
                    size="sm"
                    onPress={() => onOpenChat(link.coachId, cards[link.coachId]?.name || 'Coach')}
                    style={{ backgroundColor: '#22C55E', borderColor: '#22C55E' }}
                    textColor="#000000"
                  >
                    <MessageCircle size={14} color="#000000" />
                  </Button>
                  {unreadByCoach[link.coachId] ? (
                    <View
                      accessibilityRole="text"
                      accessibilityLabel={`New message from ${card?.name || 'coach'}`}
                      style={{
                        position: 'absolute',
                        top: -3,
                        right: -3,
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        backgroundColor: '#22C55E',
                        borderWidth: 2,
                        borderColor: tokens.bg,
                      }}
                    />
                  ) : null}
                </View>
              </View>

              <SectionHeader title="Shares with coach" subtitle="Turn off anything private — takes effect on next sync" />
              <View style={{ gap: 8 }}>
                {SCOPES.map((s) => {
                  const on = link.sharingScope.includes(s.id);
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => void handleScopeToggle(link, s.id)}
                      style={({ pressed }) => ({
                        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                        paddingVertical: 10, paddingHorizontal: 12,
                        borderRadius: BORDER_RADIUS.md, borderWidth: 1,
                        borderColor: on ? tokens.accent : tokens.border,
                        backgroundColor: tokens.surfaceElevated,
                        opacity: pressed ? 0.7 : 1,
                      })}
                    >
                      <View>
                        <Text style={{ fontSize: 14, fontWeight: '700', color: tokens.textPrimary }}>
                          {s.label}
                        </Text>
                        <Text style={{ fontSize: 12, color: tokens.textSecondary }}>{s.hint}</Text>
                      </View>
                      <View
                        style={{
                          width: 44, height: 26, borderRadius: 13,
                          backgroundColor: on ? tokens.accent : tokens.border,
                          alignItems: on ? 'flex-end' : 'flex-start',
                          justifyContent: 'center', paddingHorizontal: 3,
                        }}
                      >
                        <View
                          style={{
                            width: 20, height: 20, borderRadius: 10,
                            backgroundColor: on ? tokens.onAccent : tokens.surface,
                          }}
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={() => void handleAiConsentToggle(link)}
                disabled={aiConsentBusy}
                accessibilityRole="switch"
                accessibilityState={{ checked: link.aiDataProcessing }}
                accessibilityLabel="Allow coach AI to process my shared data"
                style={({ pressed }) => ({
                  flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                  paddingVertical: 10, paddingHorizontal: 12,
                  borderRadius: BORDER_RADIUS.md, borderWidth: 1,
                  borderColor: link.aiDataProcessing ? tokens.accent : tokens.border,
                  backgroundColor: tokens.surfaceElevated,
                  opacity: pressed || aiConsentBusy ? 0.55 : 1,
                })}
              >
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: tokens.textPrimary }}>
                    Allow Coach AI
                  </Text>
                  <Text style={{ fontSize: 12, lineHeight: 17, color: tokens.textSecondary }}>
                    {link.aiDataProcessing
                      ? 'Your coach may ask Gemini about the data categories you share. Turn this off anytime.'
                      : 'Your shared records stay out of Gemini unless you opt in. You can revoke this anytime.'}
                  </Text>
                </View>
                <View
                  style={{
                    width: 44, height: 26, borderRadius: 13,
                    backgroundColor: link.aiDataProcessing ? tokens.accent : tokens.border,
                    alignItems: link.aiDataProcessing ? 'flex-end' : 'flex-start',
                    justifyContent: 'center', paddingHorizontal: 3,
                  }}
                >
                  <View
                    style={{
                      width: 20, height: 20, borderRadius: 10,
                      backgroundColor: link.aiDataProcessing ? tokens.onAccent : tokens.surface,
                    }}
                  />
                </View>
              </Pressable>

              <Button variant="destructive" fullWidth size="sm" onPress={() => setRevokeTarget(link.coachId)}>
                Revoke Access
              </Button>
            </Card>
          );
        })}

        {/* Pending requests */}
        {pending.map((link) => (
          <Card key={link.coachId} style={{ gap: SPACING.elementGap }}>
            <SectionHeader
              title={link.invitedBy === 'client' ? 'Request sent' : 'Coach invited you'}
              subtitle="Waiting for the coach to accept"
            />
            <Text style={{ fontSize: 13, color: tokens.textSecondary }}>
              {cards[link.coachId]?.name || 'Your coach'} hasn't accepted yet. You can cancel the request below.
            </Text>
            <Button variant="secondary" fullWidth size="sm" onPress={() => setRevokeTarget(link.coachId)}>
              Cancel Request
            </Button>
          </Card>
        ))}

        {/* Expired programs */}
        {expired.map((link) => (
          <Card key={link.coachId} style={{ gap: SPACING.elementGap }}>
            <SectionHeader title="Program ended" subtitle="Ask your coach to renew" />
            <Text style={{ fontSize: 13, color: tokens.textSecondary }}>
              Your program with {cards[link.coachId]?.name || 'your coach'} has ended.
              Chat is read-only — ask them to renew{link.programMonths ? ` for ${link.programMonths} more month${link.programMonths === 1 ? '' : 's'}` : ''}, or send a fresh request.
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  variant="secondary"
                  fullWidth
                  size="sm"
                  onPress={() => onOpenChat(link.coachId, cards[link.coachId]?.name || 'Coach')}
                >
                  View History
                </Button>
              </View>
              <View style={{ flex: 1 }}>
                <Button variant="secondary" fullWidth size="sm" onPress={() => setRevokeTarget(link.coachId)}>
                  Remove
                </Button>
              </View>
            </View>
          </Card>
        ))}

        {/* Pair with a code */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Pair with a coach" subtitle="Enter the code from your coach" />
          <Input
            label="Invite Code"
            value={code}
            onChange={(v) => {
              setCode(v.toUpperCase());
              setPreview(null);
            }}
            placeholder="A1B2C3"
          />
          <Button variant="secondary" fullWidth onPress={handleLookup} disabled={lookingUp || !code.trim()}>
            {lookingUp ? 'Looking up…' : 'Find Coach'}
          </Button>

          {preview && (
            <View
              style={{
                gap: 8, padding: 12,
                borderRadius: BORDER_RADIUS.md, borderWidth: 1,
                borderColor: tokens.border, backgroundColor: tokens.surfaceElevated,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View
                  style={{
                    width: 44, height: 44, borderRadius: 22,
                    alignItems: 'center', justifyContent: 'center',
                    backgroundColor: tokens.accent,
                  }}
                >
                  <Text style={{ fontWeight: '800', color: tokens.onAccent }}>
                    {(preview.name.trim().split(' ')[0] || 'C').slice(0, 2).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: tokens.textPrimary }} numberOfLines={1}>
                    {preview.name}
                  </Text>
                  <Text style={{ fontSize: 12, color: tokens.textSecondary }} numberOfLines={1}>
                    {preview.gym ? `${preview.gym} · ` : ''}{preview.specialties.slice(0, 3).join(' · ')}
                  </Text>
                </View>
                <UserPlus size={18} color={tokens.textSecondary} />
              </View>
              {preview.bio ? (
                <Text style={{ fontSize: 13, lineHeight: 18, color: tokens.textSecondary }}>
                  {preview.bio}
                </Text>
              ) : null}
              {preview.description ? (
                <Text style={{ fontSize: 13, lineHeight: 18, color: tokens.textSecondary }}>
                  {preview.description}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {['workouts', 'nutrition', 'body'].map((s) => (
                  <Chip key={s} label={s === 'body' ? 'Body metrics' : s[0].toUpperCase() + s.slice(1)} selected={false} />
                ))}
              </View>
              <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
                Pairing shares the categories above. You can restrict or revoke anytime.
              </Text>
              <Button
                fullWidth
                onPress={openRequestForm}
                disabled={busy}
                style={{ backgroundColor: '#22C55E', borderColor: '#22C55E' }}
                textColor="#000000"
              >
                Request Pairing
              </Button>
            </View>
          )}
        </Card>
      </ScrollView>

      <Dialog
        isOpen={revokeTarget !== null}
        onClose={() => setRevokeTarget(null)}
        title={links.find((l) => l.coachId === revokeTarget)?.status === 'pending' ? 'Cancel Request?' : 'Revoke Access?'}
        description="Your coach immediately loses access to your training and nutrition data. Your local data is unaffected."
        confirmText={busy ? 'Working…' : 'Confirm'}
        confirmVariant="destructive"
        onConfirm={handleRevoke}
      />

      <BottomSheet
        isOpen={showRequestForm}
        onClose={() => setShowRequestForm(false)}
        title={`Request ${preview?.name || 'coach'}`}
        subtitle="Your coach reads this before accepting."
        size="md"
      >
        <View style={{ gap: SPACING.elementGap, paddingBottom: SPACING.md }}>
          <View>
            <Text style={{ fontSize: 13, fontWeight: '500', color: tokens.textSecondary, marginBottom: 8 }}>
              Your name
            </Text>
            <Text style={{ fontSize: 15, fontWeight: '700', color: tokens.textPrimary }}>
              {localDb.getUser()?.name || 'Athlete'}
            </Text>
          </View>
          <Input
            label="WhatsApp number"
            value={reqContact}
            onChange={setReqContact}
            placeholder="+91 98765 43210"
            maxLength={200}
          />
          <Input
            label="Your goals"
            value={reqGoals}
            onChange={setReqGoals}
            placeholder="e.g. Lose 8 kg in 4 months and build upper-body strength"
            multiline
            numberOfLines={3}
            maxLength={500}
          />
          <Input
            label="Message for coach (optional)"
            value={reqMessage}
            onChange={setReqMessage}
            placeholder="Anything they should know first — injuries, schedule…"
            multiline
            numberOfLines={2}
            maxLength={500}
          />
          {reqError ? (
            <Text style={{ fontSize: 12, fontWeight: '700', color: tokens.destructive }}>
              {reqError}
            </Text>
          ) : null}
          <Button
            fullWidth
            onPress={handleRequest}
            disabled={busy}
            style={{ backgroundColor: '#22C55E', borderColor: '#22C55E' }}
            textColor="#000000"
          >
            {busy ? 'Sending…' : 'Send Request'}
          </Button>
        </View>
      </BottomSheet>
    </Screen>
  );
};
