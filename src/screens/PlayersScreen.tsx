import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listBranches, type BranchOption } from '@/api/dashboard';
import {
  createPlayer,
  listGroups,
  listPlayers,
  loadTrainee,
  updatePlayer,
  type GroupRecord,
  type PlayerRecord,
  type TraineeInfo,
} from '@/api/directory';
import { errorMessage } from '@/api/errors';
import { AppTabBar } from '@/components/AppTabBar';
import { Field, ink, WhiteButton } from '@/components/DirectoryChrome';
import { DropDown } from '@/components/DropDown';
import { useLocale } from '@/i18n/LocaleContext';
import { onColor } from '@/theme';
import { useWorkspace } from '@/workspace/WorkspaceContext';

const blank = {
  fullName: '',
  username: '',
  email: '',
  password: '',
  phone: '',
  dateOfBirth: '',
  contractStartDate: '',
  groupId: '',
  active: true,
};

export function PlayersScreen() {
  const { lang, rtl } = useLocale();
  const ar = lang === 'ar';
  const workspace = useWorkspace();
  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [branchId, setBranchId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [groupId, setGroupId] = useState('');
  const [status, setStatus] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PlayerRecord | null>(null);
  const [form, setForm] = useState(blank);
  const [formError, setFormError] = useState('');
  const [trainee, setTrainee] = useState<TraineeInfo | null>(null);

  const t = ar
    ? {
        crumb: 'الأكاديمية / اللاعبون',
        title: 'اللاعبون',
        hint: 'أضف لاعباً إلى الأكاديمية ثم عيّنه لفرع من قائمة المجموعات.',
        academy: 'الأكاديمية',
        branch: 'الفرع',
        load: 'تحميل',
        search: 'ابحث بالاسم أو الكود أو الهاتف',
        roster: 'القائمة',
        players: 'لاعبين',
        add: 'إضافة لاعب',
        refresh: 'تحديث',
        list: 'القائمة',
        cols: ['الاسم', 'الكود', 'الهاتف', 'بداية العقد', 'المجموعة', 'الفرع', 'الحالة', 'النقاط', 'إجراءات'],
        filter: 'تصفية',
        all: 'الكل',
        active: 'نشط',
        inactive: 'غير نشط',
        share: 'الاشتراك',
        edit: 'تعديل',
        empty: 'لا يوجد لاعبون',
        save: 'حفظ',
        cancel: 'إلغاء',
        saved: 'تم الحفظ',
      }
    : {
        crumb: 'Academy / Players',
        title: 'Players',
        hint: 'Add a player to the academy, then assign a branch from the group list.',
        academy: 'Academy',
        branch: 'Branch',
        load: 'Load',
        search: 'Search name, code or phone',
        roster: 'ROSTER',
        players: 'players',
        add: 'Add player',
        refresh: 'Refresh',
        list: 'Roster',
        cols: ['Name', 'Code', 'Phone', 'Contract start', 'Group', 'Branch', 'Status', 'Points', 'Actions'],
        filter: 'Filter',
        all: 'All',
        active: 'Active',
        inactive: 'Inactive',
        share: 'Subscription',
        edit: 'Edit',
        empty: 'No players',
        save: 'Save',
        cancel: 'Cancel',
        saved: 'Saved',
      };

  const load = useCallback(async (teamId = branchId) => {
    setLoading(true);
    setNotice('');
    try {
      const org = workspace.organizationId;
      const [roster, squads, branchList] = await Promise.all([
        listPlayers(org, teamId),
        listGroups(org),
        listBranches(workspace.academies[0]?.id || org, org),
      ]);
      setPlayers(roster);
      setGroups(squads);
      setBranches(branchList);
    } catch (error) {
      setNotice(errorMessage(error, 'Could not load players'));
    } finally {
      setLoading(false);
    }
  }, [branchId, workspace.academies, workspace.organizationId]);

  useFocusEffect(
    useCallback(() => {
      void load(branchId);
    }, [load, branchId]),
  );

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return players.filter((player) => {
      if (query) {
        const haystack = `${player.fullName} ${player.playerCode} ${player.phone}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (groupId && player.groupId !== groupId) return false;
      if (status === 'active' && !player.active) return false;
      if (status === 'inactive' && player.active) return false;
      return true;
    });
  }, [players, search, groupId, status]);

  function openAdd() {
    setEditing(null);
    setForm({ ...blank, groupId });
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(player: PlayerRecord) {
    setEditing(player);
    setForm({
      fullName: player.fullName,
      username: '',
      email: player.email,
      password: '',
      phone: player.phone,
      dateOfBirth: player.dateOfBirth,
      contractStartDate: player.contractStartDate,
      groupId: player.groupId,
      active: player.active,
    });
    setFormError('');
    setFormOpen(true);
  }

  async function save() {
    if (busy) return;
    if (!editing && (form.password.trim().length < 8 || !form.email.trim() || !form.fullName.trim() || !form.username.trim())) {
      setFormError(ar ? 'الاسم واسم المستخدم والبريد وكلمة المرور مطلوبة' : 'Name, username, email, and password are required');
      return;
    }
    setBusy(true);
    setFormError('');
    setNotice('');
    try {
      if (editing) {
        await updatePlayer(editing, {
          phone: form.phone,
          dateOfBirth: form.dateOfBirth,
          contractStartDate: form.contractStartDate,
          groupId: form.groupId,
          teamId: branchId,
          active: form.active,
        });
      } else {
        await createPlayer({
          fullName: form.fullName,
          username: form.username,
          email: form.email,
          password: form.password,
          phone: form.phone,
          dateOfBirth: form.dateOfBirth,
          organizationId: workspace.organizationId,
          academyId: workspace.academies[0]?.id || '',
          groupId: form.groupId,
          teamId: branchId,
          attendedSessions: 0,
        });
      }
      setFormOpen(false);
      await load(branchId);
      setNotice(t.saved);
    } catch (error) {
      setFormError(errorMessage(error, 'Save failed'));
    } finally {
      setBusy(false);
    }
  }

  async function openTrainee(player: PlayerRecord) {
    setBusy(true);
    try {
      setTrainee(await loadTrainee(player.id));
    } catch (error) {
      setNotice(errorMessage(error, 'Could not open subscription'));
    } finally {
      setBusy(false);
    }
  }

  const accent = workspace.accent || ink.pink;
  const accentInk = onColor(accent);
  const squads = groups.filter((group) => !branchId || !group.branchId || group.branchId === branchId);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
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
          <Pressable accessibilityLabel={t.refresh} style={styles.iconButton} onPress={() => void load(branchId)}>
            <Text style={styles.iconLabel}>↻</Text>
          </Pressable>
        </View>
        <Text style={[styles.crumb, rtl && styles.end]}>{workspace.brandName} / {t.title}</Text>
        <Text style={[styles.title, rtl && styles.end]}>{t.title}</Text>
        <Text style={[styles.hint, rtl && styles.end]}>{t.hint}</Text>
        <View style={[styles.branchRow, rtl && styles.reverse]}>
          <View style={styles.branchWrap}>
            <DropDown
              hideLabel
              label={t.branch}
              value={branchId}
              placeholder={`${t.branch}: ${t.all}`}
              options={branches.map((branch) => ({ id: branch.id, label: branch.name }))}
              onChange={setBranchId}
            />
          </View>
          <Pressable style={styles.load} onPress={() => void load(branchId)}>
            <Text style={styles.loadLabel}>{t.load}</Text>
          </Pressable>
        </View>
        <View style={styles.search}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t.search}
            placeholderTextColor={ink.muted}
            style={[styles.searchInput, rtl && styles.end]}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Pressable
            style={[styles.chip, !groupId && status !== 'active' && { backgroundColor: accent, borderColor: accent }]}
            onPress={() => { setGroupId(''); setStatus(''); }}
          >
            <Text style={[styles.chipText, !groupId && status !== 'active' && { color: accentInk }]}>{t.all}</Text>
          </Pressable>
          {squads.map((group) => {
            const on = groupId === group.id;
            return (
              <Pressable key={group.id} style={[styles.chip, on && { backgroundColor: accent, borderColor: accent }]} onPress={() => setGroupId(on ? '' : group.id)}>
                <Text style={[styles.chipText, on && { color: accentInk }]}>{group.name}</Text>
              </Pressable>
            );
          })}
          <Pressable
            style={[styles.chip, status === 'active' && { backgroundColor: accent, borderColor: accent }]}
            onPress={() => setStatus(status === 'active' ? '' : 'active')}
          >
            <Text style={[styles.chipText, status === 'active' && { color: accentInk }]}>{t.active}</Text>
          </Pressable>
        </ScrollView>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        <View style={[styles.rosterHead, rtl && styles.reverse]}>
          <Text style={styles.roster}>{t.roster}</Text>
          <Text style={styles.count}>{visible.length} {t.players}</Text>
        </View>
        {loading ? <ActivityIndicator color={accent} /> : null}
        {!loading && !visible.length ? <Text style={styles.empty}>{t.empty}</Text> : null}
        {visible.map((player, index) => (
          <Pressable key={player.id} style={styles.player} onPress={() => openEdit(player)} onLongPress={() => void openTrainee(player)}>
            <View style={[styles.avatar, { backgroundColor: AVATAR[index % AVATAR.length] }]}>
              <Text style={styles.avatarText}>{initial(player.fullName)}</Text>
            </View>
            <View style={styles.playerCopy}>
              <Text style={[styles.playerName, rtl && styles.end]} numberOfLines={1}>{player.fullName || '—'}</Text>
              <Text style={[styles.playerPhone, rtl && styles.end]} numberOfLines={1}>{player.phone || '—'}</Text>
            </View>
            <Text style={styles.code}>{player.playerCode || '—'}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable style={[styles.fab, { backgroundColor: accent, shadowColor: accent }]} onPress={openAdd}>
        <Text style={[styles.fabLabel, { color: accentInk }]}>+ {t.add}</Text>
      </Pressable>
      <Modal visible={formOpen} animationType="slide" transparent onRequestClose={() => setFormOpen(false)}>
        <View style={styles.modal}>
          <ScrollView style={styles.sheet} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.cardTitle}>{editing ? t.edit : t.add}</Text>
            {formError ? <Text style={styles.notice}>{formError}</Text> : null}
            {!editing ? (
              <>
                <Field label={t.cols[0]} value={form.fullName} onChange={(value) => setForm({ ...form, fullName: value })} />
                <Field label={(ar ? 'اسم المستخدم' : 'Username') + ' *'} value={form.username} onChange={(value) => setForm({ ...form, username: value })} />
                <Field label={ar ? 'البريد' : 'Email'} value={form.email} onChange={(value) => setForm({ ...form, email: value })} />
                <Field label={ar ? 'كلمة المرور' : 'Password'} value={form.password} onChange={(value) => setForm({ ...form, password: value })} secure />
              </>
            ) : null}
            <Field label={t.cols[2]} value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} />
            <Field label={ar ? 'تاريخ الميلاد' : 'Birth date'} value={form.dateOfBirth} onChange={(value) => setForm({ ...form, dateOfBirth: value })} placeholder="YYYY-MM-DD" />
            <Field label={t.cols[3]} value={form.contractStartDate} onChange={(value) => setForm({ ...form, contractStartDate: value })} placeholder="YYYY-MM-DD" />
            <View style={styles.chips}>
              {groups.map((group) => (
                <Pressable key={group.id} style={[styles.chip, form.groupId === group.id && styles.chipOn]} onPress={() => setForm({ ...form, groupId: group.id })}>
                  <Text style={styles.chipText}>{group.name}</Text>
                </Pressable>
              ))}
              {editing ? (
                <Pressable style={[styles.chip, form.active && styles.chipOn]} onPress={() => setForm({ ...form, active: !form.active })}>
                  <Text style={styles.chipText}>{form.active ? t.active : t.inactive}</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.actions}>
              <Pressable style={[styles.save, { backgroundColor: accent }]} disabled={busy} onPress={() => void save()}>
                <Text style={[styles.fabLabel, { color: accentInk }]}>{t.save}</Text>
              </Pressable>
              <WhiteButton label={t.cancel} onPress={() => { setFormError(''); setFormOpen(false); }} />
            </View>
          </ScrollView>
        </View>
      </Modal>
      <Modal visible={!!trainee} animationType="fade" transparent onRequestClose={() => setTrainee(null)}>
        <View style={styles.modal}>
          <View style={styles.sheet}>
            <Text style={styles.cardTitle}>{trainee?.fullName}</Text>
            <Text style={styles.hint}>{trainee?.playerCode}</Text>
            <Text style={styles.cellWide}>{trainee?.phone || '—'}</Text>
            <Text style={styles.cellWide}>{trainee?.groupName || '—'} · {trainee?.branchName || '—'}</Text>
            <Text style={styles.cellWide}>{trainee?.planName || '—'}</Text>
            <Text style={styles.cellWide}>{trainee?.contractStartDate || '—'} → {trainee?.contractEndDate || '—'}</Text>
            <Text style={styles.cellWide}>{ar ? 'الحصص المتبقية' : 'Remaining'}: {trainee?.remainingSessions || '—'}</Text>
            <Text style={styles.cellWide}>{ar ? 'الحالة' : 'Status'}: {trainee?.paymentStatus || '—'}</Text>
            <Text style={styles.cellWide}>{trainee?.notes || '—'}</Text>
            <WhiteButton label={t.cancel} onPress={() => setTrainee(null)} />
          </View>
        </View>
      </Modal>
      <AppTabBar active={null} />
    </SafeAreaView>
  );
}

const AVATAR = ['#1f8a4c', '#2f6fed', '#6d4aff', '#c45c26', '#0f766e'];

function initial(name: string) {
  const letter = name.trim().charAt(0);
  return letter ? letter.toUpperCase() : '?';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ink.bg },
  content: { padding: 16, gap: 12, paddingBottom: 120 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#182235', alignItems: 'center', justifyContent: 'center' },
  iconLabel: { color: ink.text, fontSize: 22, fontWeight: '700', marginTop: -2 },
  crumb: { color: ink.muted, fontSize: 12, fontWeight: '700' },
  branchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  branchWrap: { flex: 1 },
  load: { minHeight: 46, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: ink.line, backgroundColor: ink.card, alignItems: 'center', justifyContent: 'center' },
  loadLabel: { color: ink.text, fontWeight: '800' },
  search: { minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: ink.line, backgroundColor: ink.input, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchIcon: { color: ink.muted, fontSize: 16 },
  searchInput: { flex: 1, color: ink.text, fontSize: 15, paddingVertical: 8 },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  rosterHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roster: { color: ink.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  count: { color: ink.muted, fontSize: 13 },
  player: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: ink.card, borderRadius: 16, borderWidth: 1, borderColor: ink.line, padding: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: ink.white, fontSize: 18, fontWeight: '800' },
  playerCopy: { flex: 1, gap: 2 },
  playerName: { color: ink.text, fontSize: 16, fontWeight: '800' },
  playerPhone: { color: ink.muted, fontSize: 13 },
  code: { color: ink.muted, fontSize: 12, fontWeight: '700' },
  fab: { position: 'absolute', right: 16, bottom: 78, minHeight: 48, paddingHorizontal: 18, borderRadius: 24, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  fabLabel: { fontSize: 15, fontWeight: '800' },
  save: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  titles: { flex: 1, gap: 4 },
  title: { color: ink.text, fontSize: 28, fontWeight: '800' },
  hint: { color: ink.muted, fontSize: 13, lineHeight: 18 },
  end: { textAlign: 'right' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  card: { backgroundColor: ink.card, borderRadius: 16, borderWidth: 1, borderColor: ink.line, padding: 14, gap: 10 },
  cardTitle: { color: ink.text, fontSize: 18, fontWeight: '800' },
  notice: { color: '#ffd1dc', fontSize: 13 },
  fileName: { color: ink.muted, fontSize: 12, maxWidth: 140 },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: ink.line, paddingVertical: 8, gap: 8 },
  head: { width: 120, color: ink.muted, fontSize: 12, fontWeight: '800' },
  cell: { width: 120, color: ink.text, fontSize: 13 },
  cellWide: { color: ink.text, fontSize: 14 },
  rowActions: { width: 190, flexDirection: 'row', gap: 6 },
  gap: { width: 120 },
  link: { color: ink.pink, fontWeight: '800', width: 70 },
  empty: { color: ink.muted, paddingVertical: 16 },
  good: { color: '#8ee0b0' },
  bad: { color: '#ffb4b4' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: ink.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { backgroundColor: ink.pink, borderColor: ink.pink },
  chipText: { color: ink.text, fontSize: 12, fontWeight: '700' },
  modal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: ink.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, maxHeight: '88%', gap: 8 },
});
