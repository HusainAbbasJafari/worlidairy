import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { colors, shadow } from '@/theme';

const tabs: Record<string, { icon: IconName; label: string }> = {
  index: { icon: 'home', label: 'Home' },
  products: { icon: 'shop', label: 'Shop' },
  calendar: { icon: 'calendar', label: 'Deliveries' },
  profile: { icon: 'person', label: 'Profile' },
};

/** A floating pill. The open tab grows into a yellow pill with its name. */
export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.bar}>
        {state.routes.map((route, i) => {
          const tab = tabs[route.name];
          if (!tab) return null;
          const active = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: active }}
              onPress={() => navigateToTab(route.key)}
              style={[styles.item, active && styles.active]}
            >
              <Icon name={tab.icon} size={22} color={active ? colors.ink : colors.muted} />
              {active && <Text style={styles.label}>{tab.label}</Text>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.page, paddingHorizontal: 16, paddingTop: 8 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: 999,
    padding: 6,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    ...shadow,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 48, minWidth: 48, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center' },
  active: { backgroundColor: colors.sun, paddingHorizontal: 18 },
  label: { fontWeight: '700', color: colors.ink },
});
