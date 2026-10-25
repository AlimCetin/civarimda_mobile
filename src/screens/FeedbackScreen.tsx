import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { feedbackService } from '../services/feedbackService';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';

export const FeedbackScreen = () => {
  const navigation = useNavigation<any>();
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [rating, setRating] = useState<number>(5);
  const [type, setType] = useState<'suggestion' | 'rating' | 'bug' | 'other'>('suggestion');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    if (!message.trim()) {
      Alert.alert(t('error'), 'Lütfen bir mesaj veya öneri metni girin.');
      return;
    }

    try {
      setLoading(true);
      await feedbackService.submitFeedback({
        rating,
        type,
        title: title.trim(),
        message: message.trim(),
      });

      setSubmitted(true);
      showToast(t('feedbackSuccess'), 'success');
    } catch (err: any) {
      Alert.alert(t('error'), err.response?.data?.message || 'Geri bildirim gönderilemedi.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenStore = () => {
    const playStoreUrl = 'https://play.google.com/store/apps/details?id=com.civarimda';
    Linking.openURL(playStoreUrl).catch(() => {
      showToast('Mağaza bağlantısı açılamadı', 'error');
    });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {submitted ? (
        <View style={styles.successCard}>
          <View style={styles.successIconCircle}>
            <Icon name="checkmark-circle" size={54} color="#10B981" />
          </View>
          <Text style={styles.successTitle}>Teşekkür Ederiz!</Text>
          <Text style={styles.successSubtitle}>
            {t('feedbackSuccess')}
          </Text>

          {rating >= 4 && (
            <TouchableOpacity
              onPress={handleOpenStore}
              style={styles.storeButton}
              activeOpacity={0.8}
            >
              <Icon name="logo-google-playstore" size={20} color="#FFFFFF" />
              <Text style={styles.storeButtonText}>{t('rateOnPlayStore')}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.doneButton}
          >
            <Text style={styles.doneButtonText}>Tamam</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {/* Header Kartı */}
          <View style={styles.headerCard}>
            <Icon name="heart-circle" size={42} color="#007AFF" />
            <Text style={styles.headerTitle}>{t('feedbackTitle')}</Text>
            <Text style={styles.headerSubtitle}>{t('feedbackSubtitle')}</Text>
          </View>

          {/* Yıldızlı Puanlama */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t('yourRating')}</Text>
            <View style={styles.starRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setRating(star)}
                  activeOpacity={0.7}
                  style={styles.starBtn}
                >
                  <Icon
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={36}
                    color={star <= rating ? '#F59E0B' : '#D1D5DB'}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.ratingText}>
              {rating === 5 && '🌟 Harika! Çok beğeniyorum'}
              {rating === 4 && '👍 Çok iyi'}
              {rating === 3 && '👌 Fena değil, geliştirilmeli'}
              {rating === 2 && '👎 Beklentimin altında'}
              {rating === 1 && '💔 Memnun kalmadım'}
            </Text>
          </View>

          {/* Bildirim Türü */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t('feedbackType')}</Text>
            <View style={styles.chipRow}>
              {[
                { key: 'suggestion', label: t('suggestion'), icon: 'bulb-outline' },
                { key: 'rating', label: t('rating'), icon: 'star-outline' },
                { key: 'bug', label: t('bugReport'), icon: 'bug-outline' },
                { key: 'other', label: t('other'), icon: 'ellipsis-horizontal' },
              ].map((item) => {
                const isActive = type === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    onPress={() => setType(item.key as any)}
                    style={[
                      styles.chip,
                      isActive ? styles.chipActive : styles.chipInactive,
                    ]}
                  >
                    <Icon
                      name={item.icon}
                      size={15}
                      color={isActive ? '#FFFFFF' : '#4B5563'}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        isActive ? styles.chipTextActive : styles.chipTextInactive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Form Alanları */}
          <View style={styles.card}>
            <Text style={styles.label}>{t('feedbackSubject')}</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Örn: Harita yakınlaştırma önerisi"
              placeholderTextColor="#9CA3AF"
            />

            <Text style={[styles.label, { marginTop: 14 }]}>{t('feedbackMessage')} *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={message}
              onChangeText={setMessage}
              placeholder="Civarımda uygulamasında görmek istediğiniz özellikleri veya önerilerinizi paylaşın..."
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={5}
              textAlignVertical="top"
            />
          </View>

          {/* Gönder Butonu */}
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={loading}
            style={styles.submitButton}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Icon name="paper-plane-outline" size={18} color="#FFFFFF" />
                <Text style={styles.submitButtonText}>{t('send')}</Text>
              </>
            )}
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4 },
      android: { elevation: 2 },
    }),
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    marginTop: 8,
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3 },
      android: { elevation: 1 },
    }),
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 12,
  },
  starRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginVertical: 6,
  },
  starBtn: {
    padding: 4,
  },
  ratingText: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
    marginTop: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  chipActive: {
    backgroundColor: '#111827',
    borderColor: '#111827',
  },
  chipInactive: {
    backgroundColor: '#F9FAFB',
    borderColor: '#E5E7EB',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  chipTextInactive: {
    color: '#4B5563',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
  },
  textArea: {
    minHeight: 110,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
    marginTop: 8,
    ...Platform.select({
      ios: { shadowColor: '#007AFF', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6 },
      android: { elevation: 3 },
    }),
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  successCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    marginTop: 40,
  },
  successIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  successTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 8,
  },
  successSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  storeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10B981',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
    marginBottom: 12,
    width: '100%',
    justifyContent: 'center',
  },
  storeButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  doneButton: {
    paddingVertical: 12,
    width: '100%',
    alignItems: 'center',
  },
  doneButtonText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '600',
  },
});
