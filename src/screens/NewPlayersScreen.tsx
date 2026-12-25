import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listBranches, type BranchOption } from '@/api/dashboard';
import { listGroups, type GroupRecord } from '@/api/directory';
import { errorMessage } from '@/api/errors';
import { listPaymentPlans, type PayPlan } from '@/api/payments';
import {
  approvePlayerIntake,
  completePlayerIntake,
  createPlayerIntake,
  listPlayerIntakes,
  PAYMENT_METHODS,
  rejectPlayerIntake,
  uploadPlayerPhoto,
  type PlayerIntake,
} from '@/api/player-intakes';
import { useAuth } from '@/auth/AuthContext';
import { AppTabBar } from '@/components/AppTabBar';
import { Field, GhostButton, ink, WhiteButton } from '@/components/DirectoryChrome';
import { DropDown } from '@/components/DropDown';
import { useLocale } from '@/i18n/LocaleContext';
import { pickPhoto } from '@/screens/files';
import { colors } from '@/theme';
import { useWorkspace } from '@/workspace/WorkspaceContext';

type IntakeTab = 'register' | 'pending' | 'ready' | 'history';

export function NewPlayersScreen() {
  const { profile } = useAuth();
  const { lang, rtl } = useLocale();
  const ar = lang === 'ar';
  const workspace = useWorkspace();
  const role = profile?.role ?? '';
  const canApprove = role === 'ADMIN' || role === 'ORGANIZATION_ADMIN' || role === 'SUPER_ADMIN';
  const t = copy(ar);

  const [tab, setTab] = useState<IntakeTab>(canApprove ? 'pending' : 'register');
  const [rows, setRows] = useState<PlayerIntake[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [plans, setPlans] = useState<PayPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [subscriptionMonths, setSubscriptionMonths] = useState('');
  const [branchId, setBranchId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [totalPaid, setTotalPaid] = useState('');
  const [notes, setNotes] = useState('');

  const [completing, setCompleting] = useState<PlayerIntake | null>(null);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [paymentPlanId, setPaymentPlanId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<(typeof PAYMENT_METHODS)[number]>('CASH');
  const [startDate, setStartDate] = useState(today());
  const [photo, setPhoto] = useState<{ uri: string; name: string; mimeType: string } | null>(null);

  const pendingRows = useMemo(() => rows.filter((row) => row.status === 'PENDING'), [rows]);
  const readyRows = useMemo(() => rows.filter((row) => row.status === 'APPROVED'), [rows]);
  const historyRows = useMemo(() => rows.filter((row) => row.status === 'COMPLETED' || row.status === 'REJECTED'), [rows]);
  const groupChoices = useMemo(
    () => groups.filter((group) => !branchId || !group.branchId || group.branchId === branchId),
    [groups, branchId],
  );
  const planChoices = useMemo(() => {
    const months = completing?.subscriptionMonths;
    const active = plans.filter((plan) => plan.active !== false);
    if (!months) return active;
    const matched = active.filter((plan) => plan.durationMonths === months);
    return matched.length ? matched : active;
  }, [plans, completing]);
  const completePlan = plans.find((plan) => plan.id === paymentPlanId);
  const remaining = Math.max(0, Number(completePlan?.amount || 0) - Number(completing?.totalPaid || 0));

  const load = useCallback(async () => {
    const org = workspace.organizationId;
    if (!org) {
      setRows([]);
      setBranches([]);
      setGroups([]);
      setPlans([]);
      setLoading(false);
      setError(t.needAcademy);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const academyId = workspace.academies[0]?.id || '';
      const [intakes, squads, branchList, planList] = await Promise.all([
        listPlayerIntakes(org),
        listGroups(org),
        listBranches(academyId, org),
        listPaymentPlans(org).catch(() => [] as PayPlan[]),
      ]);
      setRows(intakes);
      setGroups(squads);
      setBranches(branchList);
      setPlans(planList);
    } catch (caught) {
      setError(errorMessage(caught, t.loadFail));
    } finally {
      setLoading(false);
    }
  }, [t.loadFail, t.needAcademy, workspace.academies, workspace.organizationId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function saveLead() {
    if (busy) return;
    const org = workspace.organizationId;
    if (!org) {
      setError(t.needAcademy);
      return;
    }
    const months = parseMonths(subscriptionMonths);
    const paid = parsePaid(totalPaid);
    if (!fullName.trim() || !phone.trim() || months == null || !branchId || !groupId || paid == null) {
      setError(t.needFields);
      return;
    }
    if (months < 1 || months > 24) {
      setError(t.needMonths);
      return;
    }
    if (paid < 0) {
      setError(t.needPaid);
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await createPlayerIntake({
        organizationId: org,
        fullName: fullName.trim(),
        phone: phone.trim(),
        subscriptionMonths: months,
        branchId,
        groupId,
        totalPaid: paid,
        notes: notes.trim() || undefined,
      });
      setFullName('');
      setPhone('');
      setSubscriptionMonths('');
      setBranchId('');
      setGroupId('');
      setTotalPaid('');
      setNotes('');
      setTab('pending');
      setNotice(t.saved);
      await load();
    } catch (caught) {
      setError(errorMessage(caught, t.saveFail));
    } finally {
      setBusy(false);
    }
  }

  function askApprove(row: PlayerIntake) {
    Alert.alert(t.approve, t.approveConfirm.replace('{{name}}', row.fullName), [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.approve,
        onPress: () => {
          void (async () => {
            setBusy(true);
            try {
              await approvePlayerIntake(row.id);
              setTab('ready');
              setNotice(t.approved);
              await load();
            } catch (caught) {
              setError(errorMessage(caught, t.approveFail));
            } finally {
              setBusy(false);
            }
          })();
        },
      },
    ]);
  }

  function askReject(row: PlayerIntake) {
    Alert.alert(t.reject, t.rejectConfirm.replace('{{name}}', row.fullName), [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.reject,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusy(true);
            try {
              await rejectPlayerIntake(row.id);
              setNotice(t.rejected);
              await load();
            } catch (caught) {
              setError(errorMessage(caught, t.rejectFail));
            } finally {
              setBusy(false);
            }
          })();
        },
      },
    ]);
  }

  function openComplete(row: PlayerIntake) {
    setCompleting(row);
    setUsername(suggestUsername(row));
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    const months = row.subscriptionMonths;
    const matched = plans.filter((plan) => plan.durationMonths === months);
    setPaymentPlanId((matched[0] || plans[0])?.id || '');
    setPaymentMethod('CASH');
    setStartDate(today());
    setPhoto(null);
  }

  async function submitComplete() {
    if (!completing || busy) return;
    if (!username.trim() || !email.trim() || !password || !paymentPlanId) {
      setError(t.needComplete);
      return;
    }
    if (password.length < 8) {
      setError(t.minPassword);
      return;
    }
    if (password !== confirmPassword) {
      setError(t.passwordMismatch);
      return;
    }
    const plan = plans.find((item) => item.id === paymentPlanId);
    if (plan && Number(completing.totalPaid) > Number(plan.amount)) {
      setError(t.paidTooHigh);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const saved = await completePlayerIntake(completing.id, {
        username: username.trim(),
        email: email.trim(),
        password,
        paymentPlanId,
        paymentMethodName: paymentMethod,
        startDate: startDate || today(),
        attendedSessions: 0,
      });
      if (saved.playerId && photo) {
        try {
          await uploadPlayerPhoto(saved.playerId, photo);
          setNotice(t.completed);
        } catch (caught) {
          setError(errorMessage(caught, t.photoFail));
        }
      } else {
        setNotice(t.completed);
      }
      setCompleting(null);
      setTab('history');
      await load();
    } catch (caught) {
      setError(errorMessage(caught, t.completeFail));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
          <Text style={[styles.title, rtl && styles.end]}>{t.title}</Text>
          <Pressable accessibilityLabel={t.reload} style={styles.iconButton} onPress={() => void load()}>
            <Text style={styles.iconLabel}>↻</Text>
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <View style={[styles.tabs, rtl && styles.reverse]}>
          <Tab label={t.tabRegister} on={tab === 'register'} onPress={() => setTab('register')} />
          <Tab label={t.tabPending} count={pendingRows.length} on={tab === 'pending'} onPress={() => setTab('pending')} />
          <Tab label={t.tabReady} count={readyRows.length} on={tab === 'ready'} onPress={() => setTab('ready')} />
          <Tab label={t.tabHistory} on={tab === 'history'} onPress={() => setTab('history')} />
        </View>

        {loading ? <ActivityIndicator color={ink.pink} /> : null}

        {tab === 'register' ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, rtl && styles.end]}>{t.registerTitle}</Text>
            <Text style={[styles.hint, rtl && styles.end]}>{t.registerHint}</Text>
            <View style={styles.card}>
              <Field label={`${ar ? 'الاسم' : 'Full name'} *`} value={fullName} onChange={setFullName} placeholder={t.namePh} />
              <Field label={`${ar ? 'الهاتف' : 'Phone'} *`} value={phone} onChange={setPhone} placeholder={ar ? 'رقم الهاتف' : 'Phone number'} />
              <Field label={`${t.subscription} *`} value={subscriptionMonths} onChange={setSubscriptionMonths} placeholder={t.subscriptionPh} />
              <Field label={`${t.totalPaid} *`} value={totalPaid} onChange={setTotalPaid} placeholder="0" />
              <DropDown
                label={`${t.branch} *`}
                value={branchId}
                placeholder={t.select}
                options={branches.map((item) => ({ id: item.id, label: item.name }))}
                onChange={(id) => {
                  setBranchId(id);
                  if (!groups.some((group) => group.id === groupId && (!id || !group.branchId || group.branchId === id))) {
                    setGroupId('');
                  }
                }}
              />
              <DropDown
                label={`${t.group} *`}
                value={groupId}
                placeholder={t.select}
                options={groupChoices.map((item) => ({ id: item.id, label: item.name }))}
                onChange={setGroupId}
              />
              <Field label={ar ? 'ملاحظة' : 'Note'} value={notes} onChange={setNotes} placeholder={t.notePh} />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <WhiteButton label={busy ? t.saving : t.save} disabled={busy} onPress={() => void saveLead()} />
            </View>
          </View>
        ) : null}

        {tab === 'pending' ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, rtl && styles.end]}>{t.pendingTitle}</Text>
            <Text style={[styles.hint, rtl && styles.end]}>{canApprove ? t.pendingHintAdmin : t.pendingHintStaff}</Text>
            {!loading && !pendingRows.length ? <Text style={styles.empty}>{t.pendingEmpty}</Text> : null}
            {pendingRows.map((row) => (
              <IntakeCard
                key={row.id}
                row={row}
                t={t}
                extra={row.createdByName}
                extraLabel={t.registeredBy}
                rtl={rtl}
                actions={
                  canApprove ? (
                    <View style={[styles.rowActions, rtl && styles.reverse]}>
                      <ApproveButton label={t.approve} disabled={busy} onPress={() => askApprove(row)} />
                      <RejectButton label={t.reject} disabled={busy} onPress={() => askReject(row)} />
                    </View>
                  ) : (
                    <Text style={styles.status}>{t.status[row.status]}</Text>
                  )
                }
              />
            ))}
          </View>
        ) : null}

        {tab === 'ready' ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, rtl && styles.end]}>{t.readyTitle}</Text>
            <Text style={[styles.hint, rtl && styles.end]}>{t.readyHint}</Text>
            {!loading && !readyRows.length ? <Text style={styles.empty}>{t.readyEmpty}</Text> : null}
            {readyRows.map((row) => (
              <IntakeCard
                key={row.id}
                row={row}
                t={t}
                extra={row.approvedByName}
                extraLabel={t.approvedBy}
                rtl={rtl}
                actions={<ApproveButton label={t.complete} disabled={busy} onPress={() => openComplete(row)} />}
              />
            ))}
          </View>
        ) : null}

        {tab === 'history' ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, rtl && styles.end]}>{t.historyTitle}</Text>
            {!loading && !historyRows.length ? <Text style={styles.empty}>{t.historyEmpty}</Text> : null}
            {historyRows.map((row) => (
              <IntakeCard
                key={row.id}
                row={row}
                t={t}
                extra={row.rejectedReason || t.status[row.status]}
                extraLabel={t.statusLabel}
                rtl={rtl}
                actions={<Text style={[styles.status, row.status === 'REJECTED' && styles.rejected]}>{t.status[row.status]}</Text>}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={!!completing} animationType="slide" transparent onRequestClose={() => setCompleting(null)}>
        <View style={styles.modal}>
          <ScrollView style={styles.sheet} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.sectionTitle}>{t.completeTitle}</Text>
            {completing ? (
              <Text style={styles.hint}>
                {t.completeHint.replace('{{name}}', completing.fullName).replace('{{paid}}', money(completing.totalPaid))}
              </Text>
            ) : null}
            {completePlan ? (
              <Text style={styles.hint}>
                {t.remainingHint.replace('{{paid}}', money(completing?.totalPaid)).replace('{{remaining}}', money(remaining))}
              </Text>
            ) : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Field label={`${ar ? 'اسم المستخدم' : 'Username'} *`} value={username} onChange={setUsername} />
            <Field label={`${ar ? 'البريد' : 'Email'} *`} value={email} onChange={setEmail} />
            <Field label={`${ar ? 'كلمة المرور' : 'Password'} *`} value={password} onChange={setPassword} secure />
            <Field label={`${ar ? 'تأكيد كلمة المرور' : 'Confirm password'} *`} value={confirmPassword} onChange={setConfirmPassword} secure />
            <DropDown
              label={`${ar ? 'خطة الدفع' : 'Payment plan'} *`}
              value={paymentPlanId}
              placeholder={t.select}
              options={planChoices.map((plan) => ({ id: plan.id, label: `${plan.name} · ${plan.durationMonths} · ${money(plan.amount)}` }))}
              onChange={setPaymentPlanId}
            />
            <DropDown
              label={`${ar ? 'طريقة الدفع' : 'Payment method'} *`}
              value={paymentMethod}
              placeholder={t.select}
              options={PAYMENT_METHODS.map((method) => ({ id: method, label: t.pay[method] }))}
              onChange={(id) => setPaymentMethod((PAYMENT_METHODS as readonly string[]).includes(id) ? (id as typeof paymentMethod) : 'CASH')}
            />
            <Field label={ar ? 'بداية العقد' : 'Contract start'} value={startDate} onChange={setStartDate} placeholder="YYYY-MM-DD" />
            <GhostButton
              label={photo ? photo.name : ar ? 'اختيار صورة' : 'Choose photo'}
              onPress={() => {
                void pickPhoto().then((file) => {
                  if (file) setPhoto(file);
                });
              }}
            />
            <View style={styles.rowActions}>
              <ApproveButton label={t.complete} disabled={busy} onPress={() => void submitComplete()} />
              <RejectButton label={t.cancel} onPress={() => setCompleting(null)} />
            </View>
          </ScrollView>
        </View>
      </Modal>
      <AppTabBar active={null} />
    </SafeAreaView>
  );
}

function Tab({
  label,
  count,
  on,
  onPress,
}: {
  label: string;
  count?: number;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.tab} onPress={onPress}>
      <View style={styles.tabInner}>
        <Text style={[styles.tabText, on && styles.tabTextOn]} numberOfLines={1}>{label}</Text>
        {count != null ? (
          <View style={[styles.badge, on && styles.badgeOn]}>
            <Text style={[styles.badgeText, on && styles.badgeTextOn]}>{count}</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.tabLine, on && styles.tabLineOn]} />
    </Pressable>
  );
}

