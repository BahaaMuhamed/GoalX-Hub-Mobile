import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, type Href } from 'expo-router';
import { formatRatingBody } from '@/api/evaluations';
import { listNotices, type NoticeCard } from '@/api/feed';
import { AppTabBar } from '@/components/AppTabBar';
import { useLocale } from '@/i18n/LocaleContext';
import { useWorkspace } from '@/workspace/WorkspaceContext';

export default function NotificationsScreen() {
  const workspace = useWorkspace();
  const { lang, rtl } = useLocale();
  const arabic = lang === 'ar';
  const [rows, setRows] = useState<NoticeCard[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      listNotices()
        .then((next) => {
          if (active) setRows(next);
        })
        .catch(() => {
          if (active) setRows([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.page}>
          <Pressable onPress={() => router.back()}>
            <Text style={[styles.back, { color: workspace.accent }]}>{arabic ? 'رجوع' : 'Back'}</Text>
          </Pressable>
          <Text style={[styles.title, rtl && styles.end]}>{arabic ? 'الإشعارات' : 'Notifications'}</Text>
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
  screen: { flex: 1, backgroundColor: '#101413' },
  flex: { flex: 1 },
  page: { padding: 16, gap: 12, paddingBottom: 28 },
  back: { fontWeight: '800', fontSize: 15 },
  title: { color: '#f4f7fb', fontSize: 32, fontWeight: '800' },
  end: { textAlign: 'right' },
  empty: { color: '#8e9bb0', fontSize: 15 },
  card: { backgroundColor: '#182235', borderRadius: 16, borderWidth: 1, borderColor: '#26344a', padding: 14, gap: 6 },
  evaluation: { borderColor: '#ff2d6a' },
  cardTitle: { color: '#f4f7fb', fontSize: 16, fontWeight: '800' },
  body: { color: '#8e9bb0', fontSize: 14, lineHeight: 20 },
});
