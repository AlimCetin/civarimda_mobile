import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Alert,
  RefreshControl,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { campaignService } from '../services/campaignService';
import { locationService } from '../services/locationService';
import { authService } from '../services/authService';
import { CampaignCard } from '../components/CampaignCard';
import { RadiusSelector } from '../components/RadiusSelector';
import { SkeletonCard } from '../components/SkeletonCard';
import { useToast } from '../context/ToastContext';
import Icon from 'react-native-vector-icons/Ionicons';

export const CampaignsScreen = () => {
  const { showToast } = useToast();
  const currentUser: any = authService.getCurrentUser();
  const isBusiness = Boolean(currentUser?.isBusiness || ['admin', 'super_admin', 'moderator'].includes(currentUser?.role || ''));

  const [activeTab, setActiveTab] = useState<'deals' | 'my_codes'>('deals');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [myCodes, setMyCodes] = useState<any[]>([]);
  const [city, setCity] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [radius, setRadius] = useState<number | null>(() => locationService.getSelectedRadius());

  // İşletme kod doğrulama (redeem) modalı
  const [redeemModalVisible, setRedeemModalVisible] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);

  const loadData = useCallback(
    async (currentRadius: number | null = radius, isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        const [currentCoords, detectedCity] = await Promise.all([
          locationService.getCurrentCoords(),
          locationService.getCurrentCity(),
        ]);

        setCoords(currentCoords);
        setCity(detectedCity);

        const [campaignsData, codesData] = await Promise.all([
          campaignService.getCampaigns({
            city: detectedCity,
            lat: currentCoords?.latitude,
            lng: currentCoords?.longitude,
            radius: currentRadius,
          }),
          campaignService.getMyCodes().catch(() => []),
        ]);

        setCampaigns(campaignsData || []);
        setMyCodes(Array.isArray(codesData) ? codesData : []);
      } catch (error) {
        console.error('Campaigns loadData error:', error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [radius],
  );

  useEffect(() => {
    loadData(radius);
  }, []);

  const handleRadiusChange = (newRadius: number | null) => {
    setRadius(newRadius);
    loadData(newRadius);
  };

  const handleIncreaseRadius = () => {
    const nextRadius = radius === null ? null : radius < 10 ? 10 : radius < 25 ? 25 : 50;
    handleRadiusChange(nextRadius);
  };

  const handleShowAllCity = () => {
    handleRadiusChange(null);
  };

  const handleClaimCode = async (campaign: any) => {
    try {
      const result = await campaignService.claimCode(campaign.id);
      Alert.alert(
        'İndirim Kodunuz Hazır!',
        `Kodunuz: ${result.code}\nBu kodu işletmede göstererek indiriminizi kullanabilirsiniz. Tüm kodlarınıza "Kodlarım" sekmesinden ulaşabilirsiniz.`,
      );
      const updatedCodes = await campaignService.getMyCodes().catch(() => []);
      setMyCodes(Array.isArray(updatedCodes) ? updatedCodes : []);
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Kod alınamadı.';
      Alert.alert('Hata', Array.isArray(msg) ? msg[0] : msg);
    }
  };

  const handleRedeemCode = async () => {
    if (!codeInput.trim()) {
      showToast('Lütfen müşteriden aldığınız CIVAR-... kodunu girin.', 'warning');
      return;
    }
    setRedeeming(true);
    try {
      const res = await campaignService.redeemCode(codeInput.trim().toUpperCase());
      showToast(
        `${res.code} doğrulandı! (${res.customerName} — %${res.discountRate || ''})`,
        'success',
      );
      setCodeInput('');
      setRedeemModalVisible(false);
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Kod doğrulanamadı.';
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    } finally {
      setRedeeming(false);
    }
  };

  const renderCampaignItem = ({ item }: { item: any }) => (
    <CampaignCard item={item} onClaim={handleClaimCode} hideOptions={true} />
  );

  const renderMyCodeItem = ({ item }: { item: any }) => (
    <View style={styles.codeCard}>
      <View style={styles.codeCardTop}>
        <Text style={styles.codeText}>{item.code}</Text>
        <View
          style={[
            styles.codeBadge,
            { backgroundColor: item.isRedeemed ? '#E5E7EB' : '#DCFCE7' },
          ]}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: item.isRedeemed ? '#4B5563' : '#15803D',
            }}
          >
            {item.isRedeemed ? 'Kullanıldı' : 'Aktif'}
          </Text>
        </View>
      </View>
      <Text style={styles.codeTitle}>{item.campaign?.title || 'İndirim Kampanyası'}</Text>
      <Text style={styles.codeSub}>
        {item.campaign?.businessName || 'İşletme'}
        {item.campaign?.discountRate ? ` • %${item.campaign.discountRate} İndirim` : ''}
      </Text>
      <Text style={styles.codeDate}>
        Alınma: {new Date(item.createdAt).toLocaleDateString('tr-TR')}
        {item.redeemedAt
          ? ` • Kullanım: ${new Date(item.redeemedAt).toLocaleDateString('tr-TR')}`
          : ''}
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Üst Sekme Çubuğu: Fırsatlar / Kodlarım + İşletme Kod Doğrula */}
      <View style={styles.topTabs}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'deals' && styles.tabBtnActive]}
          onPress={() => setActiveTab('deals')}
        >
          <Icon
            name="pricetags-outline"
            size={15}
            color={activeTab === 'deals' ? '#fff' : '#374151'}
          />
          <Text style={[styles.tabText, activeTab === 'deals' && styles.tabTextActive]}>
            İndirimler
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'my_codes' && styles.tabBtnActive]}
          onPress={() => setActiveTab('my_codes')}
        >
          <Icon
            name="ticket-outline"
            size={15}
            color={activeTab === 'my_codes' ? '#fff' : '#374151'}
          />
          <Text style={[styles.tabText, activeTab === 'my_codes' && styles.tabTextActive]}>
            Kodlarım ({myCodes.length})
          </Text>
        </TouchableOpacity>

        {isBusiness && (
          <TouchableOpacity
            style={styles.redeemTriggerBtn}
            onPress={() => setRedeemModalVisible(true)}
          >
            <Icon name="checkmark-done-outline" size={16} color="#059669" />
            <Text style={styles.redeemTriggerText}>Kod Doğrula</Text>
          </TouchableOpacity>
        )}
      </View>

      {activeTab === 'deals' ? (
        <>
          <View style={styles.cityBar}>
            <View style={styles.cityLeft}>
              <Icon name="location-sharp" size={17} color="#007AFF" />
              <Text style={styles.cityText}>{city || 'Konum Tespit Edilemedi'}</Text>
              {coords ? <View style={styles.gpsActiveDot} /> : null}
            </View>
            <TouchableOpacity
              onPress={() => loadData(radius, true)}
              style={styles.refreshButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon name="refresh" size={19} color="#374151" />
            </TouchableOpacity>
          </View>

          <RadiusSelector selectedRadius={radius} onRadiusChange={handleRadiusChange} />

          {loading ? (
            <View style={styles.skeletonContainer}>
              <SkeletonCard type="campaign" />
              <SkeletonCard type="campaign" />
              <SkeletonCard type="campaign" />
            </View>
          ) : (
            <FlatList
              data={campaigns}
              renderItem={renderCampaignItem}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.list}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => loadData(radius, true)}
                  colors={['#007AFF']}
                />
              }
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <View style={styles.emptyIconCircle}>
                    <Icon name="pricetags-outline" size={38} color="#9CA3AF" />
                  </View>
                  <Text style={styles.emptyTitle}>
                    {radius
                      ? `${radius} km çapında kampanya bulunamadı`
                      : 'Bu şehirde henüz aktif kampanya yok'}
                  </Text>
                  <Text style={styles.emptySubtitle}>
                    {radius
                      ? 'Arama yarıçapını genişleterek çevrenizdeki işletmelerin indirim fırsatlarını keşfedin.'
                      : 'İşletmenizin kampanyasını ekleyerek civarınızdaki kullanıcılara anında ulaşın!'}
                  </Text>

                  {radius ? (
                    <View style={styles.emptyActions}>
                      <TouchableOpacity
                        onPress={handleIncreaseRadius}
                        style={styles.emptyPrimaryButton}
                      >
                        <Icon name="expand-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.emptyPrimaryButtonText}>Yarıçapı Genişlet</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={handleShowAllCity}
                        style={styles.emptySecondaryButton}
                      >
                        <Text style={styles.emptySecondaryButtonText}>Tüm Şehri Göster</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              }
            />
          )}
        </>
      ) : (
        <FlatList
          data={myCodes}
          renderItem={renderMyCodeItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadData(radius, true)}
              colors={['#007AFF']}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Icon name="ticket-outline" size={48} color="#9CA3AF" />
              <Text style={[styles.emptyTitle, { marginTop: 12 }]}>Henüz İndirim Kodunuz Yok</Text>
              <Text style={styles.emptySubtitle}>
                İndirimler sekmesinden beğendiğiniz kampanyaların "Kodu Al" butonuna basarak kod alabilirsiniz.
              </Text>
            </View>
          }
        />
      )}

      {/* İşletme İndirim Kodu Doğrulama Modalı */}
      <Modal visible={redeemModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Müşteri İndirim Kodu Doğrula</Text>
            <Text style={styles.modalDesc}>
              Müşterinin gösterdiği CIVAR-XXXXXX kodunu girerek indirimi onaylayın ve kullanıldı olarak işaretleyin.
            </Text>
            <TextInput
              style={styles.codeInput}
              placeholder="Örn: CIVAR-4A9F2C"
              autoCapitalize="characters"
              value={codeInput}
              onChangeText={setCodeInput}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setRedeemModalVisible(false)}
              >
                <Text style={{ color: '#374151', fontWeight: '600' }}>İptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleRedeemCode}
                disabled={redeeming}
              >
                {redeeming ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={{ color: '#fff', fontWeight: '700' }}>Doğrula ve Kullan</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  topTabs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
  },
  tabBtnActive: { backgroundColor: '#0095f6' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  tabTextActive: { color: '#FFFFFF' },
  redeemTriggerBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  redeemTriggerText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  cityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  cityLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  cityText: { fontWeight: '700', fontSize: 14, marginLeft: 6, color: '#111827' },
  gpsActiveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
    marginLeft: 8,
  },
  refreshButton: { padding: 4 },
  skeletonContainer: { flex: 1, paddingTop: 8 },
  list: { paddingVertical: 8 },
  codeCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  codeCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  codeText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: 1,
  },
  codeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  codeTitle: { fontSize: 15, fontWeight: '700', color: '#1F2937' },
  codeSub: { fontSize: 13, color: '#4B5563', marginTop: 2 },
  codeDate: { fontSize: 11, color: '#9CA3AF', marginTop: 6 },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingTop: 60,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2937',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  emptyActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emptyPrimaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  emptyPrimaryButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', marginLeft: 6 },
  emptySecondaryButton: {
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  emptySecondaryButtonText: { color: '#374151', fontSize: 13, fontWeight: '600' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: '#fff', borderRadius: 14, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#111827', marginBottom: 6 },
  modalDesc: { fontSize: 13, color: '#6B7280', marginBottom: 14, lineHeight: 18 },
  codeInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 16,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  modalCancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  modalConfirmBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
});