function IntakeCard({
  row,
  t,
  extra,
  extraLabel,
  rtl,
  actions,
}: {
  row: PlayerIntake;
  t: ReturnType<typeof copy>;
  extra: string;
  extraLabel: string;
  rtl: boolean;
  actions: ReactNode;
}) {
  const initial = (row.fullName || '?').trim().slice(0, 1).toUpperCase();
  return (
    <View style={styles.card}>
      <View style={[styles.identity, rtl && styles.reverse]}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={styles.identityCopy}>
          <Text style={styles.name} selectable>{row.fullName || '—'}</Text>
          <Text style={styles.phone} selectable>{row.phone || '—'}</Text>
        </View>
      </View>
      <DetailRow label={t.duration} value={t.months.replace('{{count}}', String(row.subscriptionMonths))} rtl={rtl} />
      <DetailRow label={t.branch} value={row.branchName || '—'} rtl={rtl} />
      <DetailRow label={t.group} value={row.groupName || '—'} rtl={rtl} />
      {extra ? <DetailRow label={extraLabel} value={extra} rtl={rtl} /> : null}
      <View style={[styles.amountRow, !rtl && styles.reverse]}>
        <Text style={styles.amount} selectable>{money(row.totalPaid)}</Text>
        <Text style={styles.amountLabel}>{t.amount}</Text>
      </View>
      {actions}
    </View>
  );
}

