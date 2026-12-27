import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { Banner, Btn, Card, H, Muted, s } from '../components/UI';
import { Plan } from '../core';
import { ChatMsg, askAssistant } from '../core/assistant';
import { Http } from '../core/net';
import { loadLlmKey, saveLlmKey } from '../storage';
import { C } from '../theme';

const http = new Http();

export default function ChatScreen({ plan, msgs, setMsgs, onBack }: { plan: Plan | null; msgs: ChatMsg[]; setMsgs: (m: ChatMsg[]) => void; onBack: () => void }) {
  const [text, setText] = useState('');
  const [key, setKey] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const scroll = useRef<ScrollView>(null);
  useEffect(() => { loadLlmKey().then(setKey); }, []);

  async function send() {
    const next: ChatMsg[] = [...msgs, { role: 'user', content: text.trim() }];
    setMsgs(next); setText(''); setBusy(true); setError('');
    try { setMsgs([...next, await askAssistant(next, plan, key!, http)]); }
    catch (e: any) { setMsgs(msgs); setText(next[next.length - 1].content); setError(e.message); }
    setBusy(false);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={{ paddingHorizontal: 16 }}><Btn title="Back" kind="ghost" onPress={onBack} disabled={busy} /><H>Ask TripForge</H></View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 16 }} onContentSizeChange={() => scroll.current?.scrollToEnd()}>
        {!msgs.length ? <Muted>Ask about your trip, places, weather, packing, visas or anything else.</Muted> : null}
        {msgs.map((m, i) => (
          <Card key={i} style={m.role === 'user' ? { marginLeft: 40, borderColor: C.teal } : { marginRight: 20 }}>
            <Text selectable style={{ color: C.ink }}>{m.content}</Text>
          </Card>
        ))}
        {error ? <Banner kind="error">{error}</Banner> : null}
      </ScrollView>
      <View style={{ padding: 16 }}>
        {key === '' ? (
          <>
            <TextInput style={s.input} secureTextEntry autoCapitalize="none" placeholder="Paste your free Groq API key" value={draft} onChangeText={setDraft} />
            <Btn title="Save key" disabled={!draft.trim()} onPress={() => { saveLlmKey(draft.trim()); setKey(draft.trim()); }} />
          </>
        ) : (
          <>
            <TextInput style={s.input} placeholder="Type your question" value={text} onChangeText={setText} />
            <Btn title="Send" onPress={send} busy={busy} disabled={!text.trim() || !key} />
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
