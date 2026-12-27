import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { C } from '../theme';

export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => <View style={[s.card, style]}>{children}</View>;
export const H = ({ children, small }: { children: React.ReactNode; small?: boolean }) => <Text style={small ? s.h3 : s.h2}>{children}</Text>;
export const Muted = ({ children }: { children: React.ReactNode }) => <Text style={s.muted}>{children}</Text>;

export function Btn({ title, onPress, kind = 'primary', disabled, busy }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; busy?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} style={({ pressed }) => [s.btn, kind === 'primary' && s.btnP, kind === 'danger' && s.btnD, (disabled || busy) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}>
      {busy ? <ActivityIndicator color={kind === 'primary' ? '#fff' : C.teal} /> : <Text style={[s.btnT, kind === 'primary' && { color: '#fff' }, kind === 'danger' && { color: C.red }]}>{title}</Text>}
    </Pressable>
  );
}

export const Chip = ({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} style={[s.chip, on && s.chipOn]}><Text style={[s.chipT, on && { color: '#fff' }]}>{label}</Text></Pressable>
);

export function Banner({ kind, children }: { kind: 'warn' | 'error' | 'ok'; children: React.ReactNode }) {
  const bg = kind === 'warn' ? C.warnBg : kind === 'error' ? C.redBg : C.okBg, fg = kind === 'warn' ? C.warn : kind === 'error' ? C.red : C.ok;
  return <View style={[s.banner, { backgroundColor: bg }]}><Text style={{ color: fg, fontSize: 13 }}>{children}</Text></View>;
}

export function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.stepper}>
        <Pressable onPress={onMinus} style={s.stepBtn} hitSlop={8}><Text style={s.stepT}>-</Text></Pressable>
        <Text style={s.stepV} numberOfLines={1}>{value}</Text>
        <Pressable onPress={onPlus} style={s.stepBtn} hitSlop={8}><Text style={s.stepT}>+</Text></Pressable>
      </View>
    </View>
  );
}

export const s = StyleSheet.create({
  card: { backgroundColor: C.white, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 14, marginBottom: 12 },
  h2: { fontSize: 20, fontWeight: '700', color: C.ink, marginBottom: 6 }, h3: { fontSize: 16, fontWeight: '700', color: C.ink, marginBottom: 4 },
  muted: { color: C.grey, fontSize: 13 }, label: { color: C.grey, fontSize: 12, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, fontSize: 15, color: C.ink, backgroundColor: '#fff' },
  btn: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#fff', marginVertical: 4 },
  btnP: { backgroundColor: C.teal, borderColor: C.teal }, btnD: { borderColor: C.red }, btnT: { fontSize: 15, fontWeight: '600', color: C.ink },
  chip: { borderWidth: 1, borderColor: C.teal, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginRight: 8, marginBottom: 8, backgroundColor: '#fff' },
  chipOn: { backgroundColor: C.teal }, chipT: { color: C.teal, fontSize: 14 },
  banner: { borderRadius: 10, padding: 10, marginBottom: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, backgroundColor: '#fff' },
  stepBtn: { paddingHorizontal: 14, paddingVertical: 8 }, stepT: { fontSize: 20, color: C.teal, fontWeight: '700' }, stepV: { flex: 1, textAlign: 'center', fontSize: 14, color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center' }, wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
