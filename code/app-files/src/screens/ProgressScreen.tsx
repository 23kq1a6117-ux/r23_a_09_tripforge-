import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import type { PlanEvent } from '../core';
import { Banner, Btn, Card, H, Muted, s } from '../components/UI';
import { C } from '../theme';

const TAG: Record<string, string> = { plan_started: 'START', tasks_split: 'SPLIT', agent_started: 'AGENT', agent_finished: 'DONE', tool_call_start: 'TOOL', tool_call: 'TOOL', tool_error: 'ERROR', conflict_detected: 'CONFLICT', conflict_resolved: 'FIXED', verifying: 'VERIFY', agent_error: 'ERROR', plan_ready: 'READY' };

export default function ProgressScreen({ events, error, onBack }: { events: PlanEvent[]; error: string | null; onBack: () => void }) {
  const ref = useRef<ScrollView>(null);
  useEffect(() => { ref.current?.scrollToEnd({ animated: true }); }, [events.length]);
  return (
    <View style={{ flex: 1, padding: 16 }}>
      <H>{error ? 'Planning stopped' : 'Agents at work'}</H>
      {!error && <View style={[s.row, { marginBottom: 8 }]}><ActivityIndicator color={C.teal} /><Text style={{ marginLeft: 8, color: C.grey }}>Live data is being fetched. This takes 10 to 40 seconds.</Text></View>}
      {error && <Banner kind="error">{error}</Banner>}
      <Card style={{ flex: 1 }}>
        <ScrollView ref={ref}>
          {events.filter((e) => e.type !== 'tool_call_start').map((e, i) => (
            <View key={i} style={{ flexDirection: 'row', paddingVertical: 4, borderBottomWidth: 1, borderColor: '#F1F5F9' }}>
              <Text style={{ width: 66, fontSize: 11, fontWeight: '700', color: e.type.includes('error') || e.type === 'conflict_detected' ? C.red : e.type === 'conflict_resolved' ? C.ok : C.teal }}>{TAG[e.type] || e.type}</Text>
              <View style={{ flex: 1 }}><Text style={{ fontSize: 13, color: C.ink }}>{e.message}</Text><Muted>{e.agent}</Muted></View>
            </View>
          ))}
        </ScrollView>
      </Card>
      {error && <Btn title="Back" onPress={onBack} />}
    </View>
  );
}
