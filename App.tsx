import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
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
  const styles = useColorScheme() === 'dark' ? darkStyles : lightStyles;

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

type Palette = {
  screen: string;
  panel: string;
  muted: string;
  strong: string;
  secondary: string;
};

const light: Palette = {
  screen: '#F4F5F7',
  panel: '#FFFFFF',
  muted: '#4B5563',
  strong: '#111827',
  secondary: '#E5E7EB',
};

// Screen matches Notion's dark page background so the embed blends in.
const dark: Palette = {
  screen: '#191919',
  panel: '#252525',
  muted: '#9CA3AF',
  strong: '#F3F4F6',
  secondary: '#374151',
};

const createStyles = (c: Palette) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: c.screen,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  panel: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: c.panel,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    gap: 16,
  },
  label: {
    fontSize: 18,
    color: c.muted,
  },
  clock: {
    fontSize: 120,
    fontWeight: '700',
    color: c.strong,
    fontVariant: ['tabular-nums'],
  },
  cycles: {
    fontSize: 18,
    color: c.muted,
  },
  cyclesValue: {
    fontWeight: '700',
    color: c.strong,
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
    backgroundColor: c.secondary,
  },
  secondaryText: {
    color: c.strong,
    fontSize: 18,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
});

const lightStyles = createStyles(light);
const darkStyles = createStyles(dark);