function DetailRow({ label, value, rtl }: { label: string; value: string; rtl: boolean }) {
  return (
    <View style={[styles.detail, !rtl && styles.reverse]}>
      <Text style={styles.detailValue} selectable>{value}</Text>
      <Text style={styles.detailLabel}>{label}</Text>
    </View>
  );
}

function ApproveButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable style={[styles.approve, disabled && styles.disabled]} disabled={disabled} onPress={onPress}>
      <Text style={styles.approveText}>{label}</Text>
    </Pressable>
  );
}

function RejectButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable style={[styles.reject, disabled && styles.disabled]} disabled={disabled} onPress={onPress}>
      <Text style={styles.rejectText}>{label}</Text>
    </Pressable>
  );
}

function money(amount: number | null | undefined): string {
  return `${Number(amount || 0).toLocaleString()} EGP`;
}

function parseMonths(value: string): number | null {
  const raw = value.trim();
  if (!raw) return null;
  const months = Number(raw);
  if (!Number.isInteger(months)) return null;
  return months;
}

function parsePaid(value: string): number | null {
  if (!value.trim()) return null;
  const paid = Number(value);
  return Number.isFinite(paid) ? paid : null;
}

function suggestUsername(row: PlayerIntake): string {
  const digits = (row.phone || '').replace(/\D/g, '');
  if (digits.length >= 3) return `p${digits.slice(-10)}`;
  return (row.fullName || 'player').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 24) || 'player';
}

