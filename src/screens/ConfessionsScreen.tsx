import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  TextInput,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useToast } from '../context/ToastContext';
import { confessionService } from '../services/confessionService';
import { locationService } from '../services/locationService';
import { adService } from '../services/adService';
import { AdCard } from '../components/AdCard';
import { CustomActionSheet, ActionSheetOption } from '../components/CustomActionSheet';
import { Confession, Post } from '../types';

export const ConfessionsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { showToast } = useToast();
  const [confessions, setConfessions] = useState<Confession[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isActionSheetVisible, setIsActionSheetVisible] = useState(false);
  const [selectedConfession, setSelectedConfession] = useState<Confession | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [activeAds, setActiveAds] = useState<Post[]>([]);
  const [cityFilter, setCityFilter] = useState<string>('');
  const [detectedCity, setDetectedCity] = useState<string>('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const loadAds = useCallback(async (city?: string) => {
    try {
      const response = await adService.getActiveAds(city || undefined);
      const ads = Array.isArray(response) ? response : response?.ads || [];
      const formattedAds = ads.map((ad: any) => ({
        ...ad,
        type: 'ad',
        adType: ad.type,
      }));
      setActiveAds(formattedAds);
    } catch (error) {
      console.error('Reklamlar yüklenemedi:', error);
    }
  }, []);

  const loadConfessions = useCallback(
    async (pageNum = 1, isRefreshing = false, explicitCity?: string) => {
      if (loading && !isRefreshing && pageNum !== 1) return;
      if (!hasMore && !isRefreshing && pageNum !== 1) return;

      try {
        if (isRefreshing) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        let targetCity = explicitCity !== undefined ? explicitCity : cityFilter;
        let currentCoords = coords;

        if (pageNum === 1 && explicitCity === undefined && !cityFilter && !detectedCity) {
          const loc = await locationService.getLocationData().catch(() => null);
          if (loc?.city) {
            targetCity = loc.city;
            setDetectedCity(loc.city);
            setCityFilter(loc.city);
          }
          if (loc?.latitude && loc?.longitude) {
            currentCoords = { lat: loc.latitude, lng: loc.longitude };
            setCoords(currentCoords);
          }
        }

        if (pageNum === 1) {
          loadAds(targetCity || detectedCity);
        }

        const data = await confessionService.getConfessions(pageNum, 20, {
          city: targetCity?.trim() || undefined,
          lat: currentCoords?.lat,
          lng: currentCoords?.lng,
        });

        if (pageNum === 1) {
          setConfessions(data);
        } else {
          setConfessions((prev) => [...prev, ...data]);
        }

        setHasMore(data.length === 20);
        setPage(pageNum);
      } catch (error) {
        console.error('İtiraflar yüklenemedi:', error);
        showToast('İtiraflar yüklenirken bir sorun oluştu.', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cityFilter, coords, detectedCity, hasMore, loadAds, loading, showToast],
  );

  useFocusEffect(
    useCallback(() => {
      loadConfessions(1, true);
    }, []),
  );

  const handleLike = async (id: string) => {
    setConfessions((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              isLiked: !c.isLiked,
              likeCount: c.isLiked ? Math.max(0, c.likeCount - 1) : c.likeCount + 1,
            }
          : c,
      ),
    );

    try {
      await confessionService.likeConfession(id);
    } catch (error) {
      console.error('Beğeni hatası:', error);
      loadConfessions(1, false);
    }
  };

  const handleOpenOptions = (confession: Confession) => {
    setSelectedConfession(confession);
    setIsActionSheetVisible(true);
  };

  const handleBlockAuthor = async () => {
    if (!selectedConfession) return;
    Alert.alert(
      'Anonim Yazarı Engelle',
      'Bu itirafın yazarını (kimliği gizli kalarak) engellemek istiyor musunuz? Paylaşımlarını bir daha görmeyeceksiniz.',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Engelle',
          style: 'destructive',
          onPress: async () => {
            try {
              await confessionService.blockAuthor(selectedConfession.id);
              setConfessions((prev) => prev.filter((c) => c.id !== selectedConfession.id));
              showToast('Yazar engellendi ve içerikleri gizlendi.', 'success');
            } catch (error: any) {
              const msg = error.response?.data?.message || 'Engelleme başarısız oldu';
              showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
            }
          },
        },
      ],
    );
  };

  const handleReportConfession = async (reason: string) => {
    if (!selectedConfession) return;
    try {
      const res = await confessionService.reportConfession(selectedConfession.id, reason);
      if (res.autoHidden) {
        setConfessions((prev) => prev.filter((c) => c.id !== selectedConfession.id));
        showToast('Şikayetiniz alındı. Çoklu şikayet nedeniyle itiraf otomatik gizlendi.', 'success');
      } else {
        showToast('Şikayetiniz moderatör ekibine iletildi.', 'success');
      }
    } catch (error: any) {
      const msg = error.response?.data?.message || 'Şikayet gönderilemedi';
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    }
  };

  const handleDeleteOwn = async () => {
    if (!selectedConfession) return;
    Alert.alert('İtirafı Sil', 'Bu itirafı kalıcı olarak silmek istiyor musunuz?', [
      { text: 'İptal', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await confessionService.deleteConfession(selectedConfession.id);
            setConfessions((prev) => prev.filter((c) => c.id !== selectedConfession.id));
            showToast('İtiraf silindi.', 'success');
          } catch (error: any) {
            showToast(error.response?.data?.message || 'Silinemedi', 'error');
          }
        },
      },
    ]);
  };

  const actionSheetOptions: ActionSheetOption[] = selectedConfession?.isMine
    ? [
        {
          label: 'İtirafımı Sil',
          destructive: true,
          onPress: handleDeleteOwn,
        },
      ]
    : [
        {
          label: 'Anonim Yazarı Engelle',
          onPress: handleBlockAuthor,
        },
        {
          label: 'Şikayet Et: Hakaret / Küfür / Taciz',
          destructive: true,
          onPress: () => handleReportConfession('Hakaret, küfür veya taciz içeriyor'),
        },
        {
          label: 'Şikayet Et: Kişisel Bilgi / İfşa',
          destructive: true,
          onPress: () => handleReportConfession('Kişisel bilgi veya izinsiz ifşa içeriyor'),
        },
        {
          label: 'Şikayet Et: Spam / Reklam',
          destructive: true,
          onPress: () => handleReportConfession('Spam veya uygunsuz reklam'),
        },
      ];

  const renderItem = ({ item }: { item: any }) => {
    if (item.type === 'ad') {
      return <AdCard ad={item} />;
    }

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.anonymousContainer}>
            <Icon name="person-circle-outline" size={32} color="#757575" />
            <View>
              <Text style={styles.anonymousText}>
                {item.isMine ? 'Anonim (Siz)' : 'Anonim'}
              </Text>
              {!!item.city && (
                <View style={styles.cityRow}>
                  <Icon name="location-outline" size={12} color="#0095f6" />
                  <Text style={styles.cityText}>
                    {item.city}
                    {typeof item.distance === 'number' ? ` • ${item.distance.toFixed(1)} km` : ''}
                  </Text>
                </View>
              )}
            </View>
          </View>
          <TouchableOpacity onPress={() => handleOpenOptions(item)}>
            <Icon name="ellipsis-horizontal" size={20} color="#757575" />
          </TouchableOpacity>
        </View>

        <Text style={styles.text}>{item.text}</Text>

        <View style={styles.cardFooter}>
          <View style={styles.footerLeft}>
            <TouchableOpacity style={styles.actionButton} onPress={() => handleLike(item.id)}>
              <Icon
                name={item.isLiked ? 'heart' : 'heart-outline'}
                size={24}
                color={item.isLiked ? '#ed4956' : '#262626'}
              />
              <Text style={styles.actionText}>{item.likeCount}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => navigation.navigate('ConfessionComments', { confessionId: item.id })}
            >
              <Icon name="chatbubble-outline" size={22} color="#262626" />
              <Text style={styles.actionText}>{item.commentCount}</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.date}>
            {new Date(item.createdAt).toLocaleDateString('tr-TR')}
          </Text>
        </View>
      </View>
    );
  };

  const getInterleavedData = () => {
    const combinedData: any[] = [];
    confessions.forEach((confession, index) => {
      combinedData.push(confession);
      if ((index + 1) % 5 === 0 && activeAds.length > 0) {
        const adIndex = Math.floor(index / 5) % activeAds.length;
        combinedData.push(activeAds[adIndex]);
      }
    });
    return combinedData;
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.screenHeader}>
        <View style={styles.cityFilterBox}>
          <Icon name="location-outline" size={16} color="#0095f6" />
          <TextInput
            style={styles.cityInput}
            placeholder="Bölge / Şehir (Tümü için boş)"
            placeholderTextColor="#9ca3af"
            value={cityFilter}
            onChangeText={setCityFilter}
            onSubmitEditing={() => loadConfessions(1, true, cityFilter)}
          />
          {!!cityFilter && (
            <TouchableOpacity
              onPress={() => {
                setCityFilter('');
                loadConfessions(1, true, '');
              }}
            >
              <Icon name="close-circle" size={16} color="#9ca3af" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={styles.createButton}
          onPress={() => navigation.navigate('CreateConfession', { city: cityFilter || detectedCity })}
        >
          <Icon name="add-circle-outline" size={18} color="#fff" />
          <Text style={styles.createButtonText}>İtiraf Et</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={getInterleavedData()}
        renderItem={renderItem}
        keyExtractor={(item, index) => (item.type === 'ad' ? `ad-${item.id}-${index}` : item.id)}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadConfessions(1, true, cityFilter)}
          />
        }
        onEndReached={() => loadConfessions(page + 1)}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyContainer}>
              <Icon name="chatbubbles-outline" size={44} color="#cbd5e1" />
              <Text style={styles.emptyText}>
                {cityFilter
                  ? `${cityFilter} bölgesinde henüz itiraf yok.`
                  : 'Henüz hiç itiraf yok.'}
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          loading && page !== 1 ? (
            <ActivityIndicator style={{ padding: 20 }} color="#0095f6" />
          ) : null
        }
      />
      <CustomActionSheet
        isVisible={isActionSheetVisible}
        onClose={() => setIsActionSheetVisible(false)}
        options={actionSheetOptions}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fafafa',
  },
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#efefef',
  },
  cityFilterBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 38,
    gap: 6,
  },
  cityInput: {
    flex: 1,
    fontSize: 13,
    color: '#111827',
    paddingVertical: 0,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0095f6',
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 10,
    gap: 4,
  },
  createButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  card: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  anonymousContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  anonymousText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#262626',
  },
  cityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  cityText: {
    fontSize: 11,
    color: '#0095f6',
    fontWeight: '600',
  },
  text: {
    fontSize: 15,
    color: '#262626',
    lineHeight: 22,
    marginBottom: 14,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#efefef',
    paddingTop: 10,
  },
  footerLeft: {
    flexDirection: 'row',
    gap: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#262626',
  },
  date: {
    fontSize: 12,
    color: '#8e8e8e',
  },
  emptyContainer: {
    padding: 48,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 15,
    color: '#8e8e8e',
    textAlign: 'center',
  },
});
