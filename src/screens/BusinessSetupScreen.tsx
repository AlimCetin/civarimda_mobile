import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import api from '../services/api';
import { adService } from '../services/adService';
import { authService } from '../services/authService';
import { useToast } from '../context/ToastContext';

export const BusinessSetupScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { showToast } = useToast();
  const currentUser = authService.getCurrentUser() as Record<string, any> | null;

  const [businessName, setBusinessName] = useState(currentUser?.businessName || '');
  const [businessCategory, setBusinessCategory] = useState(currentUser?.businessCategory || '');
  const [businessPhone, setBusinessPhone] = useState(currentUser?.businessPhone || '');
  const [businessCity, setBusinessCity] = useState(currentUser?.businessCity || '');
  const [businessAddress, setBusinessAddress] = useState(currentUser?.businessAddress || '');
  const [saving, setSaving] = useState(false);
  const [freePolicy, setFreePolicy] = useState({
    durationDays: 7,
    maxImpressions: 500,
    limitPerBusiness: 1,
  });

  useEffect(() => {
    adService
      .getFreeTierPolicy()
      .then((policy) => {
        if (policy) setFreePolicy(policy);
      })
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    if (!businessName.trim() || !businessCategory.trim() || !businessPhone.trim() || !businessCity.trim()) {
      showToast('Lütfen zorunlu işletme alanlarını doldurun.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const { data } = await api.post('/users/business-profile', {
        businessName: businessName.trim(),
        businessCategory: businessCategory.trim(),
        businessPhone: businessPhone.trim(),
        businessCity: businessCity.trim(),
        businessAddress: businessAddress.trim() || undefined,
      });

      authService.setCurrentUser({ ...(currentUser || {}), ...data });
      showToast('İşletme profiliniz başarıyla oluşturuldu!', 'success');
      navigation.replace('BusinessAds');
    } catch (err: any) {
      const msg = err?.response?.data?.message || (err instanceof Error ? err.message : 'İşletme bilgileri kaydedilemedi.');
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <Icon name="storefront-outline" size={32} color="#0095f6" />
        <Text style={styles.heroTitle}>İşletme Profilinizi Tamamlayın</Text>
        <Text style={styles.heroSubtitle}>
          Bölgenizdeki müşterilere ulaşmak, {freePolicy.limitPerBusiness} adet ücretsiz reklam hakkınızı ({freePolicy.durationDays} gün / {freePolicy.maxImpressions.toLocaleString('tr-TR')} görüntülenme) kullanmak ve indirim kodları yayınlamak için işletme bilgilerinizi girin.
        </Text>
      </View>

      <Text style={styles.label}>İşletme Adı *</Text>
      <TextInput
        style={styles.input}
        placeholder="Örn: Lezzet Durağı Kafe"
        value={businessName}
        onChangeText={setBusinessName}
        maxLength={150}
      />

      <Text style={styles.label}>Kategori *</Text>
      <TextInput
        style={styles.input}
        placeholder="Örn: Kafe & Restoran, Kuaför, Giyim, Market"
        value={businessCategory}
        onChangeText={setBusinessCategory}
        maxLength={100}
      />

      <Text style={styles.label}>Şehir *</Text>
      <TextInput
        style={styles.input}
        placeholder="Örn: Ankara"
        value={businessCity}
        onChangeText={setBusinessCity}
        maxLength={100}
      />

      <Text style={styles.label}>Telefon *</Text>
      <TextInput
        style={styles.input}
        placeholder="05XX XXX XX XX"
        keyboardType="phone-pad"
        value={businessPhone}
        onChangeText={setBusinessPhone}
        maxLength={30}
      />

      <Text style={styles.label}>Açık Adres (Opsiyonel)</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        placeholder="Mahalle, cadde, no..."
        multiline
        numberOfLines={3}
        value={businessAddress}
        onChangeText={setBusinessAddress}
        maxLength={300}
      />

      <TouchableOpacity
        style={[styles.submitButton, saving && styles.disabledButton]}
        onPress={handleSave}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.submitText}>Kaydet ve Reklam Merkezine Geç</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fafafa' },
  content: { padding: 16, paddingBottom: 32 },
  heroCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  heroTitle: { fontSize: 18, fontWeight: '700', color: '#111827', marginTop: 8 },
  heroSubtitle: { fontSize: 13, color: '#6b7280', textAlign: 'center', marginTop: 6, lineHeight: 19 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
  },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  submitButton: {
    backgroundColor: '#0095f6',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 24,
  },
  disabledButton: { opacity: 0.6 },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
