import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import type { Plan } from '../core';
import MapWebView from '../components/MapWebView';
import { Banner, Btn, Card, H, Muted, s } from '../components/UI';
import { C, money, niceDate, when } from '../theme';

const shareText = (p: Plan) => [`TripForge plan: ${p.summary.destination} (${p.request.startDate} to ${p.request.endDate})`, `Estimated total ${money(p.costs.total, p.costs.currency)} of ${money(p.costs.budget, p.costs.currency)}`, '',
  ...p.days.flatMap((d) => [`Day ${d.dayNo} (${d.date}): ${d.weather?.summary || ''}`, ...d.activities.map((a) => `  ${a.start}-${a.end} ${a.name}`), ''])].join('\n');

export default function TripScreen({ plan, approved, onBack, onApprove, onRefresh, onChanges }: { plan: Plan; approved: boolean; onBack: () => void; onApprove: () => void; onRefresh: () => void; onChanges: (text: string) => void }) {
  const [day, setDay] = useState(1);
  const [notes, setNotes] = useState(false);
  const [ask, setAsk] = useState(false);
  const [text, setText] = useState('');
  const d = plan.days.find((x) => x.dayNo === day) || plan.days[0];
  const pts = plan.mapPoints.filter((p) => p.day === d.dayNo);
  const cur = plan.costs.currency, c = plan.costs;
  const rows: [string, number | null][] = [['Flights', c.flights], ['Hotel', c.hotel], ['Food (estimate)', c.food], ['Activities (estimate)', c.activities], ['Local transport (estimate)', c.transport]];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }}>
      <View style={{ paddingRight: 72 }}>
        <Pressable onPress={onBack} hitSlop={10}><Text style={{ color: C.teal, fontWeight: '600', marginBottom: 6 }}>{'< Back'}</Text></Pressable>
        <H>{plan.summary.destination}: {plan.summary.days} day(s)</H>
      </View>
      {approved && <Banner kind="ok">Plan approved and saved on this phone.</Banner>}
      <Card>
        <Text style={{ fontSize: 22, fontWeight: '800', color: c.withinBudget ? C.ok : C.red }}>{money(c.total, cur)}</Text>
        <Muted>of {money(c.budget, cur)} budget: {c.withinBudget ? 'within budget' : `over by ${money(c.shortfall, cur)}`}</Muted>
        {c.missing.length > 0 && <Text style={{ color: C.warn, fontSize: 12, marginTop: 4 }}>Not included in the total: {c.missing.join(', ')}</Text>}
        <Muted>{plan.toolCalls.count} tool calls ({plan.toolCalls.cacheHits} from cache), built in {plan.latencyS}s. Facts traced to data sources: {plan.verification.factsSupported}/{plan.verification.factsChecked}.</Muted>
      </Card>
      <Pressable onPress={() => setNotes(!notes)}><Banner kind="warn">{notes ? plan.notices.map((n) => '- ' + n).join('\n') : `${plan.notices.length} notes about this plan (tap to read)`}</Banner></Pressable>

      {plan.flights && (
        <Card>
          <H small>Flights (Google Flights via SerpApi)</H>
          {(['outbound', 'return'] as const).map((k) => { const f = plan.flights![k]; return f ? (
            <Text key={k} style={{ marginBottom: 6, color: C.ink }}><Text style={{ fontWeight: '700' }}>{k === 'outbound' ? 'Outbound' : 'Return'}: </Text>{f.airline} {f.flightNumbers} ({f.stops ? `${f.stops} stop${f.stops > 1 ? 's' : ''}` : 'direct'}{f.durationMin ? `, ${Math.floor(f.durationMin / 60)}h ${f.durationMin % 60}m` : ''}){'\n'}{when(f.departTime)} to {when(f.arriveTime)}{'\n'}{money(f.pricePerPerson, cur)} per person, {money(f.pricePerPerson * plan.request.travellers, cur)} for {plan.request.travellers}</Text>
          ) : <Text key={k} style={{ color: C.red }}>No {k} flight found.</Text>; })}
          <Pressable onPress={() => Linking.openURL(plan.flights!.outbound?.bookingLink || 'https://www.google.com/travel/flights')}><Text style={{ color: C.teal }}>Open Google Flights to book</Text></Pressable>
        </Card>
      )}
      {plan.hotel && (
        <Card>
          <H small>Hotel (Google Hotels via SerpApi)</H>
          <Text style={{ color: C.ink }}>{plan.hotel.name}{plan.hotel.rating ? `  (rating ${plan.hotel.rating})` : ''}{'\n'}{money(plan.hotel.perNight, cur)} per night, {money(plan.hotel.total, cur)} total for {plan.hotel.rooms} room(s)</Text>
          {!!plan.hotel.link && <Pressable onPress={() => Linking.openURL(plan.hotel!.link!)}><Text style={{ color: C.teal, marginTop: 4 }}>View hotel</Text></Pressable>}
        </Card>
      )}

      <View style={[s.row, { marginVertical: 6 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>{plan.days.map((x) => (
          <Pressable key={x.dayNo} onPress={() => setDay(x.dayNo)} style={[s.chip, day === x.dayNo && s.chipOn]}><Text style={[s.chipT, day === x.dayNo && { color: '#fff' }]}>Day {x.dayNo}</Text></Pressable>
        ))}</ScrollView>
      </View>
      <Card>
        <Text style={{ color: C.grey, marginBottom: 6 }}>{niceDate(d.date)}: {d.weather ? `${d.weather.summary}${d.weather.tempMax != null ? `, ${Math.round(d.weather.tempMin ?? 0)} to ${Math.round(d.weather.tempMax)} C` : ''}${d.weather.precipProb != null ? `, rain chance ${d.weather.precipProb}%` : ''}${d.weather.kind === 'typical' ? ' (typical)' : ''}` : 'no weather data'}</Text>
        {d.activities.length === 0 && <Muted>Free day: the flights take most of this day. Enjoy some rest or a short walk near your hotel.</Muted>}
        {d.activities.map((a, i) => (
          <Pressable key={i} onPress={() => a.mapLink && Linking.openURL(a.mapLink)} style={{ flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 1, borderColor: '#F1F5F9' }}>
            <Text style={{ width: 92, color: C.teal, fontWeight: '600' }}>{a.start}-{a.end}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: a.rainRisk ? C.warn : C.ink, fontWeight: '600' }}>{a.name}{a.indoor ? ' (indoor)' : ''}{a.generic && a.mapLink ? ' (suggestion)' : ''}</Text>
              <Muted>{a.category}{a.estCost ? `, about ${money(a.estCost, cur)}` : ''}{a.openingHours ? `, hours: ${a.openingHours}` : ''}{a.mapLink ? ', tap for map' : ''}</Muted>
            </View>
          </Pressable>
        ))}
        {!!d.tip && <Text style={{ backgroundColor: C.warnBg, padding: 8, borderRadius: 8, marginTop: 8, color: C.warn }}>{d.tip}</Text>}
      </Card>
      <MapWebView points={pts} center={{ lat: plan.request.destination.lat, lon: plan.request.destination.lon }} />

      <Card>
        <H small>Cost breakdown</H>
        {rows.map(([label, v]) => (
          <View key={label} style={{ marginBottom: 6 }}>
            <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={{ color: C.ink }}>{label}</Text><Text style={{ color: C.ink }}>{v == null ? 'not included' : money(v, cur)}</Text></View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: '#F1F5F9' }}><View style={{ height: 6, borderRadius: 3, backgroundColor: C.amber, width: `${v ? Math.min(100, (v / Math.max(1, c.total)) * 100) : 0}%` }} /></View>
          </View>
        ))}
        <View style={[s.row, { justifyContent: 'space-between' }]}><Text style={{ fontWeight: '800' }}>Total</Text><Text style={{ fontWeight: '800' }}>{money(c.total, cur)}</Text></View>
      </Card>

      <Card>
        <H small>What the agents did</H>
        {plan.resolutions.length === 0 && <Muted>No conflicts needed fixing.</Muted>}
        {plan.resolutions.map((r, i) => <Text key={i} style={{ color: r.resolved ? C.ok : C.red, fontSize: 13, marginBottom: 3 }}>{r.resolved ? 'Fixed: ' : 'Could not fix: '}{r.action}{r.totalBefore ? ` (${money(r.totalBefore, cur)} to ${money(r.totalAfter, cur)})` : ''}</Text>)}
        <Muted>Data: places {plan.dataSources.places}, weather {plan.dataSources.weather}, flights {plan.dataSources.flights}, hotels {plan.dataSources.hotels}.</Muted>
      </Card>

      {!approved && <Btn title="Approve plan" onPress={onApprove} />}
      <Btn title="Request changes" kind="ghost" onPress={() => setAsk(!ask)} />
      {ask && (
        <Card>
          <TextInput style={s.input} value={text} onChangeText={setText} placeholder="e.g. cheaper hotel, add shopping, keep it indoor, budget to 50000" multiline />
          <Btn title="Re-plan with these changes" onPress={() => { onChanges(text); setAsk(false); setText(''); }} disabled={!text.trim()} />
        </Card>
      )}
      <Btn title="Refresh live prices and weather" kind="ghost" onPress={onRefresh} />
      <Btn title="Share itinerary" kind="ghost" onPress={() => Share.share({ message: shareText(plan) })} />
    </ScrollView>
  );
}
