import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, Text, TextInput } from 'react-native';
import { Banner, Btn, Card, Chip, H, Muted, s } from '../components/UI';
import { Engine, FlightOffer } from '../core';
import { isIata, nearestAirports } from '../core/airports';
import { BookingQuery, bookingLink, parseSimple, parseWithLlm } from '../core/booking';
import { Http } from '../core/net';
import { toolByName } from '../core/tools';
import { loadLlmKey, saveLlmKey } from '../storage';

const http = new Http();

export default function BookScreen({ engine, onBack }: { engine: Engine; onBack: () => void }) {
  const [text, setText] = useState('');
  const [key, setKey] = useState('');
  const [q, setQ] = useState<BookingQuery | null>(null);
  const [offers, setOffers] = useState<FlightOffer[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadLlmKey().then(setKey); }, []);

  async function understand() {
    setBusy(true); setNote(''); setOffers([]);
    let r = parseSimple(text);
    if (key) { try { r = await parseWithLlm(text, key.trim(), http); } catch (e: any) { setNote(`AI unavailable, used simple reading. ${e.message}`); } }
    setQ(r); setBusy(false);
  }

  async function airport(city: string, code?: string) {
    if (isIata(code)) return code!.toUpperCase();
    const g = await toolByName('geocode_place')!.handler({ query: city, count: 1 }, { http, settings: engine.settings });
    const p = g.results[0];
    const a = p && nearestAirports(p.lat, p.lon)[0];
    if (!a) throw new Error(`No airport found near ${city}.`);
    return a.code;
  }

  async function searchFlights() {
    if (!q) return;
    setBusy(true); setNote(''); setOffers([]);
    try {
      const origin = await airport(q.from, q.fromIata), destination = await airport(q.to, q.toIata);
      const r = await toolByName('search_flights')!.handler({ origin, destination, date: q.date }, { http, settings: engine.settings });
      setOffers(r.offers);
      if (!r.offers.length) setNote('No flights found for that date.');
    } catch (e: any) { setNote(e.message); }
    setBusy(false);
  }

  const edit = (k: 'from' | 'to' | 'date', v: string) => { setOffers([]); setQ({ ...q!, [k]: v, ...(k === 'from' ? { fromIata: '' } : k === 'to' ? { toIata: '' } : {}) }); };
  const link = q && bookingLink(q);

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Btn title="Back" kind="ghost" onPress={onBack} />
      <H>Book flights, trains, buses</H>
      <TextInput style={s.input} placeholder="bus from Guntur to Hyderabad tomorrow" value={text} onChangeText={setText} />
      <Btn title="Understand my request" onPress={understand} busy={busy} disabled={!text.trim()} />
      {note ? <Banner kind="warn">{note}</Banner> : null}
      {q && link ? (
        <Card>
          <H small>Check the details</H>
          {(['flight', 'train', 'bus'] as const).map((m) => <Chip key={m} label={m} on={q.mode === m} onPress={() => { setOffers([]); setQ({ ...q, mode: m }); }} />)}
          {(['from', 'to', 'date'] as const).map((k) => <TextInput key={k} style={[s.input, { marginBottom: 6 }]} placeholder={k} value={q[k]} onChangeText={(v) => edit(k, v)} />)}
          {q.mode === 'flight'
            ? <Btn title="Search live fares" onPress={searchFlights} busy={busy} disabled={!q.from || !q.to} />
            : <Muted>Live seats and fares are shown on the booking site. Choose your date ({q.date}) there.</Muted>}
          <Btn title={link.label} onPress={() => Linking.openURL(link.url)} disabled={!q.from || !q.to} />
        </Card>
      ) : null}
      {offers.map((o) => (
        <Card key={o.id}>
          <H small>{o.airline} · {o.currency} {o.pricePerPerson}</H>
          <Text>{o.origin} {o.departTime.slice(11, 16)} → {o.destination} {o.arriveTime.slice(11, 16)} · {o.stops ? `${o.stops} stop(s)` : 'direct'}</Text>
        </Card>
      ))}
      <Muted>Optional free Groq API key for better understanding (stored on this phone):</Muted>
      <TextInput style={s.input} secureTextEntry autoCapitalize="none" value={key} onChangeText={(v) => { setKey(v); saveLlmKey(v.trim()); }} />
    </ScrollView>
  );
}