function today(): string {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function copy(ar: boolean) {
  return ar
    ? {
        title: 'لاعبون جدد',
        hintAdmin: 'سجّل لاعباً جاء من وسائل التواصل، ثم وافق عليه حتى يكمل الإداري الحساب.',
        hintStaff: 'سجّل لاعباً جاء من وسائل التواصل. بعد موافقة مدير الأكاديمية أكمل خطة الدفع والصورة وتسجيل الدخول هنا.',
        needAcademy: 'اختر أكاديمية أولاً.',
        needFields: 'أدخل الاسم والهاتف والاشتراك والفرع والمجموعة وإجمالي المدفوع.',
        needPaid: 'إجمالي المدفوع لا يمكن أن يكون سالباً.',
        needMonths: 'أدخل الاشتراك بعدد أشهر صحيح من 1 إلى 24.',
        saving: 'جارٍ الحفظ…',
        needComplete: 'أدخل اسم المستخدم والبريد وكلمة المرور وخطة الدفع.',
        paidTooHigh: 'إجمالي المدفوع لا يمكن أن يتجاوز سعر الخطة المختارة.',
        saved: 'تم حفظ اللاعب. يجب أن يوافق مدير الأكاديمية قبل إكمال التسجيل.',
        saveFail: 'تعذر حفظ اللاعب الجديد.',
        loadFail: 'تعذر تحميل اللاعبين الجدد.',
        approved: 'تمت الموافقة. يمكن للإداري الآن إكمال التسجيل.',
        approveFail: 'تعذر الموافقة على هذا اللاعب.',
        rejected: 'تم رفض تسجيل اللاعب.',
        rejectFail: 'تعذر رفض هذا اللاعب.',
        completed: 'اكتمل تسجيل اللاعب.',
        completeFail: 'تعذر إكمال تسجيل هذا اللاعب.',
        photoFail: 'تم إنشاء اللاعب، لكن تعذر حفظ الصورة.',
        approve: 'موافقة',
        reject: 'رفض',
        complete: 'إكمال',
        approveConfirm: 'الموافقة على {{name}} حتى يكمل الإداري التسجيل؟',
        rejectConfirm: 'رفض {{name}}؟',
        tabRegister: 'تسجيل',
        tabPending: 'بانتظار الموافقة',
        tabReady: 'جاهز للإكمال',
        tabHistory: 'السجل',
        registerTitle: 'تسجيل من وسائل التواصل',
        registerHint: 'سجّل البيانات الآن. تُضاف خطة الدفع والصورة بعد موافقة مدير الأكاديمية.',
        pendingTitle: 'بانتظار موافقة الأكاديمية',
        pendingHintAdmin: 'وافق على اللاعب قبل أن يظهر للإداري لإكمال التسجيل.',
        pendingHintStaff: 'هؤلاء اللاعبون بانتظار موافقة مدير الأكاديمية.',
        pendingEmpty: 'لا يوجد لاعبون بانتظار الموافقة.',
        readyTitle: 'لاعبون جدد للإكمال',
        readyHint: 'أضف خطة الدفع والصورة وتسجيل الدخول لإدراج اللاعب في القائمة.',
        readyEmpty: 'لا يوجد لاعبون موافق عليهم بانتظار الإكمال.',
        historyTitle: 'مكتمل ومرفوض',
        historyEmpty: 'لا يوجد لاعبون مكتملون أو مرفوضون بعد.',
        completeTitle: 'إكمال تسجيل اللاعب',
        completeHint: '{{name}} دفع مسبقاً {{paid}}. اختر خطة الدفع وأضف صورة.',
        remainingHint: 'المدفوع {{paid}}. المتبقي {{remaining}}.',
        subscription: 'الاشتراك',
        subscriptionPh: 'عدد الأشهر',
        months: '{{count}} شهر',
        duration: 'مدة الاشتراك',
        totalPaid: 'إجمالي المدفوع',
        amount: 'المبلغ',
        branch: 'الفرع',
        group: 'المجموعة',
        registeredBy: 'سجّله',
        approvedBy: 'وافق عليه',
        namePh: 'اسم اللاعب بالكامل',
        notePh: 'مصدر التواصل أو أي ملاحظة',
        statusLabel: 'الحالة',
        select: 'اختر',
        save: 'حفظ',
        cancel: 'إلغاء',
        reload: 'تحديث',
        minPassword: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل',
        passwordMismatch: 'كلمتا المرور غير متطابقتين',
        status: { PENDING: 'بانتظار', APPROVED: 'موافق عليه', REJECTED: 'مرفوض', COMPLETED: 'مكتمل' },
        pay: { CASH: 'نقداً', BANK_TRANSFER: 'تحويل بنكي', INSTAPAY: 'إنستاباي' },
      }
    : {
        title: 'New players',
        hintAdmin: 'Register a player who came from social media, then approve the lead so administrative staff can finish the account.',
        hintStaff: 'Register a player who came from social media. After the academy admin approves, complete the payment plan, photo, and login here.',
        needAcademy: 'Choose an academy first.',
        needFields: 'Enter the name, phone, subscription, branch, group, and total paid.',
        needPaid: 'Total paid cannot be negative.',
        needMonths: 'Enter the subscription as a whole number of months, from 1 to 24.',
        saving: 'Saving…',
        needComplete: 'Enter the username, email, password, and payment plan.',
        paidTooHigh: 'Total paid cannot be more than the selected plan amount.',
        saved: 'Player saved. The academy admin must approve this lead before it can be completed.',
        saveFail: 'Could not save the new player.',
        loadFail: 'Could not load new players.',
        approved: 'Player approved. Administrative staff can now complete registration.',
        approveFail: 'Could not approve this player.',
        rejected: 'Player registration rejected.',
        rejectFail: 'Could not reject this player.',
        completed: 'Player registration completed.',
        completeFail: 'Could not complete this player.',
        photoFail: 'Player was created, but the photo could not be saved.',
        approve: 'Approve',
        reject: 'Reject',
        complete: 'Complete',
        approveConfirm: 'Approve {{name}} so administrative staff can finish registration?',
        rejectConfirm: 'Reject {{name}}?',
        tabRegister: 'Register',
        tabPending: 'Waiting for approval',
        tabReady: 'Ready to complete',
        tabHistory: 'History',
        registerTitle: 'Register from social media',
        registerHint: 'Capture the lead now. Payment plan and photo are added after the academy admin approves.',
        pendingTitle: 'Waiting for academy approval',
        pendingHintAdmin: 'Approve a player before they appear for administrative staff to complete.',
        pendingHintStaff: 'These players are waiting for the academy admin to approve them.',
        pendingEmpty: 'No players waiting for approval.',
        readyTitle: 'New players to complete',
        readyHint: 'Add the payment plan, photo, and login to put the player on the roster.',
        readyEmpty: 'No approved players waiting to be completed.',
        historyTitle: 'Completed and rejected',
        historyEmpty: 'No completed or rejected players yet.',
        completeTitle: 'Complete player registration',
        completeHint: '{{name}} already paid {{paid}}. Choose the payment plan and add a photo.',
        remainingHint: 'Paid {{paid}}. Remaining {{remaining}}.',
        subscription: 'Subscription',
        subscriptionPh: 'Number of months',
        months: '{{count}} month(s)',
        duration: 'Subscription period',
        totalPaid: 'Total paid',
        amount: 'Amount',
        branch: 'Branch',
        group: 'Group',
        registeredBy: 'Registered by',
        approvedBy: 'Approved by',
        namePh: 'Player full name',
        notePh: 'Where they came from, or any note',
        statusLabel: 'Status',
        select: 'Select',
        save: 'Save',
        cancel: 'Cancel',
        reload: 'Reload',
        minPassword: 'Password must be at least 8 characters',
        passwordMismatch: 'Passwords do not match',
        status: { PENDING: 'Waiting', APPROVED: 'Approved', REJECTED: 'Rejected', COMPLETED: 'Completed' },
        pay: { CASH: 'Cash', BANK_TRANSFER: 'Bank transfer', INSTAPAY: 'InstaPay' },
      };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b0b0b' },
  content: { padding: 16, gap: 14, paddingBottom: 120 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1a1a1a', alignItems: 'center', justifyContent: 'center' },
  iconLabel: { color: ink.text, fontSize: 22, fontWeight: '700', marginTop: -2 },
  title: { color: '#d7d7d7', fontSize: 16, fontWeight: '700', flex: 1, textAlign: 'center' },
  hint: { color: '#8d8d8d', fontSize: 13, lineHeight: 18 },
  end: { textAlign: 'right' },
  reverse: { flexDirection: 'row-reverse' },
  error: { color: colors.danger, fontSize: 13 },
  notice: { color: colors.greenBright, fontSize: 13 },
  tabs: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  tab: { minHeight: 42, alignItems: 'center', justifyContent: 'flex-end', gap: 6, paddingHorizontal: 2 },
  tabInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  tabText: { color: '#8a8a8a', fontSize: 11, fontWeight: '700' },
  tabTextOn: { color: ink.pink },
  tabLine: { height: 2, alignSelf: 'stretch', backgroundColor: 'transparent' },
  tabLineOn: { backgroundColor: ink.pink },
  badge: { minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: '#2a2a2a', alignItems: 'center', justifyContent: 'center' },
  badgeOn: { backgroundColor: ink.pink },
  badgeText: { color: '#cfcfcf', fontSize: 9, fontWeight: '800' },
  badgeTextOn: { color: ink.white },
  section: { gap: 10 },
  sectionTitle: { color: ink.white, fontSize: 22, fontWeight: '800' },
  card: { backgroundColor: '#161616', borderRadius: 18, padding: 14, gap: 10 },
  empty: { color: '#8d8d8d', paddingVertical: 12 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  identityCopy: { flex: 1, gap: 2 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#4a1830', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: ink.pink, fontSize: 18, fontWeight: '800' },
  name: { color: ink.white, fontSize: 18, fontWeight: '800' },
  phone: { color: '#9a9a9a', fontSize: 13 },
  detail: { minHeight: 44, borderRadius: 12, backgroundColor: '#101010', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  detailValue: { color: ink.white, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  detailLabel: { color: '#9a9a9a', fontSize: 13 },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, paddingVertical: 6 },
  amount: { color: ink.white, fontSize: 22, fontWeight: '800' },
  amountLabel: { color: '#9a9a9a', fontSize: 14 },
  status: { color: colors.goldInk, fontWeight: '800', fontSize: 13 },
  rejected: { color: colors.danger },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  approve: { flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: ink.white, alignItems: 'center', justifyContent: 'center' },
  approveText: { color: '#111111', fontWeight: '800', fontSize: 15 },
  reject: { minWidth: 92, minHeight: 48, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: '#3a3a3a', backgroundColor: '#1c1c1c', alignItems: 'center', justifyContent: 'center' },
  rejectText: { color: ink.pink, fontWeight: '800', fontSize: 14 },
  disabled: { opacity: 0.45 },
  modal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#161616', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, maxHeight: '90%' },
});
