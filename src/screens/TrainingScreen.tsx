import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listBranches, type BranchOption } from '@/api/dashboard';
import { listGroups, listTraining, type GroupRecord, type TrainingSession } from '@/api/directory';
import { errorMessage } from '@/api/errors';
import {
  canManageAcademy,
  canOpenSession,
  cancelSession,
  createTraining,
  deactivateQr,
  generateQr,
  listMethodologies,
  loadQr,
  loadSession,
  qrImageUrl,
  type Methodology,
  type SessionDetail,
  type SessionQr,
} from '@/api/training';
import { useAuth } from '@/auth/AuthContext';
import { AppTabBar } from '@/components/AppTabBar';
import { Field, ink, PinkButton, WhiteButton } from '@/components/DirectoryChrome';
import { DropDown } from '@/components/DropDown';
import { useLocale } from '@/i18n/LocaleContext';
import { onColor, wash } from '@/theme';
import { useWorkspace } from '@/workspace/WorkspaceContext';

const STAFF = new Set(['COACH', 'ADMIN', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN', 'ADMINISTRATIVE']);

export function TrainingScreen() {
  const { lang, rtl } = useLocale();
  const ar = lang === 'ar';
  const { profile } = useAuth();
  const role = profile?.role ?? '';
  const workspace = useWorkspace();
  const canCreate = canManageAcademy(role);
  const canOpen = canOpenSession(role);
  const staff = STAFF.has(role);
  const player = role === 'PLAYER';
  const [all, setAll] = useState<TrainingSession[]>([]);
  const [upcoming, setUpcoming] = useState<TrainingSession[]>([]);
  const [history, setHistory] = useState<TrainingSession[]>([]);
  const [tab, setTab] = useState<'all' | 'upcoming' | 'history'>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [methods, setMethods] = useState<Methodology[]>([]);
  const [branchId, setBranchId] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [qr, setQr] = useState<SessionQr | null>(null);
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ groupId: '', methodologyId: '', date: '', startTime: '18:00', endTime: '19:30', location: '' });

  const t = ar
    ? {
        title: 'التدريب',
        hint: 'كل حصة وسجلها. افتح الحصة لرؤية الحضور والنتيجة.',
        all: 'الكل',
        upcoming: 'القادمة',
        history: 'السجل',
        refresh: 'تحديث',
        create: 'جديد',
        thisMonth: 'هذا الشهر',
        completed: 'مكتملة',
        cancelled: 'ملغاة',
        planned: 'مجدولة',
        live: 'جارية',
        emptyUpcoming: 'لا توجد حصص قادمة',
        branch: 'الفرع',
        allBranches: 'كل الفروع',
        cols: ['التاريخ', 'الوقت', 'المجموعة', 'المدرب', 'المنهج', 'الحالة'],
        empty: 'لا توجد حصص',
        open: 'فتح',
        qr: 'رمز التدريب',
        generate: 'إنشاء الرمز',
        stop: 'إلغاء تفعيل الرمز',
        scans: 'عدد الحضور',
        noScans: 'لم يمسح أحد هذا التدريب بعد.',
        locked: 'النقاط نهائية. أي تصحيح لاحق يجب أن يكون تسوية مدققة.',
        scheduled: 'تُفتح هذه الجلسة تلقائياً عند وصول وقت البداية.',
        cancel: 'إلغاء الجلسة',
        players: 'اللاعبون',
        present: 'حاضر',
        absent: 'غائب',
        average: 'متوسط النقاط',
        status: 'الحالة',
        save: 'حفظ',
        close: 'إغلاق',
        rate: 'قيّم',
        rateSession: 'قيّم الجلسة',
        group: 'المجموعة',
        method: 'المنهج',
        date: 'التاريخ',
        start: 'البداية',
        end: 'النهاية',
        location: 'المكان',
      }
    : {
        title: 'Training',
        hint: 'Every session and its history. Open one to see attendance and results.',
        all: 'All',
        upcoming: 'Upcoming',
        history: 'History',
        refresh: 'Refresh',
        create: 'New',
        thisMonth: 'THIS MONTH',
        completed: 'Completed',
        cancelled: 'Cancelled',
        planned: 'Scheduled',
        live: 'In progress',
        emptyUpcoming: 'No upcoming sessions',
        branch: 'Branch',
        allBranches: 'All branches',
        cols: ['Date', 'Time', 'Group', 'Coach', 'Method', 'Status'],
        empty: 'No sessions',
        open: 'Open',
        qr: 'Training QR',
        generate: 'Create QR',
        stop: 'Deactivate QR',
        scans: 'Attendance count',
        noScans: 'Nobody has scanned this training yet.',
        locked: 'Points are final. Any later correction must be an audited adjustment.',
        scheduled: 'This session opens automatically when the start time arrives.',
        cancel: 'Cancel session',
        players: 'Players',
        present: 'Present',
        absent: 'Absent',
        average: 'Average points',
        status: 'Status',
        save: 'Save',
        close: 'Close',
        rate: 'Rate',
        rateSession: 'Rate session',
        group: 'Group',
        method: 'Methodology',
        date: 'Date',
        start: 'Start',
        end: 'End',
        location: 'Location',
      };

  const load = useCallback(async (pull = false) => {
    if (pull) setRefreshing(true);
    else setLoading(true);
    setNotice('');
    try {
      const org = workspace.organizationId;
      const [sessions, next, past, branchList, squads, methodologies] = await Promise.all([
        listTraining(undefined, branchId),
        listTraining('upcoming', branchId),
        listTraining('history', branchId),
        listBranches(workspace.academies[0]?.id || org, org),
        listGroups(org),
        listMethodologies(org).catch(() => []),
      ]);
      setAll(sessions);
      setUpcoming(next);
      setHistory(past);
      setBranches(branchList);
      setGroups(squads);
      setMethods(methodologies);
    } catch (error) {
      setNotice(errorMessage(error, 'Could not load training'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [branchId, workspace.academies, workspace.organizationId]);

  useFocusEffect(useCallback(() => {
    if (role === 'SUPER_ADMIN') {
      router.replace('/screens/organizations' as Href);
      return;
    }
    void load();
  }, [load, role]));

  async function openSession(id: string) {
    if (!canOpen) return;
    setBusy(true);
    setNotice('');
    try {
      const session = await loadSession(id);
      setDetail(session);
      if (staff && session.status !== 'COMPLETED' && session.status !== 'CANCELLED') {
        setQr(await loadQr(id).catch(() => null));
      } else {
        setQr(null);
      }
    } catch (error) {
      setNotice(errorMessage(error, 'Could not open the session'));
    } finally {
      setBusy(false);
    }
  }

  async function makeQr() {
    if (!detail) return;
    setBusy(true);
    try {
      setQr(await generateQr(detail.id));
    } catch (error) {
      setNotice(errorMessage(error, 'Could not create the QR'));
    } finally {
      setBusy(false);
    }
  }

  async function stopQr() {
    if (!detail) return;
    setBusy(true);
    try {
      await deactivateQr(detail.id);
      setQr(null);
    } catch (error) {
      setNotice(errorMessage(error, 'Could not deactivate the QR'));
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    if (!detail) return;
    Alert.alert(t.cancel, detail.groupName, [
      { text: t.close, style: 'cancel' },
      {
        text: t.cancel,
        style: 'destructive',
        onPress: () => {
          void cancelSession(detail.id)
            .then(() => openSession(detail.id))
            .then(() => load())
            .catch((error) => setNotice(errorMessage(error, 'Could not cancel')));
        },
      },
    ]);
  }

  async function saveTraining() {
    if (!branchId || !form.groupId || !form.methodologyId || !form.date || form.endTime <= form.startTime) {
      setNotice(ar ? 'اختر الفرع والمجموعة والمنهج والوقت' : 'Choose a branch, group, methodology, and a valid time');
      return;
    }
    setBusy(true);
    try {
      await createTraining({
        branchId,
        groupId: form.groupId,
        methodologyId: form.methodologyId,
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        location: form.location,
      });
      setFormOpen(false);
      await load();
    } catch (error) {
      setNotice(errorMessage(error, 'Could not create training'));
    } finally {
      setBusy(false);
    }
  }

  const squads = groups.filter((group) => !branchId || group.branchId === branchId);
  const scanned = detail?.players.filter((player) => player.checkedInAt) ?? [];
  const live = detail && detail.status !== 'COMPLETED' && detail.status !== 'CANCELLED';
  const accent = workspace.accent || ink.pink;
  const accentInk = onColor(accent);
  const shown = tab === 'upcoming' ? upcoming : tab === 'history' ? history : all;
  const months = groupByMonth(shown);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={accent} />}
      >
        <View style={[styles.toolbar, rtl && styles.reverse]}>
          <Pressable
            accessibilityLabel={ar ? 'رجوع' : 'Back'}
            style={styles.iconButton}
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/home');
            }}
          >
            <Text style={styles.iconLabel}>{rtl ? '›' : '‹'}</Text>
          </Pressable>
          <Pressable accessibilityLabel={t.refresh} style={styles.iconButton} onPress={() => void load()}>
            <Text style={styles.iconLabel}>↻</Text>
          </Pressable>
        </View>
        <View>
          <Text style={[styles.title, rtl && styles.end]}>{t.title}</Text>
          <Text style={[styles.hint, rtl && styles.end]}>{t.hint}</Text>
        </View>
        <View style={[styles.filterRow, rtl && styles.reverse]}>
          <View style={styles.branchWrap}>
            <DropDown
              hideLabel
              label={t.branch}
              value={branchId}
              placeholder={t.allBranches}
              options={branches.map((branch) => ({ id: branch.id, label: branch.name }))}
              onChange={setBranchId}
            />
          </View>
          {canCreate ? (
            <Pressable style={[styles.newButton, { backgroundColor: accent }]} onPress={() => setFormOpen(true)}>
              <Text style={[styles.newLabel, { color: accentInk }]}>+ {t.create}</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.tabs}>
          {(['all', 'upcoming', 'history'] as const).map((key) => {
            const on = tab === key;
            return (
              <Pressable key={key} style={[styles.tab, on && { backgroundColor: accent }]} onPress={() => setTab(key)}>
                <Text style={[styles.tabLabel, { color: on ? accentInk : ink.muted }]}>{t[key]}</Text>
              </Pressable>
            );
          })}
        </View>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {loading || busy ? <ActivityIndicator color={accent} /> : null}
        {!loading && !shown.length ? (
          <Text style={styles.empty}>{tab === 'upcoming' ? t.emptyUpcoming : t.empty}</Text>
        ) : null}
        {months.map((group) => (
          <View key={group.key} style={styles.month}>
            <Text style={[styles.monthLabel, rtl && styles.end]}>{monthTitle(group.key, ar, t.thisMonth)}</Text>
            {group.items.map((item) => (
              <Pressable key={item.id} style={styles.session} onPress={() => void openSession(item.id)}>
                <View style={styles.dateBlock}>
                  <Text style={styles.day}>{dayOf(item.trainingDate)}</Text>
                  <Text style={styles.monthShort}>{monthOf(item.trainingDate, ar)}</Text>
                </View>
                <View style={styles.sessionCopy}>
                  <Text style={[styles.time, rtl && styles.end]}>{[item.startTime, item.endTime].filter(Boolean).join(' – ') || '—'}</Text>
                  <Text style={[styles.place, rtl && styles.end]} numberOfLines={1}>{item.groupName || item.location || '—'}</Text>
                </View>
                <View style={styles.sessionSide}>
                  <Text style={[styles.pill, pillStyle(item.status, accent)]}>{statusLabel(item.status, t)}</Text>
                  {player ? (
                    <Pressable
                      style={[styles.rate, { borderColor: accent }]}
                      onPress={() => router.push(`/evaluate?sessionId=${encodeURIComponent(item.id)}` as Href)}
                    >
                      <Text style={[styles.rateLabel, { color: accent }]}>{t.rate}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
      <Modal visible={!!detail} animationType="slide" onRequestClose={() => setDetail(null)}>
        <SafeAreaView style={styles.screen}>
          <ScrollView contentContainerStyle={styles.content}>
            <WhiteButton label={t.close} onPress={() => setDetail(null)} />
            {player && detail ? (
              <Pressable
                style={[styles.newButton, { backgroundColor: accent }]}
                onPress={() => {
                  const id = detail.id;
                  setDetail(null);
                  router.push(`/evaluate?sessionId=${encodeURIComponent(id)}` as Href);
                }}
              >
                <Text style={[styles.newLabel, { color: accentInk }]}>{t.rateSession}</Text>
              </Pressable>
            ) : null}
            <Text style={[styles.title, rtl && styles.end]}>{detail?.groupName}</Text>
            <Text style={styles.hint}>{detail?.trainingDate} · {detail?.startTime} – {detail?.endTime} · {detail?.methodologyName}</Text>
            <View style={styles.stats}>
              <Stat label={t.status} value={detail?.status || '—'} />
              <Stat label={t.players} value={String(detail?.playerCount ?? 0)} />
              <Stat label={t.present} value={String(detail?.presentCount ?? 0)} hint={`${t.absent} ${detail?.absentCount ?? 0}`} />
              <Stat label={t.average} value={String(detail?.averagePoints ?? 0)} />
            </View>
            {staff && live ? (
              <View style={styles.card}>
                <Text style={[styles.cardTitle, rtl && styles.end]}>{t.qr}</Text>
                <View style={styles.actions}>
                  <AccentButton label={t.generate} color={accent} inkColor={accentInk} disabled={busy} onPress={() => void makeQr()} />
                  {qr?.payload ? <WhiteButton label={t.stop} onPress={() => void stopQr()} /> : null}
                </View>
                {qr?.payload ? (
                  <>
                    <Text style={styles.hint}>{qr.branchName} · {qr.groupName} · {qr.status}</Text>
                    <Image source={{ uri: qrImageUrl(qr.payload) }} style={styles.qr} />
                  </>
                ) : null}
              </View>
            ) : null}
            <View style={styles.card}>
              <Text style={[styles.cardTitle, rtl && styles.end]}>{t.scans}</Text>
              <Text style={styles.hint}>{scanned.length}</Text>
              {!scanned.length ? <Text style={styles.empty}>{t.noScans}</Text> : null}
              {scanned.map((player) => (
                <Text key={player.playerId} style={styles.line}>{player.playerName} · {player.checkedInAt.slice(11, 16)}</Text>
              ))}
            </View>
            {detail?.status === 'SCHEDULED' ? <Text style={styles.banner}>{t.scheduled}</Text> : null}
            {detail?.status === 'COMPLETED' ? <Text style={styles.done}>{t.locked}</Text> : null}
            <View style={styles.card}>
              <Text style={[styles.cardTitle, rtl && styles.end]}>{detail?.methodologyName}</Text>
              <Text style={styles.hint}>{detail?.coachName}{detail?.location ? ` · ${detail.location}` : ''}</Text>
              {(detail?.players ?? []).map((player) => (
                <View key={player.playerId} style={styles.player}>
                  <Text style={styles.line}>{player.playerName}</Text>
                  <Text style={styles.hint}>{player.attendanceStatus === 'ATTENDED' ? t.present : t.absent} · {player.total}</Text>
                </View>
              ))}
              {staff && live ? <PinkButton label={t.cancel} onPress={cancel} /> : null}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
      <Modal visible={formOpen} animationType="slide" transparent onRequestClose={() => setFormOpen(false)}>
        <View style={styles.modal}>
          <ScrollView style={styles.sheet} contentContainerStyle={{ gap: 12 }}>
            <Text style={styles.cardTitle}>{t.create}</Text>
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            <DropDown
              label={t.group}
              value={form.groupId}
              placeholder={t.group}
              options={squads.map((group) => ({ id: group.id, label: group.name }))}
              onChange={(groupId) => setForm({ ...form, groupId })}
            />
            <DropDown
              label={t.method}
              value={form.methodologyId}
              placeholder={t.method}
              options={methods.map((item) => ({ id: item.id, label: item.name }))}
              onChange={(methodologyId) => setForm({ ...form, methodologyId })}
            />
            <Field label={t.date} value={form.date} onChange={(date) => setForm({ ...form, date })} placeholder="YYYY-MM-DD" />
            <Field label={t.start} value={form.startTime} onChange={(startTime) => setForm({ ...form, startTime })} placeholder="18:00" />
            <Field label={t.end} value={form.endTime} onChange={(endTime) => setForm({ ...form, endTime })} placeholder="19:30" />
            <Field label={t.location} value={form.location} onChange={(location) => setForm({ ...form, location })} />
            <View style={styles.actions}>
              <AccentButton label={t.save} color={accent} inkColor={accentInk} disabled={busy} onPress={() => void saveTraining()} />
              <WhiteButton label={t.close} onPress={() => setFormOpen(false)} />
            </View>
          </ScrollView>
        </View>
      </Modal>
      <AppTabBar active="training" />
    </SafeAreaView>
  );
}

function AccentButton({
  label,
  color,
  inkColor,
  disabled,
  onPress,
}: {
  label: string;
  color: string;
  inkColor: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.newButton, { backgroundColor: color }, disabled && styles.disabled]} disabled={disabled} onPress={onPress}>
      <Text style={[styles.newLabel, { color: inkColor }]}>{label}</Text>
    </Pressable>
  );
}

function groupByMonth(items: TrainingSession[]) {
  const sorted = [...items].sort((a, b) => `${a.trainingDate}${a.startTime}`.localeCompare(`${b.trainingDate}${b.startTime}`));
  const groups: { key: string; items: TrainingSession[] }[] = [];
  for (const item of sorted) {
    const key = item.trainingDate.slice(0, 7) || 'unknown';
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}

function monthTitle(key: string, ar: boolean, thisMonth: string) {
  const now = new Date();
  const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (key === current) return thisMonth;
  const date = new Date(`${key}-01T00:00:00`);
  if (Number.isNaN(date.getTime())) return key;
  return date.toLocaleDateString(ar ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric' }).toUpperCase();
}

function dayOf(value: string) {
  return value.slice(8, 10) || '—';
}

function monthOf(value: string, ar: boolean) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(ar ? 'ar-EG' : 'en-GB', { month: 'short' }).replace('.', '').toUpperCase();
}

function statusLabel(status: string, labels: { completed: string; cancelled: string; live: string; planned: string }) {
  const key = status.toUpperCase();
  if (key === 'COMPLETED') return labels.completed;
  if (key === 'CANCELLED') return labels.cancelled;
  if (key === 'OPEN' || key === 'IN_PROGRESS') return labels.live;
  return labels.planned;
}

function pillStyle(status: string, accent: string) {
  const key = status.toUpperCase();
  if (key === 'COMPLETED') return { backgroundColor: '#143024', color: '#3dd68c' };
  if (key === 'CANCELLED') return { backgroundColor: '#3a1d24', color: '#ffb4b4' };
  if (key === 'OPEN' || key === 'IN_PROGRESS') return { backgroundColor: wash(accent, 0.22), color: accent };
  return { backgroundColor: '#182235', color: '#8e9bb0' };
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.hint}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ink.bg },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#182235', alignItems: 'center', justifyContent: 'center' },
  iconLabel: { color: ink.text, fontSize: 22, fontWeight: '700', marginTop: -2 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  branchWrap: { flex: 1 },
  newButton: { minHeight: 46, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  newLabel: { fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.5 },
  tabs: { flexDirection: 'row', backgroundColor: ink.card, borderRadius: 14, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 14, fontWeight: '800' },
  month: { gap: 10 },
  monthLabel: { color: ink.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  session: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: ink.card, borderRadius: 16, borderWidth: 1, borderColor: ink.line, padding: 12 },
  dateBlock: { width: 46, alignItems: 'center' },
  day: { color: ink.text, fontSize: 22, fontWeight: '800' },
  monthShort: { color: ink.muted, fontSize: 11, fontWeight: '800' },
  sessionCopy: { flex: 1, gap: 2 },
  time: { color: ink.text, fontSize: 16, fontWeight: '800' },
  place: { color: ink.muted, fontSize: 13 },
  pill: { overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, fontSize: 12, fontWeight: '800' },
  sessionSide: { alignItems: 'flex-end', gap: 6 },
  rate: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  rateLabel: { fontSize: 11, fontWeight: '800' },
  reverse: { flexDirection: 'row-reverse' },
  titles: { flex: 1, gap: 4 },
  title: { color: ink.text, fontSize: 28, fontWeight: '800' },
  hint: { color: ink.muted, fontSize: 13, lineHeight: 18 },
  end: { textAlign: 'right' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  card: { backgroundColor: ink.card, borderRadius: 16, borderWidth: 1, borderColor: ink.line, padding: 14, gap: 10 },
  cardTitle: { color: ink.text, fontSize: 18, fontWeight: '800' },
  notice: { color: '#ffd1dc', fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: ink.line, paddingVertical: 8, gap: 8 },
  head: { width: 110, color: ink.muted, fontSize: 12, fontWeight: '800' },
  cell: { width: 110, color: ink.text, fontSize: 13 },
  empty: { color: ink.muted, paddingVertical: 12 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { width: '47%', backgroundColor: ink.card, borderRadius: 14, borderWidth: 1, borderColor: ink.line, padding: 12, gap: 4 },
  statValue: { color: ink.text, fontSize: 22, fontWeight: '800' },
  qr: { width: 220, height: 220, alignSelf: 'center', backgroundColor: '#fff' },
  line: { color: ink.text, fontSize: 14, fontWeight: '700' },
  player: { borderBottomWidth: 1, borderBottomColor: ink.line, paddingVertical: 8 },
  banner: { color: '#2f6fed', backgroundColor: '#182848', borderRadius: 12, padding: 12 },
  done: { color: '#b7e7cc', backgroundColor: '#143024', borderRadius: 12, padding: 12 },
  modal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: ink.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, maxHeight: '88%' },
});
