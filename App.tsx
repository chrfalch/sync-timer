import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  createCountdown,
  CountdownState,
  pause,
  reset,
  setDuration,
  start,
  tick,
} from './src/countdown';
import { playAlarm, shouldRing, unlockAlarm } from './src/alarm';
import { fitScale } from './src/layout';

const FRAME_MS = 100;
const DURATION_OPTIONS_MS = [30000, 60000, 90000];

export default function App() {
  const [state, setState] = useState<CountdownState>(() => createCountdown());
  const lastTimeRef = useRef<number | null>(null);
  const previousStateRef = useRef(state);
  const scheme = useColorScheme();
  const { width, height } = useWindowDimensions();
  // Rounded so a drag-resize rebuilds the styles in steps, not on every pixel.
  const scale = Math.round(fitScale(width, height) * 20) / 20;
  const styles = useMemo(
    () => createStyles(scheme === 'dark' ? dark : light, scale),
    [scheme, scale],
  );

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

  useEffect(() => {
    if (shouldRing(previousStateRef.current, state)) {
      playAlarm();
    }
    previousStateRef.current = state;
  }, [state]);

  const seconds = Math.ceil(state.remainingMs / 1000);

  return (
    <View style={styles.screen}>
      <View style={styles.panel}>
        <View style={styles.segments}>
          {DURATION_OPTIONS_MS.map((durationMs) => {
            const selected = durationMs === state.durationMs;
            return (
              <Pressable
                key={durationMs}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setState((current) => setDuration(current, durationMs))}
                style={({ pressed }) => [
                  styles.segment,
                  selected && styles.segmentSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={selected ? styles.segmentSelectedText : styles.segmentText}>
                  {durationMs / 1000}s
                </Text>
              </Pressable>
            );
          })}
        </View>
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
            onPress={() => {
              if (!state.running) {
                unlockAlarm();
              }
              setState((current) => (current.running ? pause(current) : start(current)));
            }}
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

const createStyles = (c: Palette, s: number) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: c.screen,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16 * s,
  },
  panel: {
    width: '100%',
    maxWidth: 480 * s,
    backgroundColor: c.panel,
    borderRadius: 16 * s,
    padding: 16 * s,
    alignItems: 'center',
    gap: 8 * s,
  },
  segments: {
    flexDirection: 'row',
    gap: 4 * s,
    padding: 4 * s,
    borderRadius: 10 * s,
    backgroundColor: c.secondary,
  },
  segment: {
    minWidth: 64 * s,
    minHeight: 36 * s,
    paddingHorizontal: 16 * s,
    borderRadius: 8 * s,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSelected: {
    backgroundColor: '#2563EB',
  },
  segmentText: {
    color: c.strong,
    fontSize: 16 * s,
    fontWeight: '600',
  },
  segmentSelectedText: {
    color: '#FFFFFF',
    fontSize: 16 * s,
    fontWeight: '600',
  },
  label: {
    fontSize: 18 * s,
    color: c.muted,
  },
  clock: {
    fontSize: 88 * s,
    fontWeight: '700',
    color: c.strong,
    fontVariant: ['tabular-nums'],
  },
  cycles: {
    fontSize: 18 * s,
    color: c.muted,
  },
  cyclesValue: {
    fontWeight: '700',
    color: c.strong,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12 * s,
    marginTop: 4 * s,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  button: {
    minWidth: 140 * s,
    minHeight: 48 * s,
    paddingHorizontal: 24 * s,
    borderRadius: 10 * s,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: '#2563EB',
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 18 * s,
    fontWeight: '600',
  },
  secondary: {
    backgroundColor: c.secondary,
  },
  secondaryText: {
    color: c.strong,
    fontSize: 18 * s,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
});
