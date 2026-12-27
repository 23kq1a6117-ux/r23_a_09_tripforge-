import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SavedTrip, deleteTrip, loadTrips } from '../storage';
import { Btn, Card, H, Muted } from '../components/UI';
import { C, money } from '../theme';

export default function SavedScreen({ onOpen, onBack }: { onOpen: (t: SavedTrip) => void; onBack: () => void }) {
  const [trips, setTrips] = useState<SavedTrip[] | null>(null);
  const load = () => loadTrips().then(setTrips);
  useEffect(() => { load(); }, []);
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <H>Saved trips</H>
      {trips && !trips.length && <Muted>No saved trips yet. Plan one and it appears here automatically.</Muted>}
      {(trips || []).map((t) => (
        <Pressable key={t.plan.planId} onPress={() => onOpen(t)}>
          <Card>
            <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>{t.plan.summary.destination}{t.approved ? '  (approved)' : ''}</Text>
            <Muted>{t.plan.request.startDate} to {t.plan.request.endDate}, {t.plan.summary.travellers} traveller(s)</Muted>
            <Text style={{ color: t.plan.costs.withinBudget ? C.ok : C.red, marginTop: 4 }}>{money(t.plan.costs.total, t.plan.costs.currency)} of {money(t.plan.costs.budget, t.plan.costs.currency)}</Text>
            <View style={{ alignItems: 'flex-end' }}><Pressable onPress={async () => { await deleteTrip(t.plan.planId); load(); }}><Text style={{ color: C.red, padding: 6 }}>Delete</Text></Pressable></View>
          </Card>
        </Pressable>
      ))}
      <Btn title="Back" kind="ghost" onPress={onBack} />
    </ScrollView>
  );
}
