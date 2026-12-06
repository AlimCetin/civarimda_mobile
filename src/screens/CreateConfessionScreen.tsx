import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useToast } from '../context/ToastContext';
import { confessionService, ConfessionRulesResponse } from '../services/confessionService';
import { locationService } from '../services/locationService';

export const CreateConfessionScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<any>();
  const { showToast } = useToast();
  const [text, setText] = useState('');
  const [city, setCity] = useState<string>(route.params?.city || '');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [rulesInfo, setRulesInfo] = useState<ConfessionRulesResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    confessionService
      .getRules()
      .then(setRulesInfo)
      .catch(() => {});

    locationService
      .getLocationData()
      .then((loc) => {
        if (loc?.city && !city) setCity(loc.city);
        if (loc?.latitude && loc?.longitude) {
          setCoords({ lat: loc.latitude, lng: loc.longitude });
        }
      })
      .catch(() => {});
  }, []);

  const handleCreate = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      showToast('Lütfen bir itiraf yazın.', 'warning');
      return;
    }
    if (trimmed.length < (rulesInfo?.minLength || 10)) {
      showToast(`İtiraf en az ${rulesInfo?.minLength || 10} karakter olmalıdır.`, 'warning');
      return;
    }
    if (!city.trim()) {
      showToast('Bölge / şehir bilgisi zorunludur.', 'warning');
      return;
    }

    try {
      setLoading(true);
      await confessionService.createConfession({
        text: trimmed,
        city: city.trim(),
        latitude: coords?.lat,
        longitude: coords?.lng,
      });
      showToast('Bölgesel itirafınız anonim olarak paylaşıldı.', 'success');
      navigation.goBack();
    } catch (error: any) {
      const msg = error?.response?.data?.message || 'İtiraf paylaşılırken bir sorun oluştu.';
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const remaining = rulesInfo?.remainingToday ?? 3;
  const maxLength = rulesInfo?.maxLength ?? 1000;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.cancelText}>İptal</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Bölgesel İtiraf</Text>
          <TouchableOpacity
            onPress={handleCreate}
            disabled={loading || !text.trim() || remaining <= 0}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#0095f6" />
            ) : (
              <Text
                style={[
                  styles.postText,
                  (!text.trim() || remaining <= 0) && styles.disabledText,
                ]}
              >
                Paylaş
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.infoBox}>
            <Icon name="shield-checkmark-outline" size={20} color="#0095f6" />
            <View style={{ flex: 1 }}>
              <Text style={styles.infoTitle}>
                Tamamen Anonim • Bugünkü Hak: {remaining} / {rulesInfo?.dailyLimit ?? 3}
              </Text>
              <Text style={styles.infoText}>
                Kimliğiniz hiçbir kullanıcıyla paylaşılmaz. Kurallara uymayan (küfür, telefon/e-posta/kişisel bilgi ifşası) itiraflar otomatik engellenir.
              </Text>
            </View>
          </View>

          <View style={styles.cityRow}>
            <Icon name="location-outline" size={18} color="#0095f6" />
            <TextInput
              style={styles.cityInput}
              placeholder="Bölge / Şehir (örn: İstanbul, Ankara)"
              placeholderTextColor="#94a3b8"
              value={city}
              onChangeText={setCity}
            />
          </View>

          <TextInput
            style={styles.input}
            placeholder="Bölgendeki itirafını yaz... (Telefon, e-posta, kullanıcı adı veya hakaret eklemeyin)"
            placeholderTextColor="#8e8e8e"
            multiline
            autoFocus
            value={text}
            onChangeText={setText}
            maxLength={maxLength}
          />
          <Text style={styles.charCount}>
            {text.length}/{maxLength}
          </Text>

          {rulesInfo?.rules && rulesInfo.rules.length > 0 && (
            <View style={styles.rulesCard}>
              <Text style={styles.rulesHeader}>Bölgesel İtiraf Kuralları</Text>
              {rulesInfo.rules.map((rule, idx) => (
                <Text key={idx} style={styles.ruleItem}>
                  • {rule}
                </Text>
              ))}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#dbdbdb',
  },
  headerTitle: { fontSize: 16, fontWeight: 'bold', color: '#262626' },
  cancelText: { fontSize: 16, color: '#262626' },
  postText: { fontSize: 16, fontWeight: 'bold', color: '#0095f6' },
  disabledText: { color: '#b2dffc' },
  content: { padding: 16 },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#f0f9ff',
    padding: 12,
    borderRadius: 10,
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 10,
  },
  infoTitle: { fontSize: 13, fontWeight: '700', color: '#0369a1', marginBottom: 3 },
  infoText: { fontSize: 12, color: '#0070bb', lineHeight: 17 },
  cityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 14,
    gap: 8,
  },
  cityInput: { flex: 1, fontSize: 14, color: '#0f172a' },
  input: {
    fontSize: 16,
    color: '#262626',
    textAlignVertical: 'top',
    minHeight: 160,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#fafafa',
  },
  charCount: { textAlign: 'right', color: '#8e8e8e', fontSize: 12, marginTop: 6 },
  rulesCard: {
    marginTop: 18,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 30,
  },
  rulesHeader: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 6 },
  ruleItem: { fontSize: 12, color: '#64748b', lineHeight: 18, marginBottom: 3 },
});
