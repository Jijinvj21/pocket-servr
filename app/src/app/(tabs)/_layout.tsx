import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: 'shift' }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="photos" />
      <Tabs.Screen name="videos" />
      <Tabs.Screen name="audio" />
      <Tabs.Screen name="more" />
    </Tabs>
  );
}
