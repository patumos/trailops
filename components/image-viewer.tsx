import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import {
  GestureHandlerRootView,
  PanGestureHandler,
  PinchGestureHandler,
  State,
} from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';

type ImageViewerProps = {
  visible: boolean;
  uri: string | null;
  onClose: () => void;
};

export function ImageViewer({ visible, uri, onClose }: ImageViewerProps) {
  const cardColor = useThemeColor({}, 'card');
  const tintColor = useThemeColor({}, 'tabIconDefault');
  const baseScale = useRef(new Animated.Value(1)).current;
  const pinchScale = useRef(new Animated.Value(1)).current;
  const lastScale = useRef(1);
  const scale = Animated.multiply(baseScale, pinchScale);
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const offsetX = useRef(new Animated.Value(0)).current;
  const offsetY = useRef(new Animated.Value(0)).current;
  const lastTranslate = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!visible) {
      lastScale.current = 1;
      baseScale.setValue(1);
      pinchScale.setValue(1);
      translateX.setValue(0);
      translateY.setValue(0);
      offsetX.setValue(0);
      offsetY.setValue(0);
      lastTranslate.current = { x: 0, y: 0 };
    }
  }, [visible, baseScale, pinchScale, translateX, translateY, offsetX, offsetY]);

  if (!visible || !uri) return null;

  const onPinchEvent = Animated.event([{ nativeEvent: { scale: pinchScale } }], {
    useNativeDriver: true,
  });

  const clampScale = (value: number) => Math.max(1, Math.min(4, value));

  const onPinchStateChange = (event: { nativeEvent: { state: number; scale: number } }) => {
    if (event.nativeEvent.state === State.END || event.nativeEvent.state === State.CANCELLED) {
      const next = clampScale(lastScale.current * event.nativeEvent.scale);
      lastScale.current = next;
      baseScale.setValue(next);
      pinchScale.setValue(1);
    }
  };

  const onPanEvent = Animated.event(
    [{ nativeEvent: { translationX: translateX, translationY: translateY } }],
    { useNativeDriver: true }
  );

  const onPanStateChange = (event: { nativeEvent: { state: number; translationX: number; translationY: number } }) => {
    if (event.nativeEvent.state === State.END || event.nativeEvent.state === State.CANCELLED) {
      const nextX = lastTranslate.current.x + event.nativeEvent.translationX;
      const nextY = lastTranslate.current.y + event.nativeEvent.translationY;
      lastTranslate.current = { x: nextX, y: nextY };
      offsetX.setValue(nextX);
      offsetY.setValue(nextY);
      translateX.setValue(0);
      translateY.setValue(0);
    }
  };

  return (
    <GestureHandlerRootView style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <ThemedView style={[styles.container, { backgroundColor: cardColor }]}>
        <View style={styles.header}>
          <Pressable style={styles.closeButton} onPress={onClose}>
            <IconSymbol size={18} name="xmark" color={tintColor} />
          </Pressable>
          <ThemedText type="defaultSemiBold">Photo</ThemedText>
        </View>
        <PinchGestureHandler onGestureEvent={onPinchEvent} onHandlerStateChange={onPinchStateChange}>
          <Animated.View>
            <PanGestureHandler onGestureEvent={onPanEvent} onHandlerStateChange={onPanStateChange}>
              <Animated.View
                style={{
                  transform: [
                    { translateX: Animated.add(offsetX, translateX) },
                    { translateY: Animated.add(offsetY, translateY) },
                    { scale },
                  ],
                }}
              >
                <Image source={{ uri }} style={styles.image} contentFit="contain" />
              </Animated.View>
            </PanGestureHandler>
          </Animated.View>
        </PinchGestureHandler>
      </ThemedView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  container: {
    width: '100%',
    maxHeight: '85%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  header: {
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeButton: {
    padding: 6,
  },
  image: {
    width: '100%',
    height: 420,
  },
});
