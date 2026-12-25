import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  changeUserPassword,
  createUser,
  listGroups,
  listUsers,
  loadUserProfile,
  removeUser,
  STAFF_ROLES,
  updateUser,
  type GroupRecord,
  type StaffUser,
  type UserCard,
} from '@/api/directory';
import { listBranches, type BranchOption } from '@/api/dashboard';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthContext';
import { AppTabBar } from '@/components/AppTabBar';
import { Field, ink, WhiteButton } from '@/components/DirectoryChrome';
import { DropDown } from '@/components/DropDown';
import { useLocale } from '@/i18n/LocaleContext';
import { onColor } from '@/theme';
import { useWorkspace } from '@/workspace/WorkspaceContext';

const ROLE_LABEL: Record<string, { en: string; ar: string }> = {
  SUPER_ADMIN: { en: 'Super Admin', ar: 'مدير المنصة' },
  ORGANIZATION_ADMIN: { en: 'Academy Admin', ar: 'مسؤول الأكاديمية' },
  ADMINISTRATIVE: { en: 'Administrative', ar: 'إداري' },
  ACCOUNTANT: { en: 'Accountant', ar: 'محاسب' },
  COACH: { en: 'Coach', ar: 'مدرب' },
  PLAYER: { en: 'Player', ar: 'لاعب' },
  FREE_PLAYER: { en: 'Free player', ar: 'لاعب حر' },
};

const emptyForm = {
  fullName: '',
  username: '',
  email: '',
  password: '',
  phone: '',
  role: 'COACH',
  groupIds: [] as string[],
};

