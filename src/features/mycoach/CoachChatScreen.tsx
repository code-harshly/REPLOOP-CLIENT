import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
} from 'react-native';
import { useTheme } from '../../theme/tokens';
import { Screen } from '../../components/ui/BasicComponents';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { useKeyboardHeight } from '../../lib/useKeyboardHeight';
import {
  fetchCoachThread,
  fetchMyLinks,
  markCoachThreadRead,
  sendCoachMessage,
  getPendingCoachMessages,
  flushChatOutbox,
  subscribeCoachThread,
  type PendingChatMessage,
} from './myCoachService';
import type { ChatMessage } from '../../types';
import { isLinkLive } from '../../types';
import { ChevronLeft, Send } from 'lucide-react-native';

interface CoachChatScreenProps {
  coachId: string;
  coachName: string;
  onBack: () => void;
}

export const CoachChatScreen: React.FC<CoachChatScreenProps> = ({ coachId, coachName, onBack }) => {
  const { tokens } = useTheme();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [myId, setMyId] = useState<string>('');
  const [pending, setPending] = useState<PendingChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  // Program liveness gates the composer: expired/revoked threads are
  // read-only history (RLS rejects sends too — this is just the UI half).
  const [canSend, setCanSend] = useState(true);
  const scrollRef = useRef<ScrollView | null>(null);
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
      setMessages(res.messages);
      setMyId(res.myId);
      setPending((await getPendingCoachMessages()).filter((p) => p.coachId === coachId));
      await markCoachThreadRead(coachId).catch(() => {});
    } catch {
      setPending((await getPendingCoachMessages()).filter((p) => p.coachId === coachId));
    }
  };

  useEffect(() => {
    void reload();
    void flushChatOutbox().then(() => void reload());
    const unsub = subscribeCoachThread(coachId, (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      setMyId(msg.clientId);
      void markCoachThreadRead(coachId).catch(() => {});
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coachId]);

  const scrollToEnd = () => {
    scrollRef.current?.scrollToEnd({ animated: true });
  };

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft('');
    try {
      const result = await sendCoachMessage(coachId, text);
      if (result === 'queued') {
        setPending((await getPendingCoachMessages()).filter((p) => p.coachId === coachId));
      } else {
        await reload();
      }
    } catch {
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
          <Pressable
            onPress={onBack}
            accessibilityLabel="Back"
            style={{
              width: 40, height: 40, borderRadius: 20,
              alignItems: 'center', justifyContent: 'center',
              backgroundColor: tokens.surfaceElevated,
              borderWidth: 1, borderColor: tokens.border,
            }}
          >
            <ChevronLeft size={20} color={tokens.textPrimary} />
          </Pressable>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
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
