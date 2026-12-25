import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listBranches, loadDashboard, type BranchOption, type DashPlayer, type DashSnapshot } from '@/api/dashboard';
import { listAdvertisements, listNotices, type AdCard } from '@/api/feed';
import { useAuth } from '@/auth/AuthContext';
import { AdBanner } from '@/components/AdBanner';
import { AppTabBar } from '@/components/AppTabBar';
import { ModuleTree } from '@/components/ModuleTree';
import { BrandMark } from '@/components/BrandMark';
import { colors, onColor, shadows, spacing } from '@/theme';
import { useWorkspace } from '@/workspace/WorkspaceContext';
import { GROUP_LABEL, screensFor, type ScreenGroup } from '@/workspace/navigation';

const empty: DashSnapshot = { players: [], today: [], upcoming: [], catalogCount: 0 };

const MODULE_TONE: Record<ScreenGroup, { color: string; tint: string }> = {
  main: { color: '#25c879', tint: '#14392c' },
  manage: { color: '#c4b5fd', tint: '#2a2140' },
  finance: { color: '#d4af37', tint: '#3a2e14' },
  advertising: { color: '#ff8a4c', tint: '#3a2418' },
};

export default function HomeScreen() {
  const { profile, signOut } = useAuth();
  const workspace = useWorkspace();
  const role = profile?.role ?? '';
  const academyOptions = workspace.academies.length
    ? workspace.academies.map((item) => ({ id: item.id, name: item.name || 'Academy' }))
    : [{ id: workspace.organizationId, name: workspace.brandName }];
  const [academyId, setAcademyId] = useState('');
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [branchId, setBranchId] = useState('');
  const [openList, setOpenList] = useState<'academy' | 'branch' | null>(null);
  const [data, setData] = useState<DashSnapshot>(empty);
  const [loading, setLoading] = useState(false);
  const [noticeCount, setNoticeCount] = useState(0);
  const [search, setSearch] = useState('');
  const [openGroup, setOpenGroup] = useState<ScreenGroup | null>(null);
  const [ads, setAds] = useState<AdCard[]>([]);
  const staff = role !== 'PLAYER' && role !== 'FREE_PLAYER' && role !== 'ACCOUNTANT';
  const accent = workspace.accent || colors.green;
  const ink = onColor(accent);
  const helloName = profile?.username || workspace.brandName;

  useEffect(() => {
    const first = workspace.academies[0]?.id || workspace.organizationId;
    if (!first) return;
    setAcademyId((current) => {
      const known = workspace.academies.some((item) => item.id === current);
      return known ? current : first;
    });
  }, [workspace.academies, workspace.organizationId]);

  useEffect(() => {
    let active = true;
    listBranches(workspace.academies.length ? academyId : '', workspace.organizationId || academyId).then((rows) => {
      if (!active) return;
      setBranches(rows);
      setBranchId((current) => (rows.some((item) => item.id === current) ? current : rows[0]?.id || ''));
    });
    return () => {
      active = false;
    };
  }, [academyId, workspace.academies.length, workspace.organizationId]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setData(await loadDashboard(branchId, workspace.organizationId));
    } finally {
      setLoading(false);
    }
  }, [branchId, workspace.organizationId]);

  useEffect(() => {
    if (!workspace.ready) return;
    void refresh();
  }, [refresh, workspace.ready]);

  useEffect(() => {
    let active = true;
    listAdvertisements()
      .then((rows) => {
        if (active) setAds(rows);
      })
      .catch(() => {
        if (active) setAds([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listNotices()
        .then((rows) => {
          if (active) setNoticeCount(rows.length);
        })
        .catch(() => {
          if (active) setNoticeCount(0);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const academyName = academyOptions.find((item) => item.id === academyId)?.name || workspace.brandName;
  const branchName = branches.find((item) => item.id === branchId)?.name || 'Select branch';
  const pages = screensFor(role, workspace.hidden).filter((item) => item.path !== 'dashboard');
  const query = search.trim().toLowerCase();
  const matches = query ? pages.filter((item) => item.label.toLowerCase().includes(query)) : pages;
  const moduleGroups = (['main', 'manage', 'finance'] as const)
    .map((id) => ({ id, ...MODULE_TONE[id], items: pages.filter((item) => item.group === id) }))
    .filter((group) => group.items.length);

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.page}>
          <View style={styles.header}>
            <View style={styles.identity}>
              <Text style={styles.hello}>Hello, {helloName}</Text>
              <Pressable style={styles.place} onPress={() => setOpenList((current) => (current === 'branch' ? null : staff ? 'branch' : null))}>
                <View style={[styles.pin, { backgroundColor: accent }]} />
                <Text style={styles.placeText} numberOfLines={1}>{staff ? branchName : academyName}</Text>
                {staff ? <Text style={styles.chevron}>▾</Text> : null}
              </Pressable>
            </View>
            <Pressable
              accessibilityLabel="Sign out"
              style={styles.iconButton}
              onPress={() => Alert.alert('Sign out', 'Leave this account?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
              ])}
            >
              <LockIcon />
            </Pressable>
            <Pressable accessibilityLabel="Notifications" style={styles.iconButton} onPress={() => router.push('/notifications' as Href)}>
              <BellIcon />
              {noticeCount > 0 ? <View style={[styles.badge, { backgroundColor: accent }]} /> : null}
            </Pressable>
            <Pressable accessibilityLabel="Profile" onPress={() => router.push('/profile')}>
              {workspace.logoUri ? (
                <BrandMark size={42} uri={workspace.logoUri} />
              ) : (
                <View style={[styles.initials, { backgroundColor: accent }]}>
                  <Text style={[styles.initialsText, { color: ink }]}>{mark(helloName)}</Text>
                </View>
              )}
            </Pressable>
          </View>
          {openList === 'branch' && staff ? (
            <View style={styles.menu}>
              {branches.filter((item) => item.id).map((item) => (
                <Pressable
                  key={item.id}
                  style={styles.menuItem}
                  onPress={() => {
                    setBranchId(item.id);
                    setOpenList(null);
                  }}
                >
                  <Text style={styles.menuText}>{item.name}</Text>
                </Pressable>
              ))}
              {!branches.filter((item) => item.id).length ? <Text style={styles.menuText}>None yet</Text> : null}
            </View>
          ) : null}

          <View style={styles.search}>
            <SearchIcon />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search players, groups, sessions"
              placeholderTextColor={colors.faint}
              style={styles.searchInput}
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>

          {query ? (
            <View style={styles.menuCard}>
              {matches.length ? (
                <ModuleTree
                  screens={matches}
                  accent={accent}
                  forceOpen
                  onOpen={() => setSearch('')}
                />
              ) : (
                <Text style={styles.muted}>No page matches that search.</Text>
              )}
            </View>
          ) : null}

          <AdBanner ads={ads} accent={accent} />
          <Text style={styles.lead}>{roleLead(role)}</Text>

          {staff ? <View style={styles.filters}>
            <Filter
              label="Academy"
              value={academyName}
              open={openList === 'academy'}
              options={academyOptions}
              onToggle={() => setOpenList((current) => (current === 'academy' ? null : 'academy'))}
              onPick={(id) => {
                setAcademyId(id);
                setOpenList(null);
              }}
            />
            <Filter
              label="Branch"
              value={branchName}
              open={openList === 'branch'}
              options={branches}
              onToggle={() => setOpenList((current) => (current === 'branch' ? null : 'branch'))}
              onPick={(id) => {
                setBranchId(id);
                setOpenList(null);
              }}
            />
          </View> : null}
          <View style={styles.actionsRow}>
            <Pressable style={[styles.primary, { backgroundColor: accent }]} onPress={() => void refresh()}>
              <Text style={[styles.primaryLabel, { color: ink }]}>Load branch</Text>
            </Pressable>
            <Pressable style={styles.secondary} onPress={() => void refresh()}>
              <Text style={styles.secondaryLabel}>Refresh</Text>
            </Pressable>
          </View>

          {moduleGroups.length ? (
            <View style={styles.modules}>
              {moduleGroups.map((group) => {
                const on = openGroup === group.id;
                return (
                  <Pressable
                    key={group.id}
                    style={[styles.module, on && { borderColor: group.color }]}
                    onPress={() => setOpenGroup((current) => (current === group.id ? null : group.id))}
                  >
                    <ModuleGlyph id={group.id} color={group.color} />
                    <Text style={[styles.moduleLabel, on && { color: colors.text }]} numberOfLines={1}>{GROUP_LABEL[group.id]}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {openGroup ? (
            <View style={styles.menuCard}>
              {pages.filter((item) => item.group === openGroup).map((item) => (
                <Pressable key={`${item.path}-${item.label}`} style={styles.pageRow} onPress={() => openPage(item.path)}>
                  <View style={[styles.pageDot, { backgroundColor: accent }]} />
                  <Text style={styles.pageLabel}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {loading ? <ActivityIndicator color={accent} /> : null}

          {staff ? (
            <View style={styles.stats}>
              <Stat title="Total players" value={String(data.players.length)} tint="#14392c">
                <PersonIcon color="#25c879" />
              </Stat>
              <Stat title="Sessions" value={String(data.upcoming.length)} tint="#182848">
                <Text style={[styles.statMark, { color: '#7aa2ff' }]}>▦</Text>
              </Stat>
              <Stat title="Marketplace" value={String(data.catalogCount)} tint="#2a2140">
                <CartIcon color="#c4b5fd" />
              </Stat>
            </View>
          ) : null}

          {staff && role !== 'SUPER_ADMIN' ? (
            <>
              <Section title="Top Players" hint="Points balance from the ledger" link="See All" onPress={() => router.push('/screens/leaderboard' as Href)}>
                {data.players.length ? data.players.slice(0, 5).map((player, index) => <PlayerRow key={player.id} player={player} rank={index + 1} />) : <Text style={styles.muted}>No players in this branch yet.</Text>}
              </Section>
            </>
          ) : null}
        </ScrollView>
        <AppTabBar active="home" />
      </SafeAreaView>
    </View>
  );
}

function SearchIcon() {
  return (
    <View style={styles.searchIcon}>
      <View style={styles.searchGlass} />
      <View style={styles.searchHandle} />
    </View>
  );
}

function DotsIcon() {
  return (
    <View style={styles.dotsIcon}>
      <View style={styles.dotMark} />
      <View style={styles.dotMark} />
      <View style={styles.dotMark} />
    </View>
  );
}

function Filter({
  label,
  value,
  open,
  options,
  onToggle,
  onPick,
}: {
  label: string;
  value: string;
  open: boolean;
  options: { id: string; name: string }[];
  onToggle: () => void;
  onPick: (id: string) => void;
}) {
  return (
    <View style={styles.filter}>
      <Text style={styles.filterLabel}>{label}</Text>
      <Pressable style={styles.select} onPress={onToggle}>
        <Text style={styles.selectValue} numberOfLines={1}>{value}</Text>
        <Text style={styles.chevron}>▾</Text>
      </Pressable>
      {open ? (
        <View style={styles.menu}>
          {options.filter((item) => item.id).map((item) => (
            <Pressable key={item.id} style={styles.menuItem} onPress={() => onPick(item.id)}>
              <Text style={styles.menuText}>{item.name}</Text>
            </Pressable>
          ))}
          {!options.filter((item) => item.id).length ? <Text style={styles.menuText}>None yet</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

function Stat({ title, value, tint, children }: { title: string; value: string; tint: string; children: ReactNode }) {
  return (
    <View style={styles.stat}>
      <View style={[styles.statIcon, { backgroundColor: tint }]}>{children}</View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statTitle}>{title}</Text>
    </View>
  );
}

function PersonIcon({ color }: { color: string }) {
  return (
    <View style={styles.person}>
      <View style={[styles.personHead, { backgroundColor: color }]} />
      <View style={[styles.personBody, { backgroundColor: color }]} />
    </View>
  );
}

function CartIcon({ color }: { color: string }) {
  return (
    <View style={styles.cart}>
      <View style={[styles.cartHandle, { borderColor: color }]} />
      <View style={[styles.cartBasket, { borderColor: color }]} />
      <View style={styles.cartWheels}>
        <View style={[styles.cartWheel, { backgroundColor: color }]} />
        <View style={[styles.cartWheel, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

function ActionCard({ role, accent, ink }: { role: string; accent: string; ink: string }) {
  const actions = actionsFor(role);
  if (!actions.length) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{actionTitle(role)}</Text>
      <Text style={styles.muted}>Shortcuts for this role</Text>
      <View style={styles.actionWrap}>
        {actions.map((item, index) => (
          <Pressable
            key={item.label}
            style={[styles.action, index === 0 ? { backgroundColor: accent, borderColor: accent } : null]}
            onPress={() => router.push(item.href)}
          >
            <Text style={[styles.actionLabel, index === 0 ? { color: ink } : null]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Section({
  title,
  hint,
  link,
  onPress,
  children,
}: {
  title: string;
  hint?: string;
  link: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.flex}>
          <Text style={styles.cardTitle}>{title}</Text>
          {hint ? <Text style={styles.muted}>{hint}</Text> : null}
        </View>
        <Pressable onPress={onPress}>
          <Text style={styles.link}>{link} ›</Text>
        </Pressable>
      </View>
      {children}
    </View>
  );
}

function PlayerRow({ player, rank }: { player: DashPlayer; rank: number }) {
  return (
    <View style={styles.player}>
      <Text style={styles.rank}>{rank}</Text>
      {player.photoUrl ? (
        <Image source={{ uri: player.photoUrl }} style={styles.avatar} />
      ) : (
        <View style={styles.avatarFallback}>
          <Text style={styles.avatarText}>{player.name.slice(0, 1).toUpperCase()}</Text>
        </View>
      )}
      <View style={styles.flex}>
        <Text style={styles.sessionTitle}>{player.name}</Text>
        <Text style={styles.muted}>{player.position || 'Player'}</Text>
      </View>
      <Text style={styles.points}>{player.points}</Text>
    </View>
  );
}

function actionsFor(role: string): { label: string; href: Href }[] {
  if (role === 'SUPER_ADMIN' || role === 'PLATFORM_EMPLOYEE') {
    return [
      { label: 'Academies', href: '/screens/organizations' },
      { label: 'Users', href: '/screens/users' },
      { label: 'Branches & Groups', href: '/screens/groups' },
    ];
  }
  if (role === 'ORGANIZATION_ADMIN' || role === 'ADMIN') {
    return [
      { label: 'Create coaches & players', href: '/screens/users' },
      { label: 'Players', href: '/screens/players' },
      { label: 'Branches & Groups', href: '/screens/groups' },
    ];
  }
  if (role === 'ADMINISTRATIVE') {
    return [
      { label: 'Scan attendance', href: '/screens/scan-attendance' },
      { label: 'Branches & Groups', href: '/screens/groups' },
      { label: 'Players', href: '/screens/players' },
      { label: 'Training', href: '/screens/training' },
      { label: 'Attendance', href: '/screens/attendance' },
    ];
  }
  if (role === 'COACH') {
    return [
      { label: 'Scan attendance', href: '/screens/scan-attendance' },
      { label: 'Training', href: '/screens/training' },
      { label: 'Attendance', href: '/screens/attendance' },
      { label: 'Marketplace', href: '/marketplace' },
      { label: 'Leaderboard', href: '/screens/leaderboard' },
    ];
  }
  if (role === 'PLAYER') {
    return [
      { label: 'Scan attendance', href: '/screens/scan-attendance' },
      { label: 'My training', href: '/screens/my-training' },
      { label: 'Attendance', href: '/screens/attendance' },
      { label: 'Ranking', href: '/screens/leaderboard' },
      { label: 'Marketplace', href: '/marketplace' },
    ];
  }
  if (role === 'FREE_PLAYER') {
    return [
      { label: 'My training', href: '/screens/my-training' },
      { label: 'Attendance', href: '/screens/attendance' },
      { label: 'Ranking', href: '/screens/leaderboard' },
      { label: 'Marketplace', href: '/marketplace' },
    ];
  }
  return [];
}

function actionTitle(role: string): string {
  if (role === 'COACH') return 'Coach actions';
  if (role === 'PLAYER' || role === 'FREE_PLAYER') return 'Player actions';
  if (role === 'ADMINISTRATIVE') return 'Administrative actions';
  return 'Admin actions';
}

function roleLabel(role: string): string {
  switch (role) {
    case 'ADMIN':
    case 'ORGANIZATION_ADMIN':
      return 'Academy admin';
    case 'COACH':
      return 'Coach';
    case 'ADMINISTRATIVE':
      return 'Administrative';
    case 'PLAYER':
      return 'Player';
    case 'SUPER_ADMIN':
      return 'Platform admin';
    default:
      return role ? role.split('_').join(' ') : 'Account';
  }
}

function mark(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : name.slice(0, 2);
  return letters.toUpperCase();
}

function openPage(path: string) {
  if (path === 'profile') {
    router.push('/profile');
    return;
  }
  if (path === 'marketplace') {
    router.push('/marketplace');
    return;
  }
  router.push(`/screens/${path}` as Href);
}

function ModuleGlyph({ id, color }: { id: ScreenGroup; color: string }) {
  if (id === 'manage') {
    return (
      <View style={styles.glyph}>
        <View style={[styles.undoArc, { borderColor: color }]} />
        <View style={[styles.undoHead, { borderRightColor: color }]} />
      </View>
    );
  }
  if (id === 'finance') {
    return <Text style={[styles.dollar, { color }]}>$</Text>;
  }
  if (id === 'advertising') {
    return (
      <View style={styles.glyph}>
        <View style={[styles.glyphHorn, { borderLeftColor: color }]} />
        <View style={[styles.glyphSpeaker, { backgroundColor: color }]} />
      </View>
    );
  }
  return (
    <View style={styles.glyph}>
      <View style={[styles.houseRoof, { borderBottomColor: color }]} />
      <View style={[styles.houseRoofCut, { borderBottomColor: colors.card }]} />
      <View style={[styles.houseBody, { borderColor: color }]} />
    </View>
  );
}

function LockIcon() {
  return (
    <View style={styles.lock}>
      <View style={styles.lockShackle} />
      <View style={styles.lockBody} />
    </View>
  );
}

function BellIcon() {
  return (
    <View style={styles.bell}>
      <View style={styles.bellKnob} />
      <View style={styles.bellBody} />
      <View style={styles.bellLip} />
      <View style={styles.bellClapper} />
    </View>
  );
}

function BagIcon() {
  return (
    <View style={styles.bag}>
      <View style={styles.bagHandle} />
      <View style={styles.bagBody} />
    </View>
  );
}

function roleLead(role: string): string {
  if (role === 'ORGANIZATION_ADMIN' || role === 'ADMIN') {
    return 'Manage users, players, groups and branches in your organization.';
  }
  if (role === 'COACH') return 'Your sessions, QR attendance, marketplace, and training approval.';
  if (role === 'ADMINISTRATIVE') return 'Run branches, groups, players, and training. The coach approves a finished session.';
  if (role === 'PLAYER' || role === 'FREE_PLAYER') return 'Your attendance, ranking, marketplace rewards, and profile.';
  if (role === 'SUPER_ADMIN' || role === 'PLATFORM_EMPLOYEE') return 'Super Admin: create academies, activate or deactivate them, and create organization admins.';
  return 'Your academy workspace.';
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  page: { padding: spacing.md, gap: 14, paddingBottom: 28 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  identity: { flex: 1, gap: 4 },
  hello: { color: colors.text, fontSize: 22, fontWeight: '800' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pin: { width: 8, height: 8, borderRadius: 4 },
  placeText: { color: colors.muted, fontSize: 13, fontWeight: '700', maxWidth: 180 },
  brand: { color: colors.text, fontSize: 18, fontWeight: '800' },
  role: { color: colors.muted, fontSize: 13 },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: shadows.card,
  },
  badge: { position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4 },
  bell: { width: 18, height: 18, alignItems: 'center' },
  bellKnob: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.text },
  bellBody: {
    width: 12,
    height: 9,
    marginTop: -1,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    borderWidth: 1.6,
    borderColor: colors.text,
  },
  bellLip: { width: 16, height: 2, borderRadius: 1, backgroundColor: colors.text, marginTop: 1 },
  bellClapper: { width: 4, height: 3, marginTop: 1, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, backgroundColor: colors.text },
  bag: { width: 18, height: 18, alignItems: 'center', justifyContent: 'flex-end' },
  bagHandle: { width: 8, height: 5, borderWidth: 1.6, borderBottomWidth: 0, borderColor: colors.text, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  bagBody: { width: 14, height: 10, marginTop: -1, borderWidth: 1.6, borderColor: colors.text, borderRadius: 3 },
  filters: { flexDirection: 'row', gap: 10 },
  filter: { flex: 1, gap: 6 },
  filterLabel: { color: colors.faint, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  select: {
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectValue: { flex: 1, color: colors.text, fontWeight: '700' },
  chevron: { color: colors.muted },
  menu: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, overflow: 'hidden' },
  menuItem: { paddingHorizontal: 12, paddingVertical: 10 },
  menuText: { color: colors.text, fontWeight: '600' },
  initials: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  initialsText: { fontSize: 14, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', gap: 10 },
  primary: { flex: 1, minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryLabel: { fontWeight: '800', fontSize: 15 },
  secondary: { flex: 1, minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  secondaryLabel: { color: colors.text, fontWeight: '800', fontSize: 15 },
  modules: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  module: { flexGrow: 1, flexBasis: '30%', minWidth: 96, minHeight: 124, borderRadius: 24, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 18, paddingHorizontal: 8, boxShadow: shadows.card, borderCurve: 'continuous' },
  moduleLabel: { color: colors.muted, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  pageRow: { minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  pageDot: { width: 8, height: 8, borderRadius: 4 },
  pageLabel: { color: colors.text, fontSize: 16, fontWeight: '700' },
  glyph: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  houseRoof: { width: 0, height: 0, borderLeftWidth: 18, borderRightWidth: 18, borderBottomWidth: 14, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  houseRoofCut: { width: 0, height: 0, marginTop: -10, borderLeftWidth: 13, borderRightWidth: 13, borderBottomWidth: 10, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  houseBody: { width: 26, height: 18, marginTop: -1, borderWidth: 2.4, borderTopWidth: 0 },
  undoArc: { width: 28, height: 28, borderRadius: 14, borderWidth: 2.6, borderRightColor: 'transparent', transform: [{ rotate: '35deg' }] },
  undoHead: { position: 'absolute', left: 6, top: 8, width: 0, height: 0, borderTopWidth: 5, borderBottomWidth: 5, borderRightWidth: 8, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  dollar: { fontSize: 34, fontWeight: '700', lineHeight: 40 },
  glyphHorn: { width: 0, height: 0, borderTopWidth: 8, borderBottomWidth: 8, borderLeftWidth: 12, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  glyphSpeaker: { width: 12, height: 12, borderRadius: 3, marginLeft: 3 },
  lock: { width: 16, height: 18, alignItems: 'center', justifyContent: 'flex-end' },
  lockShackle: { width: 8, height: 7, borderWidth: 1.6, borderBottomWidth: 0, borderColor: colors.text, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  lockBody: { width: 14, height: 10, marginTop: -1, borderRadius: 2, backgroundColor: colors.text },
  lead: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 6, boxShadow: shadows.card },
  statIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  statMark: { color: colors.greenBright, fontSize: 16, fontWeight: '800' },
  person: { width: 18, height: 20, alignItems: 'center', justifyContent: 'flex-end' },
  personHead: { width: 8, height: 8, borderRadius: 4, marginBottom: 2 },
  personBody: { width: 16, height: 8, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  cart: { width: 20, height: 18, justifyContent: 'flex-end' },
  cartHandle: { position: 'absolute', left: 0, top: 1, width: 6, height: 6, borderLeftWidth: 1.8, borderTopWidth: 1.8, borderTopLeftRadius: 2 },
  cartBasket: { width: 16, height: 9, marginLeft: 3, borderWidth: 1.8, borderTopWidth: 1.8, borderRadius: 2 },
  cartWheels: { marginTop: 2, marginLeft: 5, width: 13, flexDirection: 'row', justifyContent: 'space-between' },
  cartWheel: { width: 3.5, height: 3.5, borderRadius: 2 },
  statTitle: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  statValue: { color: colors.text, fontSize: 22, fontWeight: '800' },
  statHint: { color: colors.greenBright, fontSize: 11 },
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 8, boxShadow: shadows.card, borderCurve: 'continuous' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  link: { color: colors.green, fontWeight: '700' },
  actionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  action: { borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 10 },
  actionLabel: { color: colors.text, fontWeight: '800' },
  session: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  dateChip: { width: 72, minHeight: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', padding: 8, gap: 2 },
  dateChipDay: { color: colors.white, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  dateChipTime: { color: colors.white, fontSize: 10, fontWeight: '700', textAlign: 'center' },
  sessionTitle: { color: colors.text, fontWeight: '700' },
  status: { color: colors.green, fontSize: 11, fontWeight: '800' },
  player: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  rank: { color: colors.text, fontWeight: '800', width: 16 },
  avatar: { width: 36, height: 36, borderRadius: 18 },
  avatarFallback: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#14392c', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.text, fontWeight: '800' },
  points: { color: colors.text, fontWeight: '800' },
  search: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    boxShadow: shadows.card,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 8 },
  searchIcon: { width: 16, height: 16 },
  searchGlass: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.6, borderColor: colors.faint },
  searchHandle: { position: 'absolute', width: 6, height: 1.6, backgroundColor: colors.faint, right: 0, bottom: 2, transform: [{ rotate: '45deg' }] },
  dotsIcon: { height: 16, justifyContent: 'space-between' },
  dotMark: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.text },
  menuCard: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 8, gap: 2 },
});