export function UsersScreen() {
  const { lang, rtl } = useLocale();
  const ar = lang === 'ar';
  const { profile } = useAuth();
  const workspace = useWorkspace();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [groupId, setGroupId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [card, setCard] = useState<UserCard | null>(null);

  const t = ar
    ? {
        title: 'المستخدمون',
        hint: 'مسؤولو الأكاديمية والمدربون والموظفون في هذه الأكاديمية.',
        search: 'ابحث بالاسم أو البريد أو الهاتف',
        users: 'مستخدمين',
        refresh: 'تحديث',
        create: 'إنشاء مستخدم',
        directory: 'الدليل',
        branch: 'الفرع',
        cols: ['الاسم', 'البريد', 'الهاتف', 'تاريخ الميلاد', 'الدور', 'المجموعات', 'الفرع', 'إجراءات'],
        filter: 'تصفية',
        all: 'الكل',
        clear: 'مسح',
        file: 'الملف',
        edit: 'تعديل',
        disable: 'تعطيل',
        empty: 'لا يوجد مستخدمون',
        save: 'حفظ',
        cancel: 'إلغاء',
        saved: 'تم الحفظ',
        removed: 'تم تعطيل الحساب',
        imported: 'اكتمل الاستيراد',
        password: 'كلمة المرور',
      }
    : {
        title: 'Users',
        hint: 'Academy managers, coaches and staff for this academy.',
        search: 'Search name, email or phone',
        users: 'users',
        refresh: 'Refresh',
        create: 'Create user',
        directory: 'DIRECTORY',
        branch: 'Branch',
        cols: ['Name', 'Email', 'Phone', 'Birth date', 'Role', 'Groups', 'Branch', 'Actions'],
        filter: 'Filter',
        all: 'All',
        clear: 'Clear',
        file: 'Profile',
        edit: 'Edit',
        disable: 'Disable',
        empty: 'No users',
        save: 'Save',
        cancel: 'Cancel',
        saved: 'Saved',
        removed: 'Account disabled',
        imported: 'Import finished',
        password: 'Password',
      };

  const load = useCallback(async () => {
    setLoading(true);
    setNotice('');
    try {
      const org = workspace.organizationId;
      const [people, squads, branchList] = await Promise.all([
        listUsers(org),
        listGroups(org),
        listBranches(workspace.academies[0]?.id || org, org),
      ]);
      setUsers(people);
      setGroups(squads);
      setBranches(branchList);
    } catch (error) {
      setNotice(errorMessage(error, 'Could not load users'));
    } finally {
      setLoading(false);
    }
  }, [workspace.academies, workspace.organizationId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const query = search.trim().toLowerCase();
  const visible = users.filter((user) => {
    if (query) {
      const haystack = `${user.fullName} ${user.email} ${user.phone || ''}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (role && user.role !== role) return false;
    if (groupId && !user.groupIds.includes(groupId)) return false;
    if (branchId && !user.groupIds.some((id) => groups.find((group) => group.id === id)?.branchId === branchId)) return false;
    return true;
  });

  function roleText(value: string): string {
    return ROLE_LABEL[value]?.[ar ? 'ar' : 'en'] || value;
  }

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(user: StaffUser) {
    setEditing(user);
    setForm({
      fullName: user.fullName,
      username: user.username,
      email: user.email,
      password: '',
      phone: user.phone || '',
      role: user.role,
      groupIds: user.groupIds,
    });
    setFormError('');
    setFormOpen(true);
  }

  async function save() {
    if (busy) return;
    if (!editing && form.password.trim().length < 8) {
      setFormError(ar ? 'كلمة المرور ٨ أحرف على الأقل' : 'Password must be at least 8 characters');
      return;
    }
    setBusy(true);
    setFormError('');
    setNotice('');
    try {
      if (editing) {
        await updateUser(editing, {
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          groupIds: form.groupIds,
        });
        if (form.password.trim().length >= 8) await changeUserPassword(editing.id, form.password);
      } else {
        await createUser({
          ...form,
          organizationId: workspace.organizationId,
        });
      }
      setFormOpen(false);
      await load();
      setNotice(t.saved);
    } catch (error) {
      setFormError(errorMessage(error, 'Save failed'));
    } finally {
      setBusy(false);
    }
  }

  function disable(user: StaffUser) {
    Alert.alert(t.disable, user.fullName, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.disable,
        style: 'destructive',
        onPress: () => {
          void removeUser(user.id)
            .then(() => {
              setNotice(t.removed);
              return load();
            })
            .catch((error) => setNotice(errorMessage(error, 'Could not disable user')));
        },
      },
    ]);
  }

  async function openCard(user: StaffUser) {
    setBusy(true);
    try {
      setCard(await loadUserProfile(user.id));
    } catch (error) {
      setNotice(errorMessage(error, 'Could not open profile'));
    } finally {
      setBusy(false);
    }
  }

  const accent = workspace.accent || ink.pink;
  const accentInk = onColor(accent);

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
          <Pressable accessibilityLabel={t.refresh} style={styles.iconButton} onPress={() => void load()}>
            <Text style={styles.iconLabel}>↻</Text>
          </Pressable>
        </View>
        <Text style={[styles.title, rtl && styles.end]}>{t.title}</Text>
        <Text style={[styles.hint, rtl && styles.end]}>{t.hint}</Text>
        <DropDown
          hideLabel
          label={t.branch}
          value={branchId}
          placeholder={`${t.branch}: ${t.all}`}
          options={branches.map((branch) => ({ id: branch.id, label: branch.name }))}
          onChange={setBranchId}
        />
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
          <Pressable style={[styles.chip, !role && { backgroundColor: accent, borderColor: accent }]} onPress={() => setRole('')}>
            <Text style={[styles.chipText, !role && { color: accentInk }]}>{t.all}</Text>
          </Pressable>
          {STAFF_ROLES.map((item) => {
            const on = role === item;
            return (
              <Pressable key={item} style={[styles.chip, on && { backgroundColor: accent, borderColor: accent }]} onPress={() => setRole(on ? '' : item)}>
                <Text style={[styles.chipText, on && { color: accentInk }]}>{roleText(item)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        <View style={[styles.directoryHead, rtl && styles.reverse]}>
          <Text style={styles.directory}>{t.directory}</Text>
          <Text style={styles.count}>{visible.length} {t.users}</Text>
        </View>
        {loading ? <ActivityIndicator color={accent} /> : null}
        {!loading && !visible.length ? <Text style={styles.empty}>{t.empty}</Text> : null}
        {visible.map((user, index) => (
          <Pressable key={user.id} style={styles.person} onPress={() => openEdit(user)} onLongPress={() => void openCard(user)}>
            <View style={[styles.avatar, { backgroundColor: AVATAR[index % AVATAR.length] }]}>
              <Text style={styles.avatarText}>{initial(user.fullName)}</Text>
            </View>
            <View style={styles.personCopy}>
              <Text style={[styles.personName, rtl && styles.end]} numberOfLines={1}>{user.fullName}</Text>
              <Text style={[styles.personMeta, rtl && styles.end]} numberOfLines={1}>{user.email || user.phone || '—'}</Text>
              {user.email && user.phone ? <Text style={[styles.personMeta, rtl && styles.end]} numberOfLines={1}>{user.phone}</Text> : null}
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable style={[styles.fab, { backgroundColor: accent, shadowColor: accent }]} onPress={openCreate}>
        <Text style={[styles.fabLabel, { color: accentInk }]}>+ {t.create}</Text>
      </Pressable>
      <Modal visible={formOpen} animationType="slide" transparent onRequestClose={() => setFormOpen(false)}>
        <View style={styles.modal}>
          <ScrollView style={styles.sheet} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.cardTitle}>{editing ? t.edit : t.create}</Text>
            {formError ? <Text style={styles.notice}>{formError}</Text> : null}
            <Field label={t.cols[0]} value={form.fullName} onChange={(value) => setForm({ ...form, fullName: value })} />
            <Field label={ar ? 'اسم المستخدم' : 'Username'} value={form.username} onChange={(value) => setForm({ ...form, username: value })} />
            <Field label={t.cols[1]} value={form.email} onChange={(value) => setForm({ ...form, email: value })} />
            <Field label={t.password} value={form.password} onChange={(value) => setForm({ ...form, password: value })} secure />
            <Field label={t.cols[2]} value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} />
            <View style={styles.chips}>
              {(editing ? [editing.role, ...STAFF_ROLES.filter((item) => item !== editing.role)] : STAFF_ROLES).map((item) => (
                <Pressable key={item} style={[styles.chip, form.role === item && styles.chipOn]} onPress={() => setForm({ ...form, role: item })}>
                  <Text style={styles.chipText}>{roleText(item)}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.chips}>
              {groups.map((group) => {
                const on = form.groupIds.includes(group.id);
                return (
                  <Pressable
                    key={group.id}
                    style={[styles.chip, on && styles.chipOn]}
                    onPress={() =>
                      setForm({
                        ...form,
                        groupIds: on ? form.groupIds.filter((id) => id !== group.id) : [...form.groupIds, group.id],
                      })
                    }
                  >
                    <Text style={styles.chipText}>{group.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.actions}>
              <Pressable style={[styles.save, { backgroundColor: accent }]} disabled={busy} onPress={() => void save()}>
                <Text style={[styles.fabLabel, { color: accentInk }]}>{t.save}</Text>
              </Pressable>
              {editing && editing.id !== profile?.userId ? (
                <Pressable style={styles.disable} onPress={() => disable(editing)}>
                  <Text style={styles.disableLabel}>{t.disable}</Text>
                </Pressable>
              ) : null}
              <WhiteButton label={t.cancel} onPress={() => { setFormError(''); setFormOpen(false); }} />
            </View>
          </ScrollView>
        </View>
      </Modal>
      <Modal visible={!!card} animationType="fade" transparent onRequestClose={() => setCard(null)}>
        <View style={styles.modal}>
          <View style={styles.sheet}>
            <Text style={styles.cardTitle}>{card?.fullName}</Text>
            <Text style={styles.hint}>{card ? roleText(card.role) : ''}</Text>
            <Text style={styles.cell}>{card?.email}</Text>
            <Text style={styles.cell}>{card?.phone || '—'}</Text>
            <Text style={styles.cell}>{card?.organizationName || '—'}</Text>
            <Text style={styles.cell}>{card?.branchName || '—'}</Text>
            <Text style={styles.cell}>{card?.groups || '—'}</Text>
            <WhiteButton label={t.cancel} onPress={() => setCard(null)} />
          </View>
        </View>
      </Modal>
      <AppTabBar active={null} />
    </SafeAreaView>
  );
}

const AVATAR = ['#1f8a4c', '#2f6fed', '#6d4aff', '#c45c26', '#0f766e', '#b45309'];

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
  search: { minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: ink.line, backgroundColor: ink.input, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchIcon: { color: ink.muted, fontSize: 16 },
  searchInput: { flex: 1, color: ink.text, fontSize: 15, paddingVertical: 8 },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  directoryHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  directory: { color: ink.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  count: { color: ink.muted, fontSize: 13 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: ink.card, borderRadius: 16, borderWidth: 1, borderColor: ink.line, padding: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: ink.white, fontSize: 18, fontWeight: '800' },
  personCopy: { flex: 1, gap: 2 },
  personName: { color: ink.text, fontSize: 16, fontWeight: '800' },
  personMeta: { color: ink.muted, fontSize: 13 },
  fab: { position: 'absolute', right: 16, bottom: 78, minHeight: 48, paddingHorizontal: 18, borderRadius: 24, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  fabLabel: { fontSize: 15, fontWeight: '800' },
  save: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  disable: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#3a1d24' },
  disableLabel: { color: '#ffb4b4', fontWeight: '800' },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' },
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
  cell: { color: ink.text, fontSize: 14 },
  rowActions: { width: 230, flexDirection: 'row', gap: 6 },
  link: { color: ink.pink, fontWeight: '800', width: 70 },
  empty: { color: ink.muted, paddingVertical: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: ink.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { backgroundColor: ink.pink, borderColor: ink.pink },
  chipText: { color: ink.text, fontSize: 12, fontWeight: '700' },
  modal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: ink.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, maxHeight: '88%', gap: 8 },
});
