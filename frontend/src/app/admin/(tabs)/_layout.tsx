import { Tabs } from 'expo-router/js-tabs';
import { TabBar, type TabConfig } from '@/components/TabBar';

const tabs: TabConfig = {
  index: { icon: 'chart', label: 'Today' },
  demand: { icon: 'box', label: 'Demand' },
  customers: { icon: 'people', label: 'Customers' },
  riders: { icon: 'rider', label: 'Riders' },
  products: { icon: 'tag', label: 'Products' },
};

export default function AdminTabs() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} tabs={tabs} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="demand" options={{ title: 'Demand' }} />
      <Tabs.Screen name="customers" options={{ title: 'Customers' }} />
      <Tabs.Screen name="riders" options={{ title: 'Riders' }} />
      <Tabs.Screen name="products" options={{ title: 'Products' }} />
    </Tabs>
  );
}
