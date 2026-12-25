import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  listAcademySubscriptions,
  removeAcademySubscription,
  saveAcademySubscription,
  type AcademySubscription,
  type AcademySubscriptionStatus,
} from '@/api/academy-subscriptions';
import { errorMessage } from '@/api/errors';
import { listAcademies, listOrganizations, type AcademyRecord } from '@/api/platform';
import { Field, ink, PinkButton, WhiteButton } from '@/components/DirectoryChrome';
import { DropDown } from '@/components/DropDown';
import { ScreenBack } from '@/components/ScreenBack';
import { useLocale } from '@/i18n/LocaleContext';

const STATUSES: AcademySubscriptionStatus[] = ['PENDING', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED'];

type AcademyOption = { id: string; label: string };

export function AcademySubscriptionsScreen() {
  const { lang } = useLocale();
  const ar = lang === 'ar';
  const [rows, setRows] = useState<AcademySubscription[]>([]);
  const [academies, setAcademies] = useState<AcademyOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());

  const t = ar
    ? {
        title: 'اشتراكات الأكاديميات',
        hint: 'اشتراك الأكاديمية مع المنصة، وليس اشتراك لاعب. يظهر في مالية المشرف العام.',
        add: 'إضافة اشتراك',
        empty: 'لا توجد اشتراكات أكاديميات',
        academy: 'الأكاديمية',
        choose: 'اختر أكاديمية',
        plan: 'الاشتراك',
        method: 'طريقة الدفع',
        amount: 'المبلغ',
        paid: 'المدفوع',
        start: 'تاريخ البداية',
        end: 'تاريخ النهاية',
        status: 'الحالة',
        note: 'ملاحظة',
        save: 'حفظ',
        close: 'إلغاء',
        saved: 'تم الحفظ. يظهر الاشتراك في مالية المنصة.',
        remove: 'حذف',
        removed: 'تم حذف الاشتراك',
        need: 'اختر الأكاديمية والاشتراك وطريقة الدفع والمبلغ وتاريخ البداية',
      }
    : {
        title: 'Academy subscriptions',
        hint: 'An academy subscription with the platform, not a player plan. It appears in platform finance.',
        add: 'Add subscription',
        empty: 'No academy subscriptions yet',
        academy: 'Academy',
        choose: 'Select an academy',
        plan: 'Subscription',
        method: 'Payment method',
        amount: 'Amount',
        paid: 'Amount paid',
        start: 'Start date',
        end: 'End date',
        status: 'Status',
        note: 'Note',
        save: 'Save',
        close: 'Cancel',
        saved: 'Saved. Platform finance includes this subscription.',
        remove: 'Remove',
        removed: 'Subscription removed',
        need: 'Choose the academy, subscription, payment method, amount, and start date',
      };

  const load = useCallback(async () => {
    setLoading(true);
    setNotice('');
    try {
      const [subscriptions, organizations] = await Promise.all([
        listAcademySubscriptions(),
        listOrganizations(),
      ]);
      const groups = await Promise.all(organizations.map(async (org) => {
        const list = await listAcademies(org.id).catch(() => [] as AcademyRecord[]);
        return list.map((academy) => ({
          id: academy.id,
          label: org.name ? `${academy.name || 'Academy'} · ${org.name}` : (academy.name || 'Academy'),
        }));
      }));
      setRows(subscriptions);
      setAcademies(groups.flat());
    } catch (error) {
      setNotice(errorMessage(error, 'Could not load academy subscriptions'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const statusOptions = useMemo(() => STATUSES.map((id) => ({ id, label: id.split('_').join(' ') })), []);

  function edit(row?: AcademySubscription) {
    setEditingId(row?.id ?? null);
    setForm(row ? {
      academyId: row.academyId,
      planName: row.planName,
      paymentMethod: row.paymentMethod,
      amount: String(row.amount),
      amountPaid: String(row.amountPaid),
      startDate: row.startDate,
      endDate: row.endDate || '',
      status: row.status,
      notes: row.notes || '',
    } : emptyForm());
    setOpen(true);
  }

  async function save() {
    const amount = Number(form.amount);
    const paid = Number(form.amountPaid || 0);
    if (!form.academyId || !form.planName.trim() || !form.paymentMethod.trim() || !form.startDate || !Number.isFinite(amount) || amount <= 0) {
      setNotice(t.need);
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await saveAcademySubscription(editingId, {
        academyId: form.academyId,
        planName: form.planName.trim(),
        paymentMethod: form.paymentMethod.trim(),
        amount,
        amountPaid: Number.isFinite(paid) ? paid : 0,
        startDate: form.startDate,
        endDate: form.endDate || null,
        status: form.status,
        notes: form.notes.trim() || undefined,
      });
      setOpen(false);
      await load();
      setNotice(t.saved);
    } catch (error) {
      setNotice(errorMessage(error, 'Could not save this subscription'));
    } finally {
      setBusy(false);
    }
  }

  function remove(row: AcademySubscription) {
    Alert.alert(row.academyName, row.planName, [
      { text: t.close, style: 'cancel' },
      {
        text: t.remove,
        style: 'destructive',
        onPress: () => {
          void removeAcademySubscription(row.id).then(() => load()).catch((error) => {
            setNotice(errorMessage(error, 'Could not remove this subscription'));
          });
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.page}>
        <ScreenBack />
        <Text style={styles.title}>{t.title}</Text>
        <Text style={styles.hint}>{t.hint}</Text>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        <PinkButton label={t.add} onPress={() => edit()} />
        {loading ? <ActivityIndicator color={ink.pink} /> : null}
        {!loading && !rows.length ? <Text style={styles.hint}>{t.empty}</Text> : null}
        {rows.map((row) => (
          <Pressable key={row.id} style={styles.card} onPress={() => edit(row)} onLongPress={() => remove(row)}>
            <Text style={styles.cardTitle}>{row.academyName || '—'}</Text>
            <Text style={styles.hint}>{row.planName} · {row.paymentMethod}</Text>
            <Text style={styles.hint}>{row.currency} {row.amountPaid} / {row.amount} · {row.status}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.screen}>
          <ScrollView contentContainerStyle={styles.page}>
            <Text style={styles.title}>{editingId ? t.save : t.add}</Text>
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            <DropDown label={t.academy} value={form.academyId} options={academies} placeholder={t.choose} onChange={(academyId) => setForm({ ...form, academyId })} />
            <Field label={t.plan} value={form.planName} onChange={(planName) => setForm({ ...form, planName })} />
            <Field label={t.method} value={form.paymentMethod} onChange={(paymentMethod) => setForm({ ...form, paymentMethod })} />
            <Field label={t.amount} value={form.amount} onChange={(amount) => setForm({ ...form, amount })} />
            <Field label={t.paid} value={form.amountPaid} onChange={(amountPaid) => setForm({ ...form, amountPaid })} />
            <Field label={t.start} value={form.startDate} onChange={(startDate) => setForm({ ...form, startDate })} placeholder="YYYY-MM-DD" />
            <Field label={t.end} value={form.endDate} onChange={(endDate) => setForm({ ...form, endDate })} placeholder="YYYY-MM-DD" />
            <DropDown label={t.status} value={form.status} options={statusOptions} placeholder={t.status} onChange={(status) => setForm({ ...form, status: status as AcademySubscriptionStatus })} />
            <Field label={t.note} value={form.notes} onChange={(notes) => setForm({ ...form, notes })} />
            <PinkButton label={t.save} onPress={() => void save()} disabled={busy} />
            <WhiteButton label={t.close} onPress={() => setOpen(false)} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function emptyForm() {
  return {
    academyId: '',
    planName: '',
    paymentMethod: '',
    amount: '',
    amountPaid: '0',
    startDate: '',
    endDate: '',
    status: 'PENDING' as AcademySubscriptionStatus,
    notes: '',
  };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ink.bg },
  page: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { color: ink.text, fontSize: 22, fontWeight: '800' },
  hint: { color: ink.muted, fontSize: 13 },
  notice: { color: '#ffd59a', fontSize: 13 },
  card: { backgroundColor: ink.card, borderRadius: 14, padding: 14, gap: 4, borderWidth: 1, borderColor: ink.line },
  cardTitle: { color: ink.text, fontSize: 16, fontWeight: '700' },
});
