import React, { useEffect, useRef, useState } from 'react';
import { Alert, Platform, StatusBar, View } from 'react-native';
import { Engine, Plan, PlanEvent, TripRequest, applyFeedback, createEngine, planTrip } from './src/core';
import { AsyncStorageCache, SavedTrip, loadKey, saveTrip } from './src/storage';
import ChatScreen from './src/screens/ChatScreen';
import { ChatMsg } from './src/core/assistant';
import { Btn } from './src/components/UI';
import BookScreen from './src/screens/BookScreen';
import HomeScreen from './src/screens/HomeScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import SavedScreen from './src/screens/SavedScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import TripScreen from './src/screens/TripScreen';
import { C } from './src/theme';

type Screen = { name: 'home' } | { name: 'progress' } | { name: 'trip' } | { name: 'saved' } | { name: 'settings' } | { name: 'book' };

export default function App() {
  const engineRef = useRef<Engine | null>(null);
  if (!engineRef.current) engineRef.current = createEngine({ settings: { serpApiKey: '' }, cache: new AsyncStorageCache() });
  const engine = engineRef.current;
  const [ready, setReady] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [events, setEvents] = useState<PlanEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [approved, setApproved] = useState(false);

  useEffect(() => { loadKey().then((k) => { engine.settings.serpApiKey = k; setHasKey(!!k); setReady(true); }); }, []);

  const [chat, setChat] = useState(false);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);

  async function start(request: TripRequest, fresh = false) {
    setEvents([]); setError(null); setScreen({ name: 'progress' });
    try {
      const p = await planTrip(request, { gateway: engine.gateway, settings: engine.settings }, (ev) => setEvents((prev) => [...prev, ev]), { fresh });
      await saveTrip(p, false);
      setPlan(p); setApproved(false); setScreen({ name: 'trip' });
    } catch (e: any) { setError(String(e?.message || e)); }
  }

  const top = Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 48;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: top, paddingBottom: Platform.OS === 'android' ? 48 : 24 }}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
      {chat ? <ChatScreen plan={screen.name === 'trip' ? plan : null} msgs={msgs} setMsgs={setMsgs} onBack={() => setChat(false)} /> : null}
      <View style={{ flex: 1, display: chat ? 'none' : 'flex' }}>
      {!ready ? null : screen.name === 'home' ? (
        <HomeScreen onBook={() => setScreen({ name: 'book' })} engine={engine} hasKey={hasKey} onPlan={(r) => start(r)} onSaved={() => setScreen({ name: 'saved' })} onSettings={() => setScreen({ name: 'settings' })} />
      ) : screen.name === 'book' ? (
        <BookScreen engine={engine} onBack={() => setScreen({ name: 'home' })} />
      ) : screen.name === 'progress' ? (
        <ProgressScreen events={events} error={error} onBack={() => setScreen({ name: 'home' })} />
      ) : screen.name === 'saved' ? (
        <SavedScreen onBack={() => setScreen({ name: 'home' })} onOpen={(t: SavedTrip) => { setPlan(t.plan); setApproved(t.approved); setScreen({ name: 'trip' }); }} />
      ) : screen.name === 'settings' ? (
        <SettingsScreen engine={engine} onKey={(k) => { engine.settings.serpApiKey = k; setHasKey(!!k); }} onBack={() => setScreen({ name: 'home' })} />
      ) : plan ? (
        <TripScreen plan={plan} approved={approved} onBack={() => setScreen({ name: 'home' })}
          onApprove={async () => { await saveTrip(plan, true); setApproved(true); }}
          onRefresh={() => start(plan.request, true)}
          onChanges={(text) => { const { request, changes } = applyFeedback(plan.request, text); if (!changes.length) Alert.alert('Not understood', 'Try wording like: cheaper hotel, add shopping, keep it indoor, no beaches, budget to 50000.'); else start(request); }} />
      ) : null}
      </View>
      {ready && !chat ? <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}><Btn title="Ask TripForge" onPress={() => setChat(true)} /></View> : null}
    </View>
  );
}
