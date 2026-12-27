import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { CURRENCIES, Engine, FoodStyle, GeoPlace, KNOWN_INTERESTS, TripRequest, addDays, daysBetween, isCountryPlace, quickTool, todayISO, validateRequest } from '../core';
import { Banner, Btn, Card, Chip, H, Muted, Stepper, s } from '../components/UI';
import { C, niceDate } from '../theme';

function PlaceInput({ engine, label, value, onChange, hint, cityOnly }: { engine: Engine; label: string; value?: GeoPlace; onChange: (p?: GeoPlace) => void; hint?: string; cityOnly?: boolean }) {
  const [text, setText] = useState(value?.name || '');
  const [list, setList] = useState<GeoPlace[]>([]);
  const [err, setErr] = useState('');
  const timer = useRef<any>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (value && text === value.name) { setList([]); return; }
    if (text.trim().length < 2) { setList([]); return; }
    timer.current = setTimeout(async () => {
      try { setErr(''); const r = await quickTool(engine, 'geocode_place', { query: text.trim() }); setList(r.results); if (!r.results.length) setErr('No match. Try another spelling.'); }
      catch (e: any) { setErr('Could not search places. Check your internet connection.'); }
    }, 500);
    return () => timer.current && clearTimeout(timer.current);
  }, [text]);
  const pick = (p: GeoPlace) => {
    if (cityOnly && isCountryPlace(p)) { setErr(`${p.name} is a whole country. Type a city instead (for example its capital), so flights, hotels and places are all in one place.`); return; }
    setErr(''); setText(p.name); setList([]); onChange(p);
  };
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput style={s.input} value={text} onChangeText={(t) => { setText(t); if (value) onChange(undefined); }} placeholder={hint} autoCorrect={false} />
      {!!err && <Text style={{ color: C.red, fontSize: 12, marginTop: 4 }}>{err}</Text>}
      {value && <Text style={{ color: C.ok, fontSize: 12, marginTop: 4 }}>Selected: {value.name}{value.admin ? `, ${value.admin}` : ''}{value.country ? `, ${value.country}` : ''}</Text>}
      {list.map((p, i) => (
        <Pressable key={i} onPress={() => pick(p)} style={{ paddingVertical: 9, paddingHorizontal: 10, borderBottomWidth: 1, borderColor: C.line, backgroundColor: C.mint }}>
          <Text style={{ color: cityOnly && isCountryPlace(p) ? C.grey : C.ink }}>{p.name}<Text style={{ color: C.grey }}>{p.admin ? `, ${p.admin}` : ''}{p.country && p.country !== p.name ? `, ${p.country}` : ''}{cityOnly && isCountryPlace(p) ? ' (country: pick a city)' : ''}</Text></Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function HomeScreen({ engine, hasKey, onPlan, onSaved, onSettings, onBook }: { onBook: () => void; engine: Engine; hasKey: boolean; onPlan: (r: TripRequest) => void; onSaved: () => void; onSettings: () => void }) {
  const [origin, setOrigin] = useState<GeoPlace | undefined>();
  const [dest, setDest] = useState<GeoPlace | undefined>();
  const [start, setStart] = useState(addDays(todayISO(), 14));
  const [end, setEnd] = useState(addDays(todayISO(), 16));
  const [trav, setTrav] = useState(2);
  const [budget, setBudget] = useState('40000');
  const [cur, setCur] = useState('INR');
  const [interests, setInterests] = useState<string[]>(['beaches', 'food']);
  const [food, setFood] = useState<FoodStyle>('standard');
  const [adv, setAdv] = useState(false);
  const [oa, setOa] = useState(''); const [da, setDa] = useState(''); const [mf, setMf] = useState(''); const [mh, setMh] = useState('');

  const shift = (which: 'start' | 'end', n: number) => {
    if (which === 'start') { const ns = addDays(start, n); setStart(ns); if (daysBetween(ns, end) < 0) setEnd(ns); }
    else { const ne = addDays(end, n); setEnd(daysBetween(start, ne) < 0 ? start : ne); }
  };
  const toggle = (i: string) => setInterests((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));

  function submit() {
    const req: TripRequest = { origin, originAirport: oa.trim() || undefined, destination: dest as GeoPlace, destinationAirport: da.trim() || undefined, startDate: start, endDate: end, travellers: trav,
      budget: parseFloat(budget.replace(/,/g, '')), currency: cur, interests, foodStyle: food, manualFlightCost: mf ? parseFloat(mf) : undefined, manualHotelPerNight: mh ? parseFloat(mh) : undefined };
    const errs = validateRequest(req);
    if (errs.length) return Alert.alert('Please fix', errs.join('\n'));
    onPlan(req);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 160 }} keyboardShouldPersistTaps="handled">
        <View style={{ paddingRight: 72 }}>
          <Text style={{ fontSize: 28, fontWeight: '800', color: C.teal }}>TripForge</Text>
          <Muted>Multi-agent trip planner with live data</Muted>
        </View>
        <View style={[s.row, { marginTop: 10, marginBottom: 4 }]}>
          <Pressable onPress={onSaved} style={{ borderWidth: 1, borderColor: C.teal, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, marginRight: 10 }}><Text style={{ color: C.teal, fontWeight: '700' }}>Saved trips</Text></Pressable>
          <Pressable onPress={onSettings} style={{ backgroundColor: C.teal, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 }}><Text style={{ color: '#fff', fontWeight: '700' }}>Settings and key</Text></Pressable>
        </View>
        {!hasKey && <View style={{ marginTop: 10 }}><Banner kind="warn">Flights and hotels need a free SerpApi key (Settings). Without it, the plan still includes places, weather and costs, and you can enter your own flight and hotel prices below.</Banner></View>}
        <Card style={{ marginTop: 10 }}>
          <H>Where to?</H>
          <PlaceInput engine={engine} label="Destination city (pick from the list)" value={dest} onChange={setDest} hint="e.g. Tokyo, Goa, Paris" cityOnly />
          <PlaceInput engine={engine} label="Starting from (optional, needed for flights)" value={origin} onChange={setOrigin} hint="e.g. Guntur" />
          <View style={s.row}><Stepper label="Start date" value={niceDate(start)} onMinus={() => shift('start', -1)} onPlus={() => shift('start', 1)} /><View style={{ width: 10 }} /><Stepper label="End date" value={niceDate(end)} onMinus={() => shift('end', -1)} onPlus={() => shift('end', 1)} /></View>
          <Muted>{daysBetween(start, end) + 1} day(s), {Math.max(0, daysBetween(start, end))} night(s)</Muted>
        </Card>
        <Card>
          <H>Who and how much?</H>
          <View style={s.row}>
            <Stepper label="Travellers" value={String(trav)} onMinus={() => setTrav(Math.max(1, trav - 1))} onPlus={() => setTrav(Math.min(9, trav + 1))} />
            <View style={{ width: 10 }} />
            <View style={{ flex: 1 }}><Text style={s.label}>Total budget ({cur})</Text><TextInput style={s.input} value={budget} onChangeText={setBudget} keyboardType="numeric" /></View>
          </View>
          <Text style={[s.label, { marginTop: 10 }]}>Currency</Text>
          <View style={s.wrap}>{CURRENCIES.map((c) => <Chip key={c} label={c} on={cur === c} onPress={() => setCur(c)} />)}</View>
          <Text style={s.label}>Food style</Text>
          <View style={s.wrap}>{(['budget', 'standard', 'premium'] as FoodStyle[]).map((f) => <Chip key={f} label={f} on={food === f} onPress={() => setFood(f)} />)}</View>
        </Card>
        <Card>
          <H>Interests</H>
          <View style={s.wrap}>{KNOWN_INTERESTS.map((i) => <Chip key={i} label={i} on={interests.includes(i)} onPress={() => toggle(i)} />)}</View>
        </Card>
        <Pressable onPress={() => setAdv(!adv)}><Text style={{ color: C.teal, fontWeight: '600', marginBottom: 8 }}>{adv ? 'Hide' : 'Show'} advanced options (airports, own prices)</Text></Pressable>
        {adv && (
          <Card>
            <Text style={s.label}>Your airport code (optional, e.g. VGA)</Text><TextInput style={s.input} value={oa} onChangeText={setOa} autoCapitalize="characters" maxLength={3} />
            <Text style={[s.label, { marginTop: 8 }]}>Destination airport code (optional, e.g. GOI)</Text><TextInput style={s.input} value={da} onChangeText={setDa} autoCapitalize="characters" maxLength={3} />
            <Text style={[s.label, { marginTop: 8 }]}>My flight cost, all travellers both ways (used if no SerpApi key)</Text><TextInput style={s.input} value={mf} onChangeText={setMf} keyboardType="numeric" />
            <Text style={[s.label, { marginTop: 8 }]}>My hotel cost per night, all rooms (used if no SerpApi key)</Text><TextInput style={s.input} value={mh} onChangeText={setMh} keyboardType="numeric" />
          </Card>
        )}
        <Btn title="Plan my trip" onPress={submit} />
        <Btn title="Book flights, trains, buses" kind="ghost" onPress={onBook} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
