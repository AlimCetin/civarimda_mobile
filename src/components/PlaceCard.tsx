import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Linking, Alert } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import api from '../services/api';
import { authService } from '../services/authService';
import { placeService } from '../services/placeService';
import { userService } from '../services/userService';
import { locationService } from '../services/locationService';
import { useToast } from '../context/ToastContext';
import { CustomActionSheet, ActionSheetOption } from './CustomActionSheet';
import { getFullMediaUrl } from '../utils/media';

const PRICE_LEVEL_LABELS: Record<string, { label: string; bg: string; color: string }> = {
    free: { label: 'Ücretsiz', bg: '#DCFCE7', color: '#15803D' },
    budget: { label: 'Ekonomik', bg: '#E0F2FE', color: '#0369A1' },
    moderate: { label: 'Orta', bg: '#FEF3C7', color: '#B45309' },
    expensive: { label: 'Yüksek', bg: '#FEE2E2', color: '#B91C1C' },
};

export const PlaceCard = ({ item, hideOptions = false }: { item: any, hideOptions?: boolean }) => {
    const navigation = useNavigation<any>();
    const { showToast } = useToast();
    const [isActionSheetVisible, setIsActionSheetVisible] = useState(false);
    const [isLiked, setIsLiked] = useState(item.isLiked || false);
    const [likeCount, setLikeCount] = useState(item.likeCount || 0);
    const [avgRating, setAvgRating] = useState<number>(Number(item.averageRating || 0));
    const [ratingCount, setRatingCount] = useState<number>(Number(item.ratingCount || 0));
    const [myRating, setMyRating] = useState<number>(Number(item.userRating || 0));
    const [ratingBusy, setRatingBusy] = useState(false);

    const handleRate = async (stars: number) => {
        if (ratingBusy) return;
        setRatingBusy(true);
        try {
            const res = await placeService.ratePlace(item.id, stars);
            setAvgRating(res.averageRating);
            setRatingCount(res.ratingCount);
            setMyRating(res.userRating);
            showToast(`${stars} yıldız puanınız kaydedildi.`, 'success');
        } catch (err: any) {
            showToast(err?.response?.data?.message || 'Puanlama için giriş yapmalısınız.', 'error');
        } finally {
            setRatingBusy(false);
        }
    };

    const handleMapPress = () => {
        const lat = Number(item.latitude);
        const lng = Number(item.longitude);
        const hasValidCoords =
            item.latitude !== null &&
            item.latitude !== undefined &&
            item.longitude !== null &&
            item.longitude !== undefined &&
            Number.isFinite(lat) &&
            Number.isFinite(lng) &&
            lat >= -90 &&
            lat <= 90 &&
            lng >= -180 &&
            lng <= 180;

        let url = '';
        if (hasValidCoords) {
            url = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
        } else {
            const query = encodeURIComponent(`${item.name || ''} ${item.city || ''}`.trim());
            url = `https://www.google.com/maps/search/?api=1&query=${query}`;
        }
        Linking.openURL(url).catch(err => console.error('Harita açılamadı:', err));
    };

    const currentUser: any = authService.getCurrentUser();
    const canManage = currentUser?.id === item.createdBy ||
        currentUser?.role === 'admin' ||
        currentUser?.role === 'moderator' ||
        currentUser?.role === 'super_admin';

    const handleLike = async () => {
        const newLiked = !isLiked;
        setIsLiked(newLiked);
        setLikeCount((c: number) => newLiked ? c + 1 : c - 1);
        try {
            await api.post(`/places/${item.id}/like`);
        } catch (e) {
            setIsLiked(!newLiked);
            setLikeCount((c: number) => newLiked ? c - 1 : c + 1);
        }
    };

    const handleBlockUser = async () => {
        Alert.alert(
            'Kullanıcıyı Engelle',
            'Bu işletme sahibini engellemek istediğinize emin misiniz?',
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Engelle',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const ownerId = item.userId;
                            if (ownerId) {
                                await userService.blockUser(ownerId);
                                showToast('İşletme sahibi engellendi', 'success');
                            } else {
                                showToast('İşletme sahibi bilgisi bulunamadı', 'warning');
                            }
                        } catch (error: any) {
                            showToast(error.response?.data?.message || 'Engelleme başarısız oldu', 'error');
                        }
                    }
                }
            ]
        );
    };

    const actionSheetOptions: ActionSheetOption[] = [
        {
            label: 'Kullanıcıyı Engelle',
            onPress: handleBlockUser
        },
        {
            label: 'Şikayet Et',
            destructive: true,
            onPress: () => navigation.navigate('ReportUser', {
                reportedId: item.id,
                type: 'place'
            })
        }
    ];

    if (canManage && !hideOptions) {
        actionSheetOptions.splice(1, 0,
            { label: 'Düzenle', onPress: () => navigation.navigate('ItemForm', { item, type: 'place' }) },
            {
                label: 'Sil',
                destructive: true,
                onPress: () => {
                    Alert.alert('Sil', 'Bu yeri silmek istediğinize emin misiniz?', [
                        { text: 'Hayır', style: 'cancel' },
                        {
                            text: 'Evet, Sil',
                            style: 'destructive',
                            onPress: async () => {
                                try {
                                    await placeService.deletePlace(item.id);
                                    Alert.alert('Başarılı', 'Yer silindi.');
                                } catch (e) {
                                    Alert.alert('Hata', 'Silme işlemi başarısız oldu.');
                                }
                            }
                        }
                    ]);
                }
            }
        );
    }

    return (
        <View style={styles.container}>
            <CustomActionSheet
                isVisible={isActionSheetVisible}
                onClose={() => setIsActionSheetVisible(false)}
                options={actionSheetOptions}
            />
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <Icon name="location" size={16} color="#0095f6" />
                    <Text style={styles.categoryName}>
                        {(item.category || 'TURİZM').toUpperCase()}
                    </Text>
                    {item.isHiddenGem ? (
                        <View style={styles.hiddenGemBadge}>
                            <Icon name="sparkles" size={11} color="#7C3AED" />
                            <Text style={styles.hiddenGemText}>Gizli Keşif</Text>
                        </View>
                    ) : null}
                    {item.distance !== undefined && item.distance !== null ? (
                        <View style={styles.distanceBadge}>
                            <Icon name="navigate" size={11} color="#007AFF" />
                            <Text style={styles.distanceBadgeText}>
                                {locationService.formatDistance(item.distance)}
                            </Text>
                        </View>
                    ) : null}
                </View>
                <TouchableOpacity
                    onPress={() => setIsActionSheetVisible(true)}
                    style={styles.optionsButton}
                >
                    <Icon name="ellipsis-horizontal" size={20} color="#8e8e8e" />
                </TouchableOpacity>
            </View>

            {item.imageUrl ? (
                <Image source={{ uri: getFullMediaUrl(item.imageUrl) }} style={styles.image} />
            ) : null}

            <View style={styles.actions}>
                <View style={styles.actionRow}>
                    <TouchableOpacity onPress={handleLike} activeOpacity={0.7}>
                        <Icon
                            name={isLiked ? 'heart' : 'heart-outline'}
                            size={28}
                            color={isLiked ? '#FF1744' : '#424242'}
                        />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => navigation.navigate('ItemComments', {
                        itemId: item.id,
                        itemType: 'places',
                    })}>
                        <Icon name="chatbubbles-outline" size={27} color="#424242" />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={handleMapPress}>
                        <Icon name="navigate-outline" size={27} color="#424242" />
                    </TouchableOpacity>
                </View>
                <View style={styles.ratingSummary}>
                    <Icon name="star" size={16} color="#F59E0B" />
                    <Text style={styles.ratingSummaryText}>
                        {ratingCount > 0 ? `${avgRating.toFixed(1)} (${ratingCount})` : 'Puanla'}
                    </Text>
                </View>
            </View>

            <View style={styles.footer}>
                {likeCount > 0 && (
                    <Text style={styles.likes}>{likeCount} beğeni</Text>
                )}
                <Text style={styles.title}>{item.name}</Text>
                {item.description ? (
                    <Text style={styles.description} numberOfLines={3}>{item.description}</Text>
                ) : null}

                {item.workingHours ? (
                    <View style={styles.infoRow}>
                        <Icon name="time-outline" size={13} color="#999" />
                        <Text style={styles.infoText}>{item.workingHours}</Text>
                    </View>
                ) : null}

                {item.address ? (
                    <View style={styles.infoRow}>
                        <Icon name="map-outline" size={13} color="#999" />
                        <Text style={styles.infoText} numberOfLines={1}>{item.address}</Text>
                    </View>
                ) : null}

                <View style={styles.infoRow}>
                    <Icon name="pricetag-outline" size={13} color="#999" />
                    <Text style={styles.infoText}>{item.entryFee || 'Ücretsiz'}</Text>
                    {item.priceLevel && PRICE_LEVEL_LABELS[item.priceLevel] ? (
                        <View style={[styles.pricePill, { backgroundColor: PRICE_LEVEL_LABELS[item.priceLevel].bg }]}>
                            <Text style={[styles.pricePillText, { color: PRICE_LEVEL_LABELS[item.priceLevel].color }]}>
                                {PRICE_LEVEL_LABELS[item.priceLevel].label}
                            </Text>
                        </View>
                    ) : null}
                </View>

                <View style={styles.starBar}>
                    <Text style={styles.starPrompt}>Puanın:</Text>
                    {[1, 2, 3, 4, 5].map((star) => (
                        <TouchableOpacity
                            key={star}
                            onPress={() => handleRate(star)}
                            disabled={ratingBusy}
                            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                        >
                            <Icon
                                name={star <= myRating ? 'star' : 'star-outline'}
                                size={18}
                                color={star <= myRating ? '#F59E0B' : '#9CA3AF'}
                            />
                        </TouchableOpacity>
                    ))}
                </View>

                <TouchableOpacity onPress={() => navigation.navigate('ItemComments', {
                    itemId: item.id,
                    itemType: 'places',
                })}>
                    {(item.commentCount || 0) > 0 ? (
                        <Text style={styles.commentsLink}>{item.commentCount} yorumun tamamını gör</Text>
                    ) : (
                        <Text style={styles.commentsLink}>Yorum yap...</Text>
                    )}
                </TouchableOpacity>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#fff',
        marginBottom: 10,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 12,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    categoryName: {
        fontWeight: '700',
        marginLeft: 8,
        fontSize: 13,
        color: '#0095f6',
    },
    distanceBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 12,
        marginLeft: 8,
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    distanceBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#1D4ED8',
        marginLeft: 3,
    },
    optionsButton: {
        padding: 4,
    },
    image: {
        width: '100%',
        aspectRatio: 1,
        backgroundColor: '#f0f0f0',
    },
    actions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        padding: 12,
    },
    actionRow: {
        flexDirection: 'row',
        gap: 16,
    },
    footer: {
        paddingHorizontal: 12,
        paddingBottom: 12,
    },
    likes: {
        fontWeight: '600',
        marginBottom: 6,
        fontSize: 14,
        color: '#262626',
    },
    title: {
        fontWeight: '700',
        fontSize: 15,
        marginBottom: 4,
        color: '#262626',
    },
    description: {
        fontSize: 14,
        color: '#444',
        marginBottom: 6,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    infoText: {
        fontSize: 13,
        color: '#8e8e8e',
        marginLeft: 5,
        flex: 1,
    },
    commentsLink: {
        color: '#8e8e8e',
        marginTop: 4,
        fontSize: 14,
    },
    hiddenGemBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F3E8FF',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 12,
        marginLeft: 6,
    },
    hiddenGemText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#7C3AED',
        marginLeft: 3,
    },
    ratingSummary: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    ratingSummaryText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#374151',
    },
    pricePill: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
    },
    pricePillText: {
        fontSize: 11,
        fontWeight: '700',
    },
    starBar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 4,
        marginBottom: 4,
    },
    starPrompt: {
        fontSize: 12,
        color: '#6B7280',
        marginRight: 2,
    },
});
