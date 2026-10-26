import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  type ScrollViewInstance,
} from 'react-native';
import { useTheme } from '../../theme/tokens';
import { Screen, BackButton } from '../../components/ui/BasicComponents';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { useKeyboardHeight } from '../../lib/useKeyboardHeight';
import { localDb } from '../../db/localDb';
import { confirm } from '../../lib/feedback';
import {
  fetchCoachThread,
  fetchMyLinks,
  markCoachThreadRead,
  sendCoachMessage,
  getPendingCoachMessages,
  flushChatOutbox,
  subscribeCoachThread,
  readThreadSnapshot,
  writeThreadSnapshot,
  hydrateThreadSnapshot,
  mergeThreadMessages,
  upsertThreadMessage,
  type PendingChatMessage,
} from './myCoachService';
import type { ChatMessage } from '../../types';
import { isLinkLive } from '../../types';
import { ChevronDown, ChevronUp, Dumbbell, Megaphone, Send, Target, UtensilsCrossed } from 'lucide-react-native';

interface CoachChatScreenProps {
  coachId: string;
  coachName: string;
  onBack: () => void;
}

const UPDATE_ICONS = {
  template: Dumbbell,
  recipe: UtensilsCrossed,
  macros: Target,
} as const;

/**
 * Coach-update system card: headline + a View button that expands the frozen
 * diff inline (exercise/meal lines, or before → after macro rows).
 */
