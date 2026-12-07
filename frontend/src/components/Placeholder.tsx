import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export function Placeholder({ title }: { title: string }) {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title }} />
      <Text>{title} screens go here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
