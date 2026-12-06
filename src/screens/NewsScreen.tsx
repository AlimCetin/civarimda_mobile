import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  Image,
  Linking,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { newsService, RegionalNewsItem } from '../services/newsService';
import { locationService } from '../services/locationService';

export const NewsScreen: React.FC = () => {
  const [items, setItems] = useState<RegionalNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cityFilter, setCityFilter] = useState('');

  const loadNews = useCallback(
    async (customCity?: string) => {
      try {
        let targetCity = customCity;
        if (targetCity === undefined) {
          const loc = await locationService.getLocationData().catch(() => null);
          targetCity = loc?.city || '';
          if (targetCity && !cityFilter) setCityFilter(targetCity);
        }

        const res = await newsService.getNews({
          city: targetCity || undefined,
          limit: 30,
        });
        setItems(res.items || []);
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cityFilter],
  );

  useEffect(() => {
    loadNews();
  }, []);

  const getBadgeStyle = (category: RegionalNewsItem['category']) => {
    if (category === 'emergency') return { bg: '#fee2e2', text: '#b91c1c', label: 'Acil Duyuru' };
    if (category === 'announcement')
      return { bg: '#fef3c7', text: '#b45309', label: 'Önemli Duyuru' };
    return { bg: '#e0f2fe', text: '#0369a1', label: 'Bölgesel Haber' };
  };

  const openSourceLink = (url?: string | null) => {
    if (!url) return;
    if (/^https?:\/\//i.test(url)) {
      Linking.openURL(url).catch(() => {});
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.filterBar}>
        <Icon name="location-outline" size={18} color="#6b7280" />
        <TextInput
          style={styles.cityInput}
          placeholder="Şehir filtrele (örn: Ankara)"
          placeholderTextColor="#9ca3af"
          value={cityFilter}
          onChangeText={setCityFilter}
          onSubmitEditing={() => loadNews(cityFilter)}
        />
        <TouchableOpacity style={styles.filterBtn} onPress={() => loadNews(cityFilter)}>
          <Text style={styles.filterBtnText}>Filtrele</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#0095f6" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadNews(cityFilter);
              }}
            />
          }
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Icon name="newspaper-outline" size={44} color="#9ca3af" />
              <Text style={styles.emptyText}>
                Bu bölge için henüz haber veya duyuru bulunmuyor.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const badge = getBadgeStyle(item.category);
            return (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.badgeGroup}>
                    <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                    </View>
                    {item.isAutoFetched && (
                      <View style={styles.autoBadge}>
                        <Icon name="globe-outline" size={11} color="#4f46e5" />
                        <Text style={styles.autoBadgeText}>
                          {item.sourceName || 'Otomatik Web'}
                        </Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.metaRight}>
                    {item.isPinned && (
                      <Icon name="pin" size={14} color="#f59e0b" style={{ marginRight: 6 }} />
                    )}
                    <Text style={styles.scopeText}>
                      {item.scope === 'national' ? 'Türkiye Geneli' : item.city || 'Bölgesel'}
                    </Text>
                  </View>
                </View>

                {!!item.imageUrl && /^https?:\/\//i.test(item.imageUrl) && (
                  <Image source={{ uri: item.imageUrl }} style={styles.thumb} resizeMode="cover" />
                )}

                <Text style={styles.title}>{item.title}</Text>
                {!!item.summary && <Text style={styles.summary}>{item.summary}</Text>}
                {!!item.content && item.content !== item.summary && (
                  <Text style={styles.content} numberOfLines={4}>
                    {item.content}
                  </Text>
                )}

                <View style={styles.cardFooter}>
                  <Text style={styles.dateText}>
                    {new Date(item.publishedAt || item.createdAt).toLocaleDateString('tr-TR', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>

                  {!!item.sourceUrl && /^https?:\/\//i.test(item.sourceUrl) && (
                    <TouchableOpacity
                      style={styles.sourceBtn}
                      onPress={() => openSourceLink(item.sourceUrl)}
                    >
                      <Text style={styles.sourceBtnText}>Kaynağa Git</Text>
                      <Icon name="open-outline" size={14} color="#0095f6" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    gap: 8,
  },
  cityInput: { flex: 1, fontSize: 14, color: '#111827', paddingVertical: 4 },
  filterBtn: {
    backgroundColor: '#0095f6',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  filterBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  listContent: { padding: 14, gap: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  badgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  autoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#eef2ff',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  autoBadgeText: { fontSize: 10, fontWeight: '700', color: '#4f46e5' },
  metaRight: { flexDirection: 'row', alignItems: 'center' },
  scopeText: { fontSize: 11, color: '#6b7280', fontWeight: '600' },
  thumb: {
    width: '100%',
    height: 160,
    borderRadius: 10,
    marginBottom: 10,
    backgroundColor: '#f3f4f6',
  },
  title: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 4 },
  summary: { fontSize: 13, fontWeight: '600', color: '#4b5563', marginBottom: 6 },
  content: { fontSize: 14, color: '#374151', lineHeight: 20 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  dateText: { fontSize: 11, color: '#9ca3af' },
  sourceBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sourceBtnText: { fontSize: 12, fontWeight: '700', color: '#0095f6' },
  emptyBox: { alignItems: 'center', marginTop: 60, paddingHorizontal: 24 },
  emptyText: { fontSize: 14, color: '#6b7280', textAlign: 'center', marginTop: 10 },
});
