import React, { useState } from 'react';
import { Linking, ScrollView, Text, TextInput, View } from 'react-native';
import { CheckResult, Engine, checkSerpApiKey, selfTest } from '../core';
import { saveKey } from '../storage';
import { Banner, Btn, Card, H, Muted, s } from '../components/UI';
import { C } from '../theme';

export default function SettingsScreen({ engine, onKey, onBack }: { engine: Engine; onKey: (k: string) => void; onBack: () => void }) {
  const [key, setKey] = useState(engine.settings.serpApiKey || '');
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<CheckResult[] | null>(null);

  async function save() {
    const k = key.trim(); setBusy(true); setMsg(null);
    try {
      if (k) { const r = await checkSerpApiKey(engine.http, k); setMsg({ kind: 'ok', text: `Key works. ${r.plan || 'Plan'}: ${r.left} searches left this month.` }); }
      else setMsg({ kind: 'ok', text: 'Key removed.' });
      await saveKey(k); onKey(k);
    } catch (e: any) { setMsg({ kind: 'error', text: `Key not saved: ${e?.message || e}. Copy it again from serpapi.com/manage-api-key.` }); }
    setBusy(false);
  }
  async function test(paid: boolean) { setBusy(true); setResults(null); setResults(await selfTest(engine, { paid })); setBusy(false); }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <H>Settings</H>
      <Card>
        <H small>Free key for real flight and hotel prices</H>
        <Muted>SerpApi gives Google Flights and Google Hotels data. The free plan has 250 searches per month, no card needed. A trip plan uses about 3 searches (flights out, flights back, hotels). Results are cached to save them.</Muted>
        <Btn title="1. Open serpapi.com to create a free account" kind="ghost" onPress={() => Linking.openURL('https://serpapi.com/users/sign_up')} />
        <Btn title="2. Open the page that shows my key" kind="ghost" onPress={() => Linking.openURL('https://serpapi.com/manage-api-key')} />
        <Text style={s.label}>3. Paste your key here</Text>
        <TextInput style={s.input} value={key} onChangeText={setKey} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} placeholder="your SerpApi key" />
        <Text onPress={() => setShow(!show)} style={{ color: C.teal, marginVertical: 6 }}>{show ? 'Hide key' : 'Show key'}</Text>
        {msg && <Banner kind={msg.kind}>{msg.text}</Banner>}
        <Btn title="Save and check key" onPress={save} busy={busy} />
        <Muted>The key is stored encrypted on this phone only, and is sent only to serpapi.com.</Muted>
      </Card>
      <Card>
        <H small>Check that live data works</H>
        <Muted>Tests each free data source from this phone and tells you what to do if one fails.</Muted>
        <Btn title="Test free data sources" onPress={() => test(false)} busy={busy} />
        {!!engine.settings.serpApiKey && <Btn title="Also test flights and hotels (uses 2 searches)" kind="ghost" onPress={() => test(true)} busy={busy} />}
        {results && results.map((r, i) => (
          <View key={i} style={{ marginTop: 8, padding: 8, borderRadius: 8, backgroundColor: r.ok ? C.okBg : C.redBg }}>
            <Text style={{ fontWeight: '700', color: r.ok ? C.ok : C.red }}>{r.ok ? 'PASS' : 'FAIL'}: {r.name}{r.ms ? ` (${r.ms} ms)` : ''}</Text>
            <Text style={{ color: C.ink, fontSize: 12 }}>{r.detail}</Text>
            {!!r.hint && !r.ok && <Text style={{ color: C.warn, fontSize: 12, marginTop: 2 }}>{r.hint}</Text>}
          </View>
        ))}
      </Card>
      <Card>
        <H small>Data sources and credits</H>
        <Muted>Places and maps: OpenStreetMap contributors (ODbL). Weather: Open-Meteo.com (CC BY 4.0, free for non-commercial use). Flights and hotels: Google Flights and Google Hotels via SerpApi. Exchange rates: open.er-api.com.</Muted>
        <Btn title="Clear cached data" kind="ghost" onPress={async () => { await engine.cache.clear(); setMsg({ kind: 'ok', text: 'Cache cleared.' }); }} />
      </Card>
      <Btn title="Back" kind="ghost" onPress={onBack} />
    </ScrollView>
  );
}
