import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  createCountdown,
  CountdownState,
  pause,
  reset,
  start,
  tick,
} from './src/countdown';

const FRAME_MS = 100;

export default function App() {
  const [state, setState] = useState<CountdownState>(() => createCountdown());
  const lastTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (!state.running) {
      lastTimeRef.current = null;
      return;
    }
    lastTimeRef.current = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const elapsed = now - (lastTimeRef.current ?? now);
      lastTimeRef.current = now;
      setState((current) => tick(current, elapsed));
    }, FRAME_MS);
    return () => clearInterval(id);
  }, [state.running]);

  const seconds = Math.ceil(state.remainingMs / 1000);

  return (
    <View style={styles.screen}>
      <View style={styles.panel}>
        <Text style={styles.label}>Update time</Text>
        <Text style={styles.clock}>
          {String(seconds).padStart(2, '0')}
        </Text>
        <Text style={styles.cycles}>
          Updates run: <Text style={styles.cyclesValue}>{state.cycles}</Text>
        </Text>
        <View style={styles.buttons}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setState((current) => (current.running ? pause(current) : start(current)))}
            style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}
          >
            <Text style={styles.primaryText}>{state.running ? 'Pause' : 'Start'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setState((current) => reset(current))}
            style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryText}>Reset</Text>
          </Pressable>
        </View>
      </View>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F4F5F7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  panel: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    gap: 16,
  },
  label: {
    fontSize: 18,
    color: '#4B5563',
  },
  clock: {
    fontSize: 120,
    fontWeight: '700',
    color: '#111827',
    fontVariant: ['tabular-nums'],
  },
  cycles: {
    fontSize: 18,
    color: '#4B5563',
  },
  cyclesValue: {
    fontWeight: '700',
    color: '#111827',
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  button: {
    minWidth: 140,
    minHeight: 48,
    paddingHorizontal: 24,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: '#2563EB',
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  secondary: {
    backgroundColor: '#E5E7EB',
  },
  secondaryText: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
});
