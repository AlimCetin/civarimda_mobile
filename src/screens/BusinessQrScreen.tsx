import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Image,
  Linking,
  Share,
  RefreshControl,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useToast } from '../context/ToastContext';
import { referralService, BusinessQrDashboard } from '../services/referralService';
import { userService } from '../services/userService';
import { authService } from '../services/authService';

export const BusinessQrScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { showToast } = useToast();
  const [dashboard, setDashboard] = useState<BusinessQrDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [needsBusiness, setNeedsBusiness] = useState(false);

  const loadQr = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const me = await userService.getCurrentUser().catch(() => authService.getCurrentUser());
      if (me) authService.setCurrentUser(me);

      if (!me?.isBusiness || !me?.businessName) {
        setNeedsBusiness(true);
        setDashboard(null);
        return;
      }

      setNeedsBusiness(false);
      const data = await referralService.getMyQr();
      setDashboard(data);
    } catch (error: any) {
      const msg = error?.response?.data?.message || 'QR kod bilgileri yüklenemedi.';
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      loadQr(false);
    }, [loadQr]),
  );

  const handleShare = async () => {
    if (!dashboard) return;
    try {
      await Share.share({
        message: `${dashboard.businessName} sizi Civarımda'ya davet ediyor! Özel indirimleri görmek ve uygulamayı indirmek için tıklayın: ${dashboard.shareUrl} (Davet Kodu: ${dashboard.code})`,
      });
    } catch {
      // Kullanıcı iptal etti
    }
  };

  const handleOpenPoster = () => {
    if (!dashboard?.posterUrl) return;
    Linking.openURL(dashboard.posterUrl).catch(() => {
      showToast('Afiş bağlantısı açılamadı.', 'error');
    });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0095f6" />
      </View>
    );
  }

  if (needsBusiness) {
    return (
      <View style={styles.center}>
        <Icon name="qr-code-outline" size={64} color="#0095f6" />
        <Text style={styles.emptyTitle}>İşletmeye Özel QR Kod & Ödül Sistemi</Text>
        <Text style={styles.emptyDesc}>
          Kapınıza asacağınız özel QR afişi oluşturmak ve sisteme kazandırdığınız kullanıcılarla ücretsiz reklam / gelir ödülü kazanmak için önce işletme profilinizi tamamlayın.
        </Text>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => navigation.navigate('BusinessSetup')}
        >
          <Text style={styles.primaryBtnText}>İşletme Profili Oluştur</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!dashboard) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyDesc}>QR verisi yüklenemedi.</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => loadQr(false)}>
          <Text style={styles.primaryBtnText}>Tekrar Dene</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const { stats } = dashboard;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => loadQr(true)} />
      }
    >
      {/* QR Kartı */}
      <View style={styles.qrCard}>
        <Text style={styles.bizTitle}>{dashboard.businessName}</Text>
        {!!dashboard.city && <Text style={styles.bizCity}>{dashboard.city}</Text>}

        <View style={styles.qrBox}>
          <Image
            source={{ uri: dashboard.qrPngDataUrl }}
            style={styles.qrImage}
            resizeMode="contain"
          />
        </View>

        <View style={styles.codePill}>
          <Text style={styles.codeLabel}>İŞLETME DAVET KODU</Text>
          <Text style={styles.codeValue}>{dashboard.code}</Text>
        </View>

        <Text style={styles.shareUrlText}>{dashboard.shareUrl}</Text>

        <View style={styles.btnRow}>
          <TouchableOpacity style={[styles.actionBtn, styles.printBtn]} onPress={handleOpenPoster}>
            <Icon name="print-outline" size={18} color="#fff" />
            <Text style={styles.actionBtnText}>Kapı Afişi / Yazdır</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.shareBtn]} onPress={handleShare}>
            <Icon name="share-social-outline" size={18} color="#0095f6" />
            <Text style={[styles.actionBtnText, { color: '#0095f6' }]}>Paylaş</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 500 Kullanıcı Ödül İlerlemesi */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Ödül Hedefi İlerlemesi</Text>
          <Text style={styles.percentText}>%{stats.progressPercent}</Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${stats.progressPercent}%` }]} />
        </View>
        <Text style={styles.progressHint}>
          Her <Text style={{ fontWeight: '700', color: '#0f172a' }}>{stats.rewardThreshold}</Text>{' '}
          doğrulanmış kullanıcıda sistem otomatik ücretsiz reklam paketi kredisi tanımlar. Sonraki hedefe ({stats.nextMilestone} kullanıcı){' '}
          <Text style={{ fontWeight: '700', color: '#0095f6' }}>
            {stats.remainingForNextReward} kişi
          </Text>{' '}
          kaldı!
        </Text>
      </View>

      {/* İstatistik Grid */}
      <View style={styles.statsGrid}>
        <View style={styles.statBox}>
          <Icon name="scan-outline" size={22} color="#6366f1" />
          <Text style={styles.statVal}>{stats.scanCount}</Text>
          <Text style={styles.statLabel}>QR Okutma</Text>
        </View>
        <View style={styles.statBox}>
          <Icon name="person-add-outline" size={22} color="#0284c7" />
          <Text style={styles.statVal}>{stats.registeredUserCount}</Text>
          <Text style={styles.statLabel}>Kayıt Olan</Text>
        </View>
        <View style={styles.statBox}>
          <Icon name="checkmark-circle-outline" size={22} color="#16a34a" />
          <Text style={styles.statVal}>{stats.verifiedUserCount}</Text>
          <Text style={styles.statLabel}>Doğrulanmış</Text>
        </View>
        <View style={styles.statBox}>
          <Icon name="gift-outline" size={22} color="#f59e0b" />
          <Text style={styles.statVal}>{stats.rewardedMilestones}</Text>
          <Text style={styles.statLabel}>Kazanılan Ödül</Text>
        </View>
      </View>

      {/* Kazanılan Ödüller */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Kazanılan Ödüller</Text>
        {dashboard.rewards.length === 0 ? (
          <Text style={styles.mutedText}>
            Henüz ödüle ulaşılmadı. Kapınıza QR afişini asarak müşterilerinizi Civarımda&apos;ya davet edin!
          </Text>
        ) : (
          dashboard.rewards.map((reward) => (
            <View key={reward.id} style={styles.rewardRow}>
              <Icon name="trophy" size={22} color="#f59e0b" />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.rewardTitle}>
                  {reward.milestoneReached} Kullanıcı Hedefi •{' '}
                  {reward.rewardType === 'free_ad_credit' ? 'Ücretsiz Reklam Kredisi' : 'Nakit Ödül'}
                </Text>
                {!!reward.note && <Text style={styles.rewardNote}>{reward.note}</Text>}
              </View>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor:
                      reward.status === 'granted' || reward.status === 'paid'
                        ? '#dcfce7'
                        : '#fef3c7',
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    color:
                      reward.status === 'granted' || reward.status === 'paid'
                        ? '#15803d'
                        : '#b45309',
                  }}
                >
                  {reward.status === 'granted'
                    ? 'Tanımlandı'
                    : reward.status === 'paid'
                      ? 'Ödendi'
                      : 'Bekliyor'}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, paddingBottom: 32 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
    backgroundColor: '#f8fafc',
  },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: '#0f172a', marginTop: 14, textAlign: 'center' },
  emptyDesc: { fontSize: 14, color: '#64748b', textAlign: 'center', marginTop: 8, lineHeight: 20 },
  primaryBtn: {
    marginTop: 20,
    backgroundColor: '#0095f6',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  qrCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  bizTitle: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  bizCity: { fontSize: 13, color: '#64748b', marginTop: 2, marginBottom: 14 },
  qrBox: {
    padding: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#0095f6',
    borderStyle: 'dashed',
    backgroundColor: '#fff',
    marginVertical: 10,
  },
  qrImage: { width: 210, height: 210 },
  codePill: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  codeLabel: { fontSize: 10, fontWeight: '700', color: '#64748b', letterSpacing: 1 },
  codeValue: { fontSize: 20, fontWeight: '800', color: '#0f172a', letterSpacing: 2, marginTop: 2 },
  shareUrlText: { fontSize: 12, color: '#64748b', marginTop: 8 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 16, width: '100%' },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 6,
  },
  printBtn: { backgroundColor: '#0f172a' },
  shareBtn: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe' },
  actionBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  percentText: { fontSize: 15, fontWeight: '800', color: '#0095f6' },
  progressTrack: {
    height: 10,
    backgroundColor: '#e2e8f0',
    borderRadius: 99,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: { height: '100%', backgroundColor: '#0095f6', borderRadius: 99 },
  progressHint: { fontSize: 13, color: '#475569', lineHeight: 19 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  statBox: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statVal: { fontSize: 22, fontWeight: '800', color: '#0f172a', marginTop: 6 },
  statLabel: { fontSize: 12, color: '#64748b', marginTop: 2 },
  mutedText: { fontSize: 13, color: '#64748b', lineHeight: 19 },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  rewardTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  rewardNote: { fontSize: 12, color: '#64748b', marginTop: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
});
