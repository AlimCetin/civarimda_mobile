import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { userService } from '../services/userService';
import { postService } from '../services/postService';
import { PostVisibility, User } from '../types';
import { useToast } from '../context/ToastContext';

const MODES: Array<{ key: PostVisibility; label: string; icon: string }> = [
  { key: 'public', label: 'Herkes', icon: 'earth-outline' },
  { key: 'followers', label: 'Takipçiler', icon: 'people-outline' },
  { key: 'selected_users', label: 'Seçtiğim Kişiler', icon: 'person-add-outline' },
  { key: 'excluded_followers', label: 'Gizle', icon: 'eye-off-outline' },
];

export const SelectHiddenFollowersScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { showToast } = useToast();
  const {
    postId,
    initialHidden,
    initialAllowed,
    initialIsPrivate,
    initialVisibility,
    mode,
  } = route.params || {};

  const resolvedInitialVisibility: PostVisibility =
    initialVisibility ||
    (initialAllowed && initialAllowed.length > 0
      ? 'selected_users'
      : initialIsPrivate
      ? initialHidden && initialHidden.length > 0
        ? 'excluded_followers'
        : 'followers'
      : 'public');

  const [visibility, setVisibility] = useState<PostVisibility>(resolvedInitialVisibility);
  const [candidates, setCandidates] = useState<User[]>([]);
  const [searchResults, setSearchResults] = useState<User[] | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [allowedUsers, setAllowedUsers] = useState<string[]>(initialAllowed || []);
  const [hiddenFollowers, setHiddenFollowers] = useState<string[]>(initialHidden || []);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadCandidates();
  }, []);

  const loadCandidates = async () => {
    try {
      setLoading(true);
      const [followersData, followingData] = await Promise.all([
        userService.getFollowers('me').catch(() => []),
        userService.getFollowing('me').catch(() => []),
      ]);
      const map = new Map<string, User>();
      [...(followersData || []), ...(followingData || [])].forEach((u: any) => {
        if (u?.id) map.set(u.id, { ...u, id: u.id });
      });
      setCandidates(Array.from(map.values()));
    } catch (error) {
      console.error('Kullanıcı listesi yüklenemedi:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (text: string) => {
    setSearchQuery(text);
    if (text.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    try {
      const found = await userService.searchUsers(text.trim());
      setSearchResults(found || []);
    } catch {
      setSearchResults([]);
    }
  };

  const isAllowMode = visibility === 'selected_users';
  const isExcludeMode = visibility === 'excluded_followers';
  const showList = isAllowMode || isExcludeMode;
  const activeIds = isAllowMode ? allowedUsers : hiddenFollowers;

  const toggleUser = (userId: string) => {
    if (isAllowMode) {
      setAllowedUsers((prev) =>
        prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
      );
    } else if (isExcludeMode) {
      setHiddenFollowers((prev) =>
        prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
      );
    }
  };

  const handleSave = async () => {
    if (visibility === 'selected_users' && allowedUsers.length === 0) {
      showToast('Lütfen en az bir kişi seçin', 'warning');
      return;
    }

    try {
      setSaving(true);
      if (postId && mode === 'post_visibility') {
        const payload = {
          visibility,
          isPrivate: visibility !== 'public',
          allowedUsers: visibility === 'selected_users' ? allowedUsers : [],
          hiddenFromFollowers: visibility === 'excluded_followers' ? hiddenFollowers : [],
        };
        await postService.updateVisibility(postId, payload);
        showToast('Görünürlük güncellendi', 'success');
        navigation.goBack();
      } else {
        navigation.navigate('Create', {
          visibility,
          allowedUsers: visibility === 'selected_users' ? allowedUsers : [],
          hiddenFromFollowers: visibility === 'excluded_followers' ? hiddenFollowers : [],
        });
      }
    } catch (e: any) {
      const msg = e?.response?.data?.message || 'Görünürlük güncellenemedi';
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const displayedList = isAllowMode && searchResults !== null ? searchResults : candidates;

  const renderUserItem = ({ item }: { item: User }) => {
    const selected = activeIds.includes(item.id);
    return (
      <TouchableOpacity
        style={styles.followerItem}
        onPress={() => toggleUser(item.id)}
        activeOpacity={0.7}>
        <Image
          source={{ uri: item.avatar || 'https://via.placeholder.com/50' }}
          style={styles.avatar}
        />
        <View style={styles.followerInfo}>
          <Text style={styles.fullName}>{item.fullName}</Text>
          {item.bio ? (
            <Text style={styles.bio} numberOfLines={1}>
              {item.bio}
            </Text>
          ) : null}
        </View>
        <View
          style={[
            styles.checkbox,
            selected && (isExcludeMode ? styles.checkboxExclude : styles.checkboxChecked),
          ]}>
          {selected && <Icon name="checkmark" size={16} color="#fff" />}
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#0095f6" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Görünürlük Ayarları</Text>
        <Text style={styles.headerStatus}>
          {visibility === 'public'
            ? 'Herkese Açık'
            : visibility === 'followers'
            ? 'Sadece Takipçiler'
            : visibility === 'selected_users'
            ? `Sadece Seçilen ${allowedUsers.length} Kişi`
            : `${hiddenFollowers.length} Takipçiden Gizleniyor`}
        </Text>
      </View>

      <View style={styles.modeRow}>
        {MODES.map((m) => {
          const active = visibility === m.key;
          return (
            <TouchableOpacity
              key={m.key}
              style={[styles.modeChip, active && styles.modeChipActive]}
              onPress={() => setVisibility(m.key)}>
              <Icon name={m.icon} size={16} color={active ? '#fff' : '#444'} />
              <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>
                {m.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {showList && (
        <View style={styles.infoBanner}>
          <Icon
            name={isAllowMode ? 'checkmark-circle-outline' : 'eye-off-outline'}
            size={18}
            color={isAllowMode ? '#0095f6' : '#ff3040'}
          />
          <Text style={styles.infoBannerText}>
            {isAllowMode
              ? 'Yalnızca işaretlediğin kişiler bu gönderiyi görebilir (arama ile herkesi ekleyebilirsin).'
              : 'İşaretlediğin takipçiler bu gönderiyi göremez.'}
          </Text>
        </View>
      )}

      {isAllowMode && (
        <View style={styles.searchBox}>
          <Icon name="search-outline" size={18} color="#888" />
          <TextInput
            style={styles.searchInput}
            placeholder="Kişi ara..."
            value={searchQuery}
            onChangeText={handleSearch}
          />
        </View>
      )}

      {showList ? (
        <FlatList
          data={displayedList}
          keyExtractor={(item) => item.id}
          renderItem={renderUserItem}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>Gösterilecek kullanıcı bulunamadı</Text>
            </View>
          }
        />
      ) : (
        <View style={styles.emptyContainer}>
          <Icon
            name={visibility === 'public' ? 'earth-outline' : 'people-outline'}
            size={48}
            color="#0095f6"
          />
          <Text style={styles.emptyText}>
            {visibility === 'public'
              ? 'Bu gönderi platformdaki herkes tarafından görülebilir.'
              : 'Bu gönderi tüm takipçilerin tarafından görülebilir.'}
          </Text>
        </View>
      )}

      <View style={styles.footer}>
        <TouchableOpacity style={styles.saveButton} onPress={handleSave} disabled={saving}>
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveButtonText}>Kaydet</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { padding: 16, borderBottomWidth: 1, borderBottomColor: '#dbdbdb' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#000', marginBottom: 4 },
  headerStatus: { fontSize: 14, color: '#0095f6', fontWeight: '600' },
  modeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#efefef',
  },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#f2f2f2',
  },
  modeChipActive: { backgroundColor: '#0095f6' },
  modeChipText: { fontSize: 12, fontWeight: '600', color: '#444' },
  modeChipTextActive: { color: '#fff' },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#f7faff',
    borderBottomWidth: 1,
    borderBottomColor: '#e6f0ff',
  },
  infoBannerText: { flex: 1, fontSize: 12, color: '#444' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e5e5e5',
  },
  searchInput: { flex: 1, paddingVertical: 8, marginLeft: 8, fontSize: 14 },
  followerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  avatar: { width: 46, height: 46, borderRadius: 23, marginRight: 12 },
  followerInfo: { flex: 1 },
  fullName: { fontWeight: '600', fontSize: 14, marginBottom: 2 },
  bio: { fontSize: 12, color: '#8e8e8e' },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#dbdbdb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: { backgroundColor: '#0095f6', borderColor: '#0095f6' },
  checkboxExclude: { backgroundColor: '#ff3040', borderColor: '#ff3040' },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyText: { fontSize: 14, color: '#666', textAlign: 'center', marginTop: 12 },
  footer: { padding: 16, borderTopWidth: 1, borderTopColor: '#dbdbdb', backgroundColor: '#fff' },
  saveButton: {
    backgroundColor: '#0095f6',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
