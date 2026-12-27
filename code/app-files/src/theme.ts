export const C = { teal: '#0F766E', mint: '#E6F4F1', amber: '#F59E0B', ink: '#1F2937', grey: '#6B7280', line: '#E5E7EB', bg: '#F8FAFB', white: '#FFFFFF', red: '#B91C1C', redBg: '#FEE2E2', warnBg: '#FFF6E0', warn: '#92400E', okBg: '#DCFCE7', ok: '#166534' };
export const money = (n: number | null | undefined, cur: string) => (n == null ? '-' : `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} ${cur}`);
export const when = (iso: string) => iso.replace('T', ' ').slice(0, 16);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-28" -> "28 Dec 2026" (no Intl, which behaves differently on some phones) */
export const niceDate = (iso: string) => `${+iso.slice(8, 10)} ${MON[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
