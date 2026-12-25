import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  isAcademyAdmin,
  isLowRating,
  issueLabel,
  listAcademyRatings,
  staffRoleLabel,
  starLabel,
  type AcademyRating,
} from '@/api/evaluations';
import { errorMessage } from '@/api/errors';
import { useAuth } from '@/auth/AuthContext';
import { AppTabBar } from '@/components/AppTabBar';
import { ink } from '@/components/DirectoryChrome';
import { useLocale } from '@/i18n/LocaleContext';

const PINK = '#ff2d6a';
const GOLD = '#d4af37';

type Filter = 'all' | 'low' | 'COACH' | 'ADMINISTRATIVE';

export function EvaluationsScreen() {
  const { lang, rtl } = useLocale();
  const arabic = lang === 'ar';
  const { profile } = useAuth();
  const allowed = isAcademyAdmin(profile?.role ?? '');
  const [rows, setRows] = useState<AcademyRating[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState('');

  const copy = arabic
    ? {
        title: 'تقييمات الجلسات',
        hint: 'تصل رسالة اللاعب هنا وكإشعار عندما يرسل تقييم الإدارة أو المدرب.',
        all: 'الكل',
        low: 'منخفض',
        admin: 'الإدارة',
        coach: 'المدرب',
        empty: 'لا توجد تقييمات بعد.',
        locked: 'هذه الصفحة لإدارة الأكاديمية.',
        back: 'رجوع',
        issue: 'المشكلة',
        comment: 'التعليق',
      }
    : {
        title: 'Session evaluations',
        hint: 'A player message lands here, and in Notifications, when they rate the administration or the coach.',
        all: 'All',
        low: 'Low',
        admin: 'Administration',
        coach: 'Coach',
        empty: 'No evaluations yet.',
        locked: 'This page is for the academy admin.',
        back: 'Back',
        issue: 'Issue',
        comment: 'Comment',
      };

  const load = useCallback(
    async (pull = false) => {
      if (!allowed) {
        setLoading(false);
        return;
      }
      if (pull) setRefreshing(true);
      else setLoading(true);
      setNotice('');
      try {
        setRows(await listAcademyRatings());
      } catch (error) {
        setNotice(errorMessage(error, arabic ? 'تعذر تحميل التقييمات' : 'Could not load evaluations'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [allowed, arabic],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const shown = rows.filter((row) => {
    if (filter === 'low') return isLowRating(row.stars);
    if (filter === 'all') return true;
    return row.staffRole === filter;
  });
  const average = rows.length ? (rows.reduce((sum, row) => sum + row.stars, 0) / rows.length).toFixed(1) : '—';
  const lowCount = rows.filter((row) => isLowRating(row.stars)).length;

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={PINK} />}
      >
        <Pressable accessibilityLabel={copy.back} style={styles.back} onPress={goBack}>
          <Text style={styles.backIcon}>{rtl ? '›' : '‹'}</Text>
        </Pressable>
        <Text style={[styles.title, rtl && styles.end]}>{copy.title}</Text>
        <Text style={[styles.hint, rtl && styles.end]}>{allowed ? copy.hint : copy.locked}</Text>
        {allowed ? (
          <>
            <View style={[styles.stats, rtl && styles.reverse]}>
              <Stat label={copy.all} value={String(rows.length)} />
              <Stat label="★" value={average} />
              <Stat label={copy.low} value={String(lowCount)} alert />
            </View>
            <View style={[styles.filters, rtl && styles.reverse]}>
              {(['all', 'ADMINISTRATIVE', 'COACH', 'low'] as const).map((item) => {
                const on = filter === item;
                const label = item === 'all' ? copy.all : item === 'low' ? copy.low : item === 'COACH' ? copy.coach : copy.admin;
                return (
                  <Pressable key={item} style={[styles.filter, on && styles.filterOn]} onPress={() => setFilter(item)}>
                    <Text style={[styles.filterLabel, on && styles.filterLabelOn]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            {loading ? <ActivityIndicator color={PINK} /> : null}
            {!loading && !shown.length ? <Text style={[styles.hint, rtl && styles.end]}>{copy.empty}</Text> : null}
            {shown.map((row) => {
              const open = openId === row.id;
              return (
                <Pressable key={row.id} style={styles.card} onPress={() => setOpenId(open ? '' : row.id)}>
                  <View style={[styles.cardTop, rtl && styles.reverse]}>
                    <View style={styles.cardCopy}>
                      <Text style={[styles.name, rtl && styles.end]}>{row.playerName}</Text>
                      <Text style={[styles.meta, rtl && styles.end]}>
                        {staffRoleLabel(row.staffRole, arabic)} · {row.staffName}
                      </Text>
                    </View>
                    <Text style={styles.score}>{row.stars}/5</Text>
                  </View>
                  <Text style={[styles.word, rtl && styles.end]}>{starLabel(row.stars, arabic)}</Text>
                  <Text style={[styles.meta, rtl && styles.end]}>
                    {[row.trainingDate, row.groupName, row.branchName].filter(Boolean).join(' · ')}
                  </Text>
                  {row.issue ? (
                    <Text style={[styles.issue, rtl && styles.issueEnd]}>
                      {copy.issue}: {issueLabel(row.issue, arabic)}
                    </Text>
                  ) : null}
                  {open && row.note ? <Text style={[styles.comment, rtl && styles.end]}>{row.note}</Text> : null}
                  {!open && row.note ? (
                    <Text style={[styles.meta, rtl && styles.end]} numberOfLines={2}>
                      {row.note}
                    </Text>
                  ) : null}
                  <Text style={[styles.time, rtl && styles.end]}>{formatWhen(row.createdAt, arabic)}</Text>
                </Pressable>
              );
            })}
          </>
        ) : null}
      </ScrollView>
      <AppTabBar active={null} />
    </SafeAreaView>
  );
}

function Stat({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.meta}>{label}</Text>
      <Text style={[styles.statValue, alert && { color: PINK }]}>{value}</Text>
    </View>
  );
}

function formatWhen(value: string, arabic: boolean): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(arabic ? 'ar-EG' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ink.bg },
  content: { padding: 16, gap: 12, paddingBottom: 28 },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#182235',
  },
  backIcon: { color: ink.text, fontSize: 22, fontWeight: '700', marginTop: -2 },
  title: { color: ink.text, fontSize: 28, fontWeight: '800' },
  hint: { color: ink.muted, fontSize: 14, lineHeight: 20 },
  end: { textAlign: 'right' },
  stats: { flexDirection: 'row', gap: 8 },
  reverse: { flexDirection: 'row-reverse' },
  stat: { flex: 1, backgroundColor: ink.card, borderRadius: 14, borderWidth: 1, borderColor: ink.line, padding: 12, gap: 4 },
  statValue: { color: ink.text, fontSize: 22, fontWeight: '800' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filter: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ink.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterOn: { backgroundColor: PINK, borderColor: PINK },
  filterLabel: { color: ink.muted, fontSize: 13, fontWeight: '800' },
  filterLabelOn: { color: '#fff' },
  notice: { color: '#ffd1dc', fontSize: 13 },
  card: { backgroundColor: ink.card, borderRadius: 16, borderWidth: 1, borderColor: ink.line, padding: 14, gap: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardCopy: { flex: 1, gap: 2 },
  name: { color: ink.text, fontSize: 16, fontWeight: '800' },
  meta: { color: ink.muted, fontSize: 13 },
  score: { color: GOLD, fontSize: 18, fontWeight: '800' },
  word: { color: GOLD, fontSize: 13, fontWeight: '800' },
  issue: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    color: '#ffd0dc',
    backgroundColor: 'rgba(255,45,106,0.16)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 12,
    fontWeight: '800',
  },
  issueEnd: { alignSelf: 'flex-end' },
  comment: { color: ink.text, fontSize: 14, lineHeight: 20 },
  time: { color: '#6f7b76', fontSize: 12 },
});