const CoachUpdateCard: React.FC<{ message: ChatMessage }> = ({ message }) => {
  const { tokens } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const meta = message.meta;
  const Icon = (meta && UPDATE_ICONS[meta.updateKind]) || Megaphone;
  const changes = meta?.changes ?? [];
  const lines = meta?.lines ?? [];
  const Chevron = expanded ? ChevronUp : ChevronDown;

  return (
    <View
      testID="coach-update-card"
      style={{
        alignSelf: 'stretch',
        padding: 12,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: tokens.accent,
        backgroundColor: tokens.surfaceElevated,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View
          style={{
            width: 36, height: 36, borderRadius: 12,
            alignItems: 'center', justifyContent: 'center',
            backgroundColor: tokens.accent,
          }}
        >
          <Icon size={18} color={tokens.onAccent} />
        </View>
        <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', lineHeight: 20, color: tokens.textPrimary }}>
          {message.body}
        </Text>
      </View>

      {(lines.length > 0 || changes.length > 0) ? (
        <>
          <Pressable
            testID="coach-update-toggle"
            onPress={() => setExpanded((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Hide changes' : 'View changes'}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
              gap: 4, paddingVertical: 8, borderRadius: 10,
              backgroundColor: tokens.accent,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={{ fontSize: 13, fontWeight: '800', color: tokens.onAccent }}>
              {expanded ? 'Hide' : 'View changes'}
            </Text>
            <Chevron size={15} color={tokens.onAccent} />
          </Pressable>

          {expanded ? (
            <View testID="coach-update-diff" style={{ gap: 6, paddingTop: 2 }}>
              {changes.map((c) => (
                <View
                  key={c.label}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: tokens.textSecondary }}>
                    {c.label}
                  </Text>
                  <Text style={{ fontSize: 13, color: tokens.textSecondary, textDecorationLine: 'line-through' }}>
                    {c.before}
                  </Text>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: tokens.accent }}>→</Text>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: tokens.textPrimary }}>
                    {c.after}
                  </Text>
                </View>
              ))}
              {lines.map((line, idx) => (
                <Text key={`${idx}-${line}`} style={{ fontSize: 13, lineHeight: 19, color: tokens.textPrimary }}>
                  • {line}
                </Text>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
};

export const CoachChatScreen: React.FC<CoachChatScreenProps> = ({ coachId, coachName, onBack }) => {
  const { tokens } = useTheme();
  // Seed from the thread snapshot so previous chats paint instantly —
  // the network refresh below runs silently behind.
  const [messages, setMessages] = useState<ChatMessage[]>(() => readThreadSnapshot(coachId)?.messages ?? []);
  const [myId, setMyId] = useState<string>(() => readThreadSnapshot(coachId)?.myId ?? '');
  const [pending, setPending] = useState<PendingChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  // Program liveness gates the composer: expired/revoked threads are
  // read-only history (RLS rejects sends too — this is just the UI half).
  const [canSend, setCanSend] = useState(true);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const keyboardHeight = useKeyboardHeight();

  useEffect(() => {
    let cancelled = false;
    void fetchMyLinks()
      .then((rows) => {
        if (cancelled) return;
        const link = rows.find((l) => l.coachId === coachId);
        setCanSend(!!link && isLinkLive(link));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [coachId]);

  const reload = async () => {
    try {
      const res = await fetchCoachThread(coachId);
      setMessages((prev) => mergeThreadMessages(prev, res.messages));
      setMyId(res.myId);
      setPending((await getPendingCoachMessages()).filter((p) => p.coachId === coachId));
      await markCoachThreadRead(coachId).catch(() => {});
    } catch {
      setPending((await getPendingCoachMessages()).filter((p) => p.coachId === coachId));
    }
  };

  useEffect(() => {
    let cancelled = false;
    // Cold start: disk snapshot fills what memory doesn't have yet.
    void hydrateThreadSnapshot(coachId).then((snap) => {
      if (!cancelled && snap && snap.messages.length > 0) {
        setMessages((prev) => mergeThreadMessages(prev, snap.messages));
        setMyId(snap.myId);
      }
    });
    void reload();
    void flushChatOutbox().then(() => void reload());
    const unsub = subscribeCoachThread(coachId, (msg) => {
      setMessages((prev) => upsertThreadMessage(prev, msg));
      setMyId(msg.clientId);
      void markCoachThreadRead(coachId).catch(() => {});
    });
    return () => {
      cancelled = true;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coachId]);

  // Persist every settled state so the next open paints instantly.
  useEffect(() => {
    if (messages.length > 0 && myId) writeThreadSnapshot(coachId, messages, myId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, myId, coachId]);

  const scrollToEnd = () => {
    scrollRef.current?.scrollToEnd({ animated: true });
  };

  // The keyboard can grow after opening (predictive bar, suggestion strip)
  // — re-pin to the latest message when the measured height changes.
  useEffect(() => {
    if (keyboardHeight > 0) scrollToEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyboardHeight]);

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft('');
    confirm();
    // Optimistic bubble: the message paints instantly (slightly dimmed via
    // the pending style) and reconciles against the server below — the old
    // path waited for the full round-trip before showing anything.
    const tempId = `temp_${Date.now()}`;
    const sender = myId || localDb.getUser()?.id || '';
    const now = new Date().toISOString();
    const optimisticMessage: ChatMessage = {
      id: tempId,
      coachId,
      clientId: sender,
      senderId: sender,
      body: text,
      createdAt: now,
      readAt: null,
      kind: 'text',
      meta: null,
    };
    setMyId(sender);
    setMessages((prev) => upsertThreadMessage(prev, optimisticMessage));
    scrollToEnd();
    try {
      const result = await sendCoachMessage(coachId, text);
      if (result === 'queued') {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setPending((await getPendingCoachMessages()).filter((p) => p.coachId === coachId));
      } else {
        await reload();
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(text);
    } finally {
      setSending(false);
      scrollToEnd();
    }
  };

  return (
    <Screen style={{ paddingTop: 4 }}>
      {/* Measured-height padding lifts the composer fully above the keyboard.
          KeyboardAvoidingView under-shifted inside absolute-fill overlays. */}
      <View
        testID="coach-chat-body"
        style={{ flex: 1, paddingBottom: keyboardHeight > 0 ? keyboardHeight + 8 : 0 }}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: SPACING.xs }}>
          <BackButton onPress={onBack} />
          <View>
            <Text style={{ fontSize: 18, fontWeight: '800', color: tokens.textPrimary }} numberOfLines={1}>
              {coachName}
            </Text>
            <Text style={{ fontSize: 12, color: tokens.textSecondary }}>Your coach</Text>
          </View>
        </View>

        {/* Messages */}
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 12, flexGrow: 1 }}
          onContentSizeChange={scrollToEnd}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 && pending.length === 0 ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: tokens.textPrimary }}>
                No messages yet
              </Text>
              <Text style={{ fontSize: 12, marginTop: 4, color: tokens.textSecondary }}>
                Say hello to {coachName.split(' ')[0] || 'your coach'}.
              </Text>
            </View>
          ) : (
            <>
              {messages.map((m) => {
                if (m.kind === 'system') {
                  return <CoachUpdateCard key={m.id} message={m} />;
                }
                const mine = m.senderId === myId;
                return (
                  <View
                    key={m.id}
                    style={{
                      alignSelf: mine ? 'flex-end' : 'flex-start',
                      maxWidth: '80%',
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 18,
                      borderBottomRightRadius: mine ? 6 : 18,
                      borderBottomLeftRadius: mine ? 18 : 6,
                      backgroundColor: mine ? tokens.accent : tokens.surfaceElevated,
                      borderWidth: mine ? 0 : 1,
                      borderColor: tokens.border,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        lineHeight: 20,
                        color: mine ? tokens.onAccent : tokens.textPrimary,
                      }}
                    >
                      {m.body}
                    </Text>
                  </View>
                );
              })}
              {pending.map((p) => (
                <View
                  key={p.id}
                  style={{
                    alignSelf: 'flex-end',
                    maxWidth: '80%',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 18,
                    borderBottomRightRadius: 6,
                    backgroundColor: tokens.surfaceElevated,
                    borderWidth: 1,
                    borderColor: tokens.border,
                    opacity: 0.7,
                  }}
                >
                  <Text style={{ fontSize: 14, lineHeight: 20, color: tokens.textPrimary }}>
                    {p.body}
                  </Text>
                  <Text style={{ fontSize: 10, marginTop: 2, color: tokens.textSecondary }}>
                    Sending when online…
                  </Text>
                </View>
              ))}
            </>
          )}
        </ScrollView>

        {/* Composer — hidden once the program ends (read-only history) */}
        {canSend ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, marginBottom: 16 }}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onFocus={scrollToEnd}
            placeholder="Message your coach…"
            placeholderTextColor={tokens.textDisabled}
            multiline
            style={{
              flex: 1,
              minHeight: 44,
              maxHeight: 110,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: BORDER_RADIUS.md,
              borderWidth: 1,
              fontSize: 15,
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.border,
              color: tokens.textPrimary,
            }}
            onSubmitEditing={handleSend}
          />
          <Pressable
            onPress={handleSend}
            accessibilityLabel="Send message"
            style={({ pressed }) => ({
              width: 44, height: 44, borderRadius: 22,
              alignItems: 'center', justifyContent: 'center',
              backgroundColor: tokens.accent,
              opacity: pressed || sending ? 0.7 : 1,
            })}
          >
            <Send size={18} color={tokens.onAccent} />
          </Pressable>
        </View>
        ) : (
        <View
          style={{
            padding: 12,
            borderRadius: BORDER_RADIUS.md,
            borderWidth: 1,
            marginVertical: 8,
            alignItems: 'center',
            backgroundColor: tokens.surfaceElevated,
            borderColor: tokens.border,
          }}
        >
          <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
            Program ended — history is read-only. Ask your coach to renew to chat again.
          </Text>
        </View>
        )}
      </View>
    </Screen>
  );
};
