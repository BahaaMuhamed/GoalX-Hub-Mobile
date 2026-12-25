import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { errorMessage } from '@/api/errors';
import {
  isLowRating,
  issueLabel,
  listRateableSessions,
  loadSessionSurvey,
  staffRoleLabel,
  starLabel,
  submitSurvey,
  type EvaluationIssue,
  type RateableSession,
  type SessionSurvey,
  type SurveyTarget,
} from '@/api/evaluations';
import { DropDown } from '@/components/DropDown';
import { ink } from '@/components/DirectoryChrome';
import { useLocale } from '@/i18n/LocaleContext';

const ISSUES: EvaluationIssue[] = ['ORGANIZATION', 'COMMUNICATION', 'SCHEDULE', 'OTHER'];
const PINK = '#ff2d6a';
const GOLD = '#d4af37';

export function SessionEvaluationScreen() {
  const params = useLocalSearchParams<{ sessionId?: string }>();
  const { lang, rtl } = useLocale();
  const arabic = lang === 'ar';
  const [sessions, setSessions] = useState<RateableSession[]>([]);
  const [sessionId, setSessionId] = useState(typeof params.sessionId === 'string' ? params.sessionId : '');
  const [survey, setSurvey] = useState<SessionSurvey | null>(null);
  const [staffUserId, setStaffUserId] = useState('');
  const [stars, setStars] = useState(0);
  const [issue, setIssue] = useState<EvaluationIssue | ''>('');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [surveyLoading, setSurveyLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [sent, setSent] = useState(false);

  const copy = arabic
    ? {
        kicker: 'تقييم الجلسة',
        title: 'قيّم تجربتك',
        hint: 'رأيك يساعدنا على تحسين التدريب. اختر من تريد تقييمه ثم اختر عدد النجوم.',
        who: 'من تريد تقييمه؟',
        admin: 'الإدارة',
        coach: 'المدرب',
        session: 'الجلسة',
        optional: 'تعليق (اختياري)',
        required: 'التعليق (مطلوب)',
        note: 'اكتب ملاحظاتك هنا',
        explain: 'اشرح ما حدث',
        warning: 'نأسف لأن التجربة لم تكن جيدة. من فضلك اكتب سبب التقييم المنخفض حتى نتمكن من معالجته.',
        problem: 'ما المشكلة؟',
        commentRequired: 'التعليق مطلوب عند التقييم المنخفض',
        send: 'إرسال التقييم',
        needTarget: 'اختر الإدارة أو المدرب',
        needStars: 'اختر عدد النجوم',
        needIssue: 'اختر سبب التقييم',
        sentTitle: 'وصل تقييمك',
        sentBody: 'أُرسلت الرسالة إلى إدارة الأكاديمية وستظهر لها كإشعار.',
        back: 'رجوع',
        empty: 'لا توجد جلسات حضرتها لتقييمها بعد.',
        attend: 'يمكنك تقييم هذه الحصة بعد تسجيل الحضور.',
        closed: 'لا يمكن تقييم هذه الحصة.',
        noStaff: 'لا يوجد مدرب أو إداري مرتبط بهذه الحصة.',
        of: 'من',
      }
    : {
        kicker: 'Session evaluation',
        title: 'Rate your experience',
        hint: 'Your opinion helps us improve training. Choose who to rate, then choose the stars.',
        who: 'Who do you want to rate?',
        admin: 'Administration',
        coach: 'Coach',
        session: 'Session',
        optional: 'Comment (optional)',
        required: 'Comment (required)',
        note: 'Write your notes here',
        explain: 'Explain what happened',
        warning: 'Sorry the experience was not a good one. Please write why the rating is low so we can fix it.',
        problem: 'What went wrong?',
        commentRequired: 'A comment is required for a low rating',
        send: 'Send evaluation',
        needTarget: 'Choose the administration or the coach',
        needStars: 'Choose a star rating',
        needIssue: 'Choose what went wrong',
        sentTitle: 'Your rating was sent',
        sentBody: 'The academy admin receives this message as a notification.',
        back: 'Back',
        empty: 'There are no attended sessions to rate yet.',
        attend: 'You can rate this training after your attendance is recorded.',
        closed: 'This training cannot be rated.',
        noStaff: 'No coach or administrative staff is assigned to this training.',
        of: 'of',
      };

  const load = useCallback(async () => {
    setLoading(true);
    setNotice('');
    try {
      const rows = await listRateableSessions();
      setSessions(rows);
      const requested = typeof params.sessionId === 'string' ? params.sessionId : '';
      const initial = requested || rows[0]?.sessionId || '';
      setSessionId((current) => current || initial);
    } catch (error) {
      setNotice(errorMessage(error, arabic ? 'تعذر تحميل الجلسات' : 'Could not load sessions'));
    } finally {
      setLoading(false);
    }
  }, [arabic, params.sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!sessionId) {
      setSurvey(null);
      return;
    }
    let active = true;
    setSurvey(null);
    setStaffUserId('');
    setStars(0);
    setIssue('');
    setComment('');
    setSurveyLoading(true);
    loadSessionSurvey(sessionId)
      .then((next) => {
        if (active) setSurvey(next);
      })
      .catch((error) => {
        if (active) setNotice(errorMessage(error, arabic ? 'تعذر فتح التقييم' : 'Could not open the rating'));
      })
      .finally(() => {
        if (active) setSurveyLoading(false);
      });
    return () => {
      active = false;
    };
  }, [arabic, sessionId]);

  const low = isLowRating(stars);
  const selected = sessions.find((item) => item.sessionId === sessionId);
  const sessionLabel = selected ? [selected.sessionDate, selected.groupName, selected.branchName].filter(Boolean).join(' · ') : '';
  const blocked = survey ? !survey.canSubmit : false;

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }

  function choose(person: SurveyTarget) {
    setStaffUserId(person.staffUserId);
    setStars(person.stars ?? 0);
    setIssue(person.issue ?? '');
    setComment(person.note);
    setNotice('');
  }

  async function send() {
    setNotice('');
    if (!sessionId || !survey?.canSubmit) {
      setNotice(survey && !survey.attended ? copy.attend : copy.closed);
      return;
    }
    if (!staffUserId) {
      setNotice(copy.needTarget);
      return;
    }
    if (!stars) {
      setNotice(copy.needStars);
      return;
    }
    if (low && !issue) {
      setNotice(copy.needIssue);
      return;
    }
    if (low && !comment.trim()) {
      setNotice(copy.commentRequired);
      return;
    }
    setBusy(true);
    try {
      await submitSurvey(sessionId, {
        staffUserId,
        stars,
        note: comment.trim(),
        issue: low && issue ? issue : null,
      });
      setSent(true);
    } catch (error) {
      setNotice(errorMessage(error, arabic ? 'تعذر إرسال التقييم' : 'Could not send the evaluation'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityLabel={copy.back} style={[styles.back, rtl && styles.backEnd]} onPress={goBack}>
            <Text style={styles.backIcon}>{rtl ? '›' : '‹'}</Text>
          </Pressable>
          <Text style={[styles.kicker, rtl && styles.end]}>{copy.kicker}</Text>
          {sent ? (
            <View style={styles.sent}>
              <Text style={[styles.title, rtl && styles.end]}>{copy.sentTitle}</Text>
              <Text style={[styles.hint, rtl && styles.end]}>{copy.sentBody}</Text>
              <Pressable style={styles.send} onPress={goBack}>
                <Text style={styles.sendLabel}>{copy.back}</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={[styles.title, rtl && styles.end]}>{copy.title}</Text>
              <Text style={[styles.hint, rtl && styles.end]}>{copy.hint}</Text>
              {loading || surveyLoading ? <ActivityIndicator color={PINK} /> : null}
              {!loading && !sessions.length && !sessionId ? <Text style={[styles.hint, rtl && styles.end]}>{copy.empty}</Text> : null}
              {blocked ? <Text style={[styles.alert, rtl && styles.end]}>{survey?.attended ? copy.closed : copy.attend}</Text> : null}
              {sessions.length > 1 ? (
                <DropDown
                  label={copy.session}
                  value={sessionId}
                  placeholder={copy.session}
                  options={sessions.map((item) => ({
                    id: item.sessionId,
                    label: [item.sessionDate, item.groupName || item.branchName].filter(Boolean).join(' · '),
                  }))}
                  onChange={setSessionId}
                />
              ) : sessionLabel ? (
                <Text style={[styles.sessionLine, rtl && styles.end]}>{sessionLabel}</Text>
              ) : null}
              <Text style={[styles.question, rtl && styles.end]}>{copy.who}</Text>
              {survey && !survey.targets.length ? <Text style={[styles.hint, rtl && styles.end]}>{copy.noStaff}</Text> : null}
              <View style={[styles.targets, rtl && styles.reverse]}>
                {(survey?.targets ?? []).map((person) => (
                  <TargetCard
                    key={person.staffUserId}
                    title={staffRoleLabel(person.staffRole, arabic)}
                    subtitle={person.staffName || person.branchName}
                    selected={staffUserId === person.staffUserId}
                    letter={person.staffRole === 'COACH' ? initial(person.staffName) : ''}
                    onPress={() => choose(person)}
                  />
                ))}
              </View>
              <View style={[styles.stars, rtl && styles.reverse]}>
                {[1, 2, 3, 4, 5].map((value) => {
                  const on = value <= stars;
                  return (
                    <Pressable key={value} accessibilityLabel={`${value}`} onPress={() => setStars(value)} hitSlop={6}>
                      <Text style={[styles.star, { color: on ? GOLD : '#3e4844' }]}>★</Text>
                    </Pressable>
                  );
                })}
              </View>
              {stars ? (
                <View style={styles.starCopy}>
                  <Text style={styles.starWord}>{starLabel(stars, arabic)}</Text>
                  <Text style={styles.starCount}>
                    {stars} {copy.of} 5
                  </Text>
                </View>
              ) : null}
              {low ? (
                <>
                  <View style={styles.warning}>
                    <Text style={[styles.warningText, rtl && styles.end]}>{copy.warning}</Text>
                  </View>
                  <Text style={[styles.question, rtl && styles.end]}>{copy.problem}</Text>
                  <View style={[styles.chips, rtl && styles.reverse]}>
                    {ISSUES.map((item) => {
                      const on = issue === item;
                      return (
                        <Pressable key={item} style={[styles.chip, on && styles.chipOn]} onPress={() => setIssue(item)}>
                          <Text style={[styles.chipLabel, on && styles.chipLabelOn]}>{issueLabel(item, arabic)}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}
              {stars ? (
                <View style={styles.field}>
                  <Text style={[styles.fieldLabel, rtl && styles.end]}>{low ? copy.required : copy.optional}</Text>
                  <TextInput
                    value={comment}
                    onChangeText={setComment}
                    placeholder={low ? copy.explain : copy.note}
                    placeholderTextColor="#6d7872"
                    multiline
                    textAlign={rtl ? 'right' : 'left'}
                    style={[styles.input, low && !!issue && !comment.trim() && styles.inputAlert]}
                  />
                  {low && !!issue && !comment.trim() ? (
                    <Text style={[styles.alert, rtl && styles.end]}>{copy.commentRequired}</Text>
                  ) : null}
                </View>
              ) : null}
              {notice ? <Text style={[styles.alert, rtl && styles.end]}>{notice}</Text> : null}
              <Pressable
                style={[styles.send, (busy || blocked || surveyLoading || !survey) && styles.disabled]}
                disabled={busy || blocked || surveyLoading || !survey}
                onPress={() => void send()}
              >
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.sendLabel}>{copy.send}</Text>}
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function TargetCard({
  title,
  subtitle,
  selected,
  letter,
  onPress,
}: {
  title: string;
  subtitle: string;
  selected: boolean;
  letter: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={[styles.card, selected && styles.cardOn]} onPress={onPress}>
      {letter ? (
        <View style={[styles.avatar, selected && styles.avatarOn]}>
          <Text style={styles.avatarLetter}>{letter}</Text>
        </View>
      ) : (
        <View style={styles.avatar}>
          <PersonMark />
        </View>
      )}
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardSub} numberOfLines={1}>
        {subtitle}
      </Text>
    </Pressable>
  );
}

function PersonMark() {
  return (
    <View style={styles.person}>
      <View style={styles.head} />
      <View style={styles.shoulders} />
    </View>
  );
}

function initial(name: string): string {
  const letter = name.trim().charAt(0);
  return letter ? letter.toUpperCase() : '•';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#071018' },
  flex: { flex: 1 },
  content: { padding: 20, gap: 14, paddingBottom: 32 },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#101827',
  },
  backEnd: { alignSelf: 'flex-end' },
  backIcon: { color: ink.text, fontSize: 22, fontWeight: '700', marginTop: -2 },
  kicker: { color: '#8e9bb0', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  title: { color: '#f4f7fb', fontSize: 28, fontWeight: '800' },
  hint: { color: '#8e9bb0', fontSize: 14, lineHeight: 22 },
  end: { textAlign: 'right' },
  sessionLine: { color: '#8e9bb0', fontSize: 13, fontWeight: '700' },
  question: { color: '#f4f7fb', fontSize: 15, fontWeight: '800', marginTop: 4 },
  targets: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  card: {
    flexGrow: 1,
    flexBasis: '46%',
    minHeight: 132,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#26344a',
    backgroundColor: '#101827',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    gap: 6,
  },
  cardOn: { borderColor: PINK },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#182235',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarOn: { backgroundColor: PINK },
  avatarLetter: { color: '#fff', fontSize: 22, fontWeight: '800' },
  person: { width: 28, height: 28, alignItems: 'center', justifyContent: 'flex-end' },
  head: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#8d968f', marginBottom: 2 },
  shoulders: { width: 22, height: 10, borderTopLeftRadius: 11, borderTopRightRadius: 11, backgroundColor: '#8d968f' },
  cardTitle: { color: '#f4f7fb', fontSize: 16, fontWeight: '800' },
  cardSub: { color: '#8e9bb0', fontSize: 12 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 6 },
  star: { fontSize: 34, lineHeight: 40 },
  starCopy: { alignItems: 'center', gap: 2 },
  starWord: { color: GOLD, fontSize: 16, fontWeight: '800' },
  starCount: { color: '#8e9bb0', fontSize: 12 },
  warning: { borderWidth: 1, borderColor: PINK, borderRadius: 14, padding: 12, backgroundColor: 'rgba(255,45,106,0.08)' },
  warningText: { color: '#ffd0dc', fontSize: 13, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2a3548',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#101827',
  },
  chipOn: { backgroundColor: PINK, borderColor: PINK },
  chipLabel: { color: '#8e9bb0', fontSize: 13, fontWeight: '700' },
  chipLabelOn: { color: '#fff' },
  field: { gap: 8 },
  fieldLabel: { color: '#f4f7fb', fontSize: 13, fontWeight: '700' },
  input: {
    minHeight: 110,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#26344a',
    backgroundColor: '#182235',
    color: ink.text,
    padding: 14,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  inputAlert: { borderColor: PINK },
  alert: { color: '#ff5d86', fontSize: 12, fontWeight: '700' },
  send: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: PINK,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  sendLabel: { color: '#fff', fontSize: 17, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  sent: { gap: 12, paddingTop: 12 },
});
