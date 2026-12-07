import { useEffect, useRef, useState } from 'react';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType, type ScrollViewInstance } from 'react-native';
import { colors } from '@/theme';

export interface Slide {
  image: ImageSourcePropType;
  title: string;
  text: string;
  /** A small label above the title, like "New" or "Offer". */
  tag?: string;
  onPress?: () => void;
}

/**
 * Full-width photo banners that move on by themselves every few seconds, can be swiped,
 * and show which one is open with dots. Swiping pauses the automatic move for one turn.
 */
export function BannerSlider({ slides, height = 190, interval = 4500 }: { slides: Slide[]; height?: number; interval?: number }) {
  const scroller = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const held = useRef(false);

  useEffect(() => {
    if (width === 0 || slides.length < 2) return;
    const timer = setInterval(() => {
      if (held.current) {
        held.current = false;
        return;
      }
      setIndex((i) => {
        const next = (i + 1) % slides.length;
        scroller.current?.scrollTo({ x: next * width, animated: true });
        return next;
      });
    }, interval);
    return () => clearInterval(timer);
  }, [width, slides.length, interval]);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
      {width > 0 && (
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScrollBeginDrag={() => (held.current = true)}
          onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          style={styles.scroller}
        >
          {slides.map((slide) => (
            <Pressable key={slide.title} onPress={slide.onPress} disabled={!slide.onPress} accessibilityLabel={`${slide.title}. ${slide.text}`}>
              <ImageBackground source={slide.image} style={{ width, height }} imageStyle={styles.image} resizeMode="cover">
                <View style={styles.caption}>
                  {slide.tag && <Text style={styles.tag}>{slide.tag}</Text>}
                  <Text style={styles.title} numberOfLines={1}>
                    {slide.title}
                  </Text>
                  <Text style={styles.text} numberOfLines={1}>
                    {slide.text}
                  </Text>
                </View>
              </ImageBackground>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {slides.length > 1 && (
        <View style={styles.dots} pointerEvents="none">
          {slides.map((slide, i) => (
            <View key={slide.title} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scroller: { borderRadius: 24 },
  image: { borderRadius: 24 },
  caption: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    paddingRight: 58,
    gap: 1,
  },
  tag: { position: 'absolute', top: -12, left: 12, backgroundColor: colors.sun, color: colors.ink, fontSize: 11, fontWeight: '800', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink },
  text: { fontSize: 13, color: colors.ink, opacity: 0.75, lineHeight: 18 },
  dots: { position: 'absolute', right: 22, bottom: 24, flexDirection: 'row', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.skyDeep },
  dotActive: { width: 18, backgroundColor: colors.sunDeep },
});
