import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, type Href } from 'expo-router';
import { formatRatingBody } from '@/api/evaluations';
import { errorMessage } from '@/api/errors';
import { clearNotices, listNotices, type NoticeCard } from '@/api/feed';
import { AppTabBar } from '@/components/AppTabBar';
import { useLocale } from '@/i18n/LocaleContext';
import { useWorkspace } from '@/workspace/WorkspaceContext';

export default function NotificationsScreen() {
  const workspace = useWorkspace();
  const { lang, rtl } = useLocale();
  const arabic = lang === 'ar';
  const [rows, setRows] = useState<NoticeCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError('');
      listNotices()
        .then((next) => {
          if (active) setRows(next);
        })
        .catch((caught) => {
          if (active) {
            setRows([]);
            setError(errorMessage(caught, arabic ? 'تعذر تحميل الإشعارات.' : 'Could not load notifications.'));
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [arabic]),
  );

  function confirmClear() {
    if (!rows.length || clearing) return;
    Alert.alert(
      arabic ? 'مسح كل الإشعارات؟' : 'Clear all notifications?',
      arabic ? 'سيتم حذف كل الرسائل من صندوق الإشعارات.' : 'This removes every message from your inbox.',
      [
        { text: arabic ? 'إلغاء' : 'Cancel', style: 'cancel' },
        { text: arabic ? 'مسح الكل' : 'Clear all', style: 'destructive', onPress: () => void clearAll() },
      ],
    );
  }

  async function clearAll() {
    if (clearing) return;
    setClearing(true);
    setError('');
    try {
      await clearNotices();
      setRows([]);
    } catch (caught) {
      setError(errorMessage(caught, arabic ? 'تعذر مسح الإشعارات.' : 'Could not clear notifications.'));
    } finally {
      setClearing(false);
    }
  }

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.page}>
          <Pressable onPress={() => router.back()}>
            <Text style={[styles.back, { color: workspace.accent }]}>{arabic ? 'رجوع' : 'Back'}</Text>
          </Pressable>
          <View style={[styles.head, rtl && styles.reverse]}>
            <Text style={[styles.title, rtl && styles.end]}>{arabic ? 'الإشعارات' : 'Notifications'}</Text>
            {rows.length ? (
              <Pressable
                accessibilityLabel={arabic ? 'مسح الكل' : 'Clear all'}
                disabled={clearing}
                onPress={confirmClear}
                style={[styles.clear, clearing && styles.clearOff]}
              >
                <Text style={[styles.clearLabel, { color: workspace.accent }]}>
                  {clearing ? (arabic ? 'جاري المسح' : 'Clearing') : arabic ? 'مسح الكل' : 'Clear all'}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {loading ? <ActivityIndicator color={workspace.accent} /> : null}
          {!loading && !rows.length ? <Text style={styles.empty}>{arabic ? 'لا توجد إشعارات بعد.' : 'No notifications yet.'}</Text> : null}
          {rows.map((item) => {
            const evaluation = item.kind === 'SESSION_RATING';
            const title = evaluation ? (arabic ? 'تقييم جلسة' : 'Session rating') : item.title;
            const body = evaluation ? formatRatingBody(item.body, arabic) : item.body;
            return (
              <Pressable
                key={item.id}
                style={[styles.card, evaluation && styles.evaluation]}
                onPress={evaluation ? () => router.push('/screens/evaluations' as Href) : undefined}
              >
                <Text style={[styles.cardTitle, rtl && styles.end]}>{title}</Text>
                {body ? <Text style={[styles.body, rtl && styles.end]}>{body}</Text> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        <AppTabBar active={null} />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#071018' },
  flex: { flex: 1 },
  page: { padding: 16, gap: 12, paddingBottom: 28 },
  back: { fontWeight: '800', fontSize: 15 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  title: { color: '#f4f7fb', fontSize: 32, fontWeight: '800', flex: 1 },
  end: { textAlign: 'right' },
  clear: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: '#26344a', justifyContent: 'center' },
  clearOff: { opacity: 0.55 },
  clearLabel: { fontWeight: '800', fontSize: 13 },
  empty: { color: '#8e9bb0', fontSize: 15 },
  error: { color: '#ff8b8b', fontSize: 14 },
  card: { backgroundColor: '#101827', borderRadius: 16, borderWidth: 1, borderColor: '#26344a', padding: 14, gap: 6 },
  evaluation: { borderColor: '#ff2d6a' },
  cardTitle: { color: '#f4f7fb', fontSize: 16, fontWeight: '800' },
  body: { color: '#8e9bb0', fontSize: 14, lineHeight: 20 },
});
