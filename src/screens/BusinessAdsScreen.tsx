import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Linking,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { adService } from '../services/adService';
import { authService } from '../services/authService';
import { userService } from '../services/userService';
import { useToast } from '../context/ToastContext';

interface AdPackageItem {
  id: string;
  name: string;
  description: string;
  scope: 'national' | 'regional';
  durationDays: number;
  maxImpressions: number;
  price: number;
  currency: string;
}

interface BusinessAdItem {
  id: string;
  title: string;
  status: string;
  scope: 'national' | 'regional';
  city?: string | null;
  isFreeTier?: boolean;
  impressionCount: number;
  maxImpressions: number;
  clickCount: number;
  endDate: string;
}

interface FreePolicyState {
  durationDays: number;
  maxImpressions: number;
  limitPerBusiness: number;
  usedFreeAds: number;
  remainingFreeAds: number;
}

export const BusinessAdsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { showToast } = useToast();

  const [currentUser, setCurrentUser] = useState<Record<string, any> | null>(
    () => authService.getCurrentUser() as Record<string, any> | null,
  );
  const [loading, setLoading] = useState(true);
  const [hasUsedFreeAd, setHasUsedFreeAd] = useState(false);
  const [freePolicy, setFreePolicy] = useState<FreePolicyState>({
    durationDays: 7,
    maxImpressions: 500,
    limitPerBusiness: 1,
    usedFreeAds: 0,
    remainingFreeAds: 1,
  });
  const [availableCredits, setAvailableCredits] = useState(0);
  const [purchases, setPurchases] = useState<Array<{ id: string; packageId: string }>>([]);
  const [myAds, setMyAds] = useState<BusinessAdItem[]>([]);
  const [packages, setPackages] = useState<AdPackageItem[]>([]);
  const [pendingPurchaseId, setPendingPurchaseId] = useState<string | null>(null);

  // Reklam yayınlama modalı
  const [modalVisible, setModalVisible] = useState(false);
  const [publishMode, setPublishMode] = useState<'free' | 'paid'>('free');
  const [selectedPurchaseId, setSelectedPurchaseId] = useState('');
  const [title, setTitle] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<'regional' | 'national'>('regional');
  const [city, setCity] = useState(currentUser?.businessCity || '');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const freshUser: any = await userService.getUser('me').catch(() => currentUser);
      if (freshUser) {
        setCurrentUser(freshUser);
        authService.setCurrentUser(freshUser);
        if (!city && freshUser.businessCity) setCity(freshUser.businessCity);
      }

      if (!freshUser?.isBusiness) {
        navigation.replace('BusinessSetup');
        return;
      }

      const [myRes, pkgRes] = await Promise.all([
        adService.getMyBusinessAds(),
        adService.getPackages(),
      ]);

      setHasUsedFreeAd(!!myRes.hasUsedFreeAd);
      if (myRes.freeTierPolicy) {
        setFreePolicy({
          durationDays: myRes.freeTierPolicy.durationDays ?? 7,
          maxImpressions: myRes.freeTierPolicy.maxImpressions ?? 500,
          limitPerBusiness: myRes.freeTierPolicy.limitPerBusiness ?? 1,
          usedFreeAds: myRes.freeTierPolicy.usedFreeAds ?? (myRes.hasUsedFreeAd ? 1 : 0),
          remainingFreeAds: myRes.freeTierPolicy.remainingFreeAds ?? (myRes.hasUsedFreeAd ? 0 : 1),
        });
      }
      setAvailableCredits(myRes.availableCredits || 0);
      setPurchases(myRes.purchases || []);
      setMyAds(myRes.ads || []);
      setPackages(pkgRes || []);
    } catch {
      showToast('Reklam verileri yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [navigation, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePurchase = async (pkg: AdPackageItem) => {
    try {
      const res = await adService.initiatePaymentCheckout(pkg.id);
      const checkout = res?.checkout;
      const purchaseId = res?.purchaseId;

      if (checkout?.checkoutUrl) {
        setPendingPurchaseId(purchaseId);
        await Linking.openURL(checkout.checkoutUrl);
        Alert.alert(
          'Ödeme Sayfası Açıldı',
          'İyzico ödeme işlemini tamamladıktan sonra "Ödemeyi Kontrol Et" butonuna basarak kredinizi aktif edebilirsiniz.',
        );
      } else if (checkout?.provider === 'mock' && purchaseId) {
        Alert.alert(
          'Test (Sandbox) Ödemesi',
          `${pkg.name} (${Number(pkg.price).toLocaleString('tr-TR')} ${pkg.currency}) için test ödemesini onaylıyor musunuz?`,
          [
            { text: 'İptal', style: 'cancel' },
            {
              text: 'Test Ödemesini Onayla',
              onPress: async () => {
                try {
                  await adService.completeSandboxCheckout(purchaseId);
                  showToast(`${pkg.name} kredisi hesabınıza eklendi!`, 'success');
                  await loadData();
                  setPublishMode('paid');
                  setSelectedPurchaseId(purchaseId);
                  setScope(pkg.scope);
                  setModalVisible(true);
                } catch (err: any) {
                  const msg = err?.response?.data?.message || 'Test ödemesi tamamlanamadı.';
                  showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
                }
              },
            },
          ],
        );
      } else {
        showToast('Ödeme oturumu başlatılamadı.', 'error');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Ödeme başlatılamadı.';
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    }
  };

  const handleCheckPendingPayment = async () => {
    if (!pendingPurchaseId) return;
    try {
      const statusRes = await adService.getPurchaseStatus(pendingPurchaseId);
      if (statusRes?.paymentStatus === 'paid') {
        setPendingPurchaseId(null);
        showToast('Ödemeniz onaylandı! Krediniz hesabınıza tanımlandı.', 'success');
        await loadData();
      } else {
        showToast('Ödeme henüz onaylanmadı. İşlemi tamamladıysanız tekrar deneyin.', 'warning');
      }
    } catch {
      showToast('Ödeme durumu kontrol edilemedi.', 'error');
    }
  };

  const openPaidPublishModal = () => {
    const firstPurchase = purchases[0];
    if (!firstPurchase) return;
    const matchedPkg = packages.find((p) => p.id === firstPurchase.packageId);
    setPublishMode('paid');
    setSelectedPurchaseId(firstPurchase.id);
    setScope(matchedPkg?.scope || 'regional');
    setModalVisible(true);
  };

  const handlePublishAd = async () => {
    if (!title.trim() || !mediaUrl.trim() || !linkUrl.trim()) {
      showToast('Başlık, medya URL ve hedef bağlantı zorunludur.', 'warning');
      return;
    }
    if (scope === 'regional' && !city.trim()) {
      showToast('Bölgesel reklam için şehir belirtmelisiniz.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      if (publishMode === 'free') {
        const created = await adService.createFreeBusinessAd({
          title: title.trim(),
          type: 'image',
          mediaUrl: mediaUrl.trim(),
          linkUrl: linkUrl.trim(),
          description: description.trim() || undefined,
          scope,
          city: scope === 'regional' ? city.trim() : undefined,
        });
        const isPending = created?.status === 'pending_review';
        showToast(
          isPending
            ? `Ücretsiz reklamınız (${freePolicy.durationDays} gün / ${freePolicy.maxImpressions} görüntülenme) yönetici onayına gönderildi!`
            : `Ücretsiz reklamınız (${freePolicy.durationDays} gün / ${freePolicy.maxImpressions} görüntülenme) yayında!`,
          'success',
        );
      } else {
        await adService.createPaidBusinessAd({
          purchaseId: selectedPurchaseId || purchases[0]?.id,
          title: title.trim(),
          type: 'image',
          mediaUrl: mediaUrl.trim(),
          linkUrl: linkUrl.trim(),
          description: description.trim() || undefined,
          scope,
          city: scope === 'regional' ? city.trim() : undefined,
        });
        showToast('Paket reklamınız yayınlandı!', 'success');
      }
      setModalVisible(false);
      setTitle('');
      setMediaUrl('');
      setLinkUrl('');
      setDescription('');
      await loadData();
    } catch (err: any) {
      const msg = err?.response?.data?.message || (err instanceof Error ? err.message : 'Reklam yayınlanamadı.');
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <ActivityIndicator size="large" color="#0095f6" style={{ marginTop: 60 }} />;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* İşletme Özeti */}
      <View style={styles.businessBanner}>
        <Icon name="storefront" size={24} color="#0095f6" />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.businessName}>{currentUser?.businessName}</Text>
          <Text style={styles.businessMeta}>
            {currentUser?.businessCategory} • {currentUser?.businessCity}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <TouchableOpacity onPress={() => navigation.navigate('BusinessQr')}>
            <Icon name="qr-code-outline" size={22} color="#0095f6" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate('BusinessSetup')}>
            <Text style={styles.editLink}>Düzenle</Text>
          </TouchableOpacity>
        </View>
      </View>

      {pendingPurchaseId && (
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: '#f59e0b', marginTop: 0, marginBottom: 12 }]}
          onPress={handleCheckPendingPayment}
        >
          <Text style={styles.primaryBtnText}>Bekleyen Ödemeyi Kontrol Et</Text>
        </TouchableOpacity>
      )}

      {/* Dinamik DB Politikasına Bağlı Ücretsiz Reklam Kartı */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Ücretsiz İşletme Reklamı</Text>
          <View style={[styles.badge, { backgroundColor: hasUsedFreeAd ? '#f3f4f6' : '#dcfce7' }]}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: hasUsedFreeAd ? '#6b7280' : '#15803d' }}>
              {hasUsedFreeAd
                ? 'Hak Doldu'
                : `${freePolicy.remainingFreeAds} / ${freePolicy.limitPerBusiness} Hak Mevcut`}
            </Text>
          </View>
        </View>
        <Text style={styles.mutedText}>
          Her işletme {freePolicy.limitPerBusiness} adet ücretsiz reklam ({freePolicy.durationDays} gün ve{' '}
          {freePolicy.maxImpressions.toLocaleString('tr-TR')} görüntülenme limitli) yayınlayabilir. Kota veya süre dolduğunda reklam otomatik kalkar.
        </Text>
        {!hasUsedFreeAd && (
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => {
              setPublishMode('free');
              setScope('regional');
              setModalVisible(true);
            }}
          >
            <Text style={styles.primaryBtnText}>Ücretsiz Reklam Yayınla</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Paket Sistemi */}
      <Text style={styles.heading}>
        Reklam Paketleri {availableCredits > 0 ? `(${availableCredits} Kredi Mevcut)` : ''}
      </Text>
      {availableCredits > 0 && purchases[0] && (
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: '#10b981', marginBottom: 12 }]}
          onPress={openPaidPublishModal}
        >
          <Text style={styles.primaryBtnText}>Mevcut Paket Kredisiyle Reklam Yayınla</Text>
        </TouchableOpacity>
      )}

      {packages.map((pkg) => (
        <View key={pkg.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.pkgName}>{pkg.name}</Text>
            <Text style={styles.pkgPrice}>
              {Number(pkg.price).toLocaleString('tr-TR')} {pkg.currency}
            </Text>
          </View>
          <Text style={styles.mutedText}>{pkg.description}</Text>
          <Text style={styles.pkgMeta}>
            {pkg.scope === 'national' ? 'Türkiye Geneli' : 'Bölgesel'} • {pkg.durationDays} Gün •{' '}
            {pkg.maxImpressions.toLocaleString('tr-TR')} Görüntülenme
          </Text>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => handlePurchase(pkg)}>
            <Text style={styles.secondaryBtnText}>Güvenli Ödeme ile Satın Al</Text>
          </TouchableOpacity>
        </View>
      ))}

      {/* Reklamlarım */}
      <Text style={styles.heading}>Yayınladığım Reklamlar ({myAds.length})</Text>
      {myAds.map((ad) => {
        const pct =
          ad.maxImpressions > 0 ? Math.min(100, Math.round((ad.impressionCount / ad.maxImpressions) * 100)) : 0;
        return (
          <View key={ad.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.pkgName}>{ad.title}</Text>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color:
                    ad.status === 'active'
                      ? '#10b981'
                      : ad.status === 'pending_review'
                      ? '#f59e0b'
                      : '#6b7280',
                }}
              >
                {ad.status === 'pending_review' ? 'ONAY BEKLİYOR' : ad.status.toUpperCase()}
              </Text>
            </View>
            <Text style={styles.pkgMeta}>
              {ad.scope === 'regional' ? `Bölgesel (${ad.city})` : 'Ulusal'} •{' '}
              {ad.isFreeTier ? 'Ücretsiz Hak' : 'Paket'}
            </Text>
            <Text style={styles.mutedText}>
              Görüntülenme: {ad.impressionCount} / {ad.maxImpressions || '∞'} • Tıklama: {ad.clickCount}
            </Text>
            {ad.maxImpressions > 0 && (
              <View style={styles.progressBg}>
                <View style={[styles.progressFill, { width: `${pct}%` }]} />
              </View>
            )}
          </View>
        );
      })}

      {/* Reklam Yayınlama Modalı */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              {publishMode === 'free'
                ? `Ücretsiz Reklam (${freePolicy.durationDays} Gün / ${freePolicy.maxImpressions})`
                : 'Paket Reklamı Yayınla'}
            </Text>
            <TextInput style={styles.input} placeholder="Reklam Başlığı *" value={title} onChangeText={setTitle} />
            <TextInput
              style={styles.input}
              placeholder="Görsel URL (https://...) *"
              value={mediaUrl}
              onChangeText={setMediaUrl}
            />
            <TextInput
              style={styles.input}
              placeholder="Hedef Link (https://...) *"
              value={linkUrl}
              onChangeText={setLinkUrl}
            />
            <TextInput
              style={styles.input}
              placeholder="Açıklama (Opsiyonel)"
              value={description}
              onChangeText={setDescription}
            />

            {publishMode === 'free' && (
              <View style={styles.scopeRow}>
                <TouchableOpacity
                  style={[styles.scopeBtn, scope === 'regional' && styles.scopeBtnActive]}
                  onPress={() => setScope('regional')}
                >
                  <Text style={scope === 'regional' ? styles.scopeTextActive : styles.scopeText}>
                    Bölgesel
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.scopeBtn, scope === 'national' && styles.scopeBtnActive]}
                  onPress={() => setScope('national')}
                >
                  <Text style={scope === 'national' ? styles.scopeTextActive : styles.scopeText}>
                    Ulusal
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {scope === 'regional' && (
              <TextInput style={styles.input} placeholder="Hedef Şehir *" value={city} onChangeText={setCity} />
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={{ color: '#374151', fontWeight: '600' }}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handlePublishAd} disabled={submitting}>
                <Text style={{ color: '#fff', fontWeight: '700' }}>
                  {submitting ? 'Yayınlanıyor...' : 'Yayınla'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: 14, paddingBottom: 40 },
  businessBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 14,
  },
  businessName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  businessMeta: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  editLink: { fontSize: 13, fontWeight: '600', color: '#0095f6' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 12,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  heading: { fontSize: 16, fontWeight: '700', color: '#111827', marginTop: 8, marginBottom: 10 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  mutedText: { fontSize: 13, color: '#6b7280', lineHeight: 18 },
  pkgName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  pkgPrice: { fontSize: 16, fontWeight: '800', color: '#10b981' },
  pkgMeta: { fontSize: 12, color: '#4b5563', marginTop: 6, fontWeight: '600' },
  primaryBtn: { backgroundColor: '#0095f6', paddingVertical: 12, borderRadius: 10, alignItems: 'center', marginTop: 12 },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  secondaryBtn: { borderWidth: 1, borderColor: '#0095f6', paddingVertical: 10, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  secondaryBtnText: { color: '#0095f6', fontWeight: '700', fontSize: 13 },
  progressBg: { height: 6, backgroundColor: '#e5e7eb', borderRadius: 3, marginTop: 8, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#0095f6' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 16 },
  modalBox: { backgroundColor: '#fff', borderRadius: 14, padding: 16, gap: 10 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#111827', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  scopeRow: { flexDirection: 'row', gap: 8 },
  scopeBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  scopeBtnActive: { backgroundColor: '#0095f6', borderColor: '#0095f6' },
  scopeText: { color: '#374151', fontWeight: '600' },
  scopeTextActive: { color: '#fff', fontWeight: '700' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  confirmBtn: { backgroundColor: '#0095f6', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8 },
});
