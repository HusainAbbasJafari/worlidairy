import { Tabs } from 'expo-router/js-tabs';
import { TabBar, type TabConfig } from '@/components/TabBar';

const tabs: TabConfig = {
  index: { icon: 'home', label: 'Home' },
  products: { icon: 'shop', label: 'Shop' },
  calendar: { icon: 'calendar', label: 'Deliveries' },
  profile: { icon: 'person', label: 'Profile' },
};

export default function CustomerTabs() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} tabs={tabs} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="products" options={{ title: 'Shop' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Deliveries' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
