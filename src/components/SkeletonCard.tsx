import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Dimensions } from 'react-native';

const { width } = Dimensions.get('window');

interface SkeletonCardProps {
  type?: 'feed' | 'place' | 'campaign';
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({ type = 'feed' }) => {
  const opacityAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacityAnim, {
          toValue: 0.8,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
    );
    pulse.start();

    return () => pulse.stop();
  }, [opacityAnim]);

  return (
    <View style={styles.card}>
      {/* Header Avatar & Name */}
      <View style={styles.header}>
        <Animated.View style={[styles.avatar, { opacity: opacityAnim }]} />
        <View style={styles.headerText}>
          <Animated.View style={[styles.titleLine, { opacity: opacityAnim }]} />
          <Animated.View style={[styles.subtitleLine, { opacity: opacityAnim }]} />
        </View>
      </View>

      {/* Main Image Banner */}
      <Animated.View
        style={[
          styles.imagePlaceholder,
          type === 'campaign' ? styles.imageCampaign : styles.imageStandard,
          { opacity: opacityAnim },
        ]}
      />

      {/* Bottom Text Lines */}
      <View style={styles.footer}>
        <Animated.View style={[styles.lineLong, { opacity: opacityAnim }]} />
        <Animated.View style={[styles.lineMedium, { opacity: opacityAnim }]} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    padding: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E5E7EB',
  },
  headerText: {
    marginLeft: 12,
    flex: 1,
    gap: 6,
  },
  titleLine: {
    width: '45%',
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E5E7EB',
  },
  subtitleLine: {
    width: '25%',
    height: 10,
    borderRadius: 5,
    backgroundColor: '#E5E7EB',
  },
  imagePlaceholder: {
    width: '100%',
    backgroundColor: '#E5E7EB',
    borderRadius: 12,
    marginBottom: 12,
  },
  imageStandard: {
    height: 200,
  },
  imageCampaign: {
    height: 160,
  },
  footer: {
    gap: 8,
  },
  lineLong: {
    width: '85%',
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E5E7EB',
  },
  lineMedium: {
    width: '60%',
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E5E7EB',
  },
});
