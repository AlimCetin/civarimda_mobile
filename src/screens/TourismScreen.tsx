import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    FlatList,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    RefreshControl,
} from 'react-native';
import { placeService } from '../services/placeService';
import { locationService } from '../services/locationService';
import { PlaceCard } from '../components/PlaceCard';
import { RadiusSelector } from '../components/RadiusSelector';
import { SkeletonCard } from '../components/SkeletonCard';
import { useLanguage } from '../context/LanguageContext';
import Icon from 'react-native-vector-icons/Ionicons';

const CATEGORIES = [
    'Tümü',
    'Doğa & Park',
    'Tarih & Kültür',
    'Yeme & İçme',
    'Müze & Sanat',
    'Alışveriş & Çarşı',
    'Eğlence & Etkinlik',
];

export const TourismScreen = () => {
    const { t } = useLanguage();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [places, setPlaces] = useState<any[]>([]);
    const [city, setCity] = useState('');
    const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
    const [radius, setRadius] = useState<number | null>(() => locationService.getSelectedRadius());
    const [selectedCategory, setSelectedCategory] = useState('Tümü');
    const [affordableOnly, setAffordableOnly] = useState(false);
    const [hiddenGemOnly, setHiddenGemOnly] = useState(false);
    const [sortByRating, setSortByRating] = useState(false);

    const loadData = useCallback(async (
        overrides?: {
            radius?: number | null;
            category?: string;
            affordable?: boolean;
            hiddenGem?: boolean;
            byRating?: boolean;
        },
        isRefresh = false,
    ) => {
        const effRadius = overrides?.radius !== undefined ? overrides.radius : radius;
        const effCategory = overrides?.category !== undefined ? overrides.category : selectedCategory;
        const effAffordable = overrides?.affordable !== undefined ? overrides.affordable : affordableOnly;
        const effHiddenGem = overrides?.hiddenGem !== undefined ? overrides.hiddenGem : hiddenGemOnly;
        const effByRating = overrides?.byRating !== undefined ? overrides.byRating : sortByRating;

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

            const data = await placeService.getPlaces({
                city: detectedCity,
                category: effCategory !== 'Tümü' ? effCategory : undefined,
                lat: currentCoords?.latitude,
                lng: currentCoords?.longitude,
                radius: effRadius,
                priceLevel: effAffordable ? 'affordable' : undefined,
                hiddenGemOnly: effHiddenGem || undefined,
                sortBy: effByRating ? 'rating' : 'distance',
            });

            setPlaces(data || []);
        } catch (error) {
            console.error('Tourism loadData error:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [radius, selectedCategory, affordableOnly, hiddenGemOnly, sortByRating]);

    useEffect(() => {
        loadData();
    }, []);

    const handleRadiusChange = (newRadius: number | null) => {
        setRadius(newRadius);
        loadData({ radius: newRadius });
    };

    const handleCategorySelect = (cat: string) => {
        setSelectedCategory(cat);
        loadData({ category: cat });
    };

    const handleToggleAffordable = () => {
        const next = !affordableOnly;
        setAffordableOnly(next);
        loadData({ affordable: next });
    };

    const handleToggleHiddenGem = () => {
        const next = !hiddenGemOnly;
        setHiddenGemOnly(next);
        loadData({ hiddenGem: next });
    };

    const handleToggleSortRating = () => {
        const next = !sortByRating;
        setSortByRating(next);
        loadData({ byRating: next });
    };

    const handleIncreaseRadius = () => {
        const nextRadius = radius === null ? null : (radius < 10 ? 10 : (radius < 25 ? 25 : 50));
        handleRadiusChange(nextRadius);
    };

    const handleShowAllCity = () => {
        handleRadiusChange(null);
    };

    const renderItem = ({ item }: { item: any }) => (
        <PlaceCard item={item} hideOptions={true} />
    );

    return (
        <View style={styles.container}>
            {/* Şehir ve Yenileme Üst Çubuğu */}
            <View style={styles.cityBar}>
                <View style={styles.cityLeft}>
                    <Icon name="location-sharp" size={17} color="#007AFF" />
                    <Text style={styles.cityText}>{city || 'Konum Tespit Edilemedi'}</Text>
                    {coords ? (
                        <View style={styles.gpsActiveDot} />
                    ) : null}
                </View>
                <TouchableOpacity
                    onPress={() => loadData(undefined, true)}
                    style={styles.refreshButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Icon name="refresh" size={19} color="#374151" />
                </TouchableOpacity>
            </View>

            {/* Yarıçap (Km) Seçim Barı */}
            <RadiusSelector
                selectedRadius={radius}
                onRadiusChange={handleRadiusChange}
            />

            {/* Kategori ve Bütçe / Gizli Yerler Filtreleri */}
            <View style={styles.filtersWrap}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                >
                    {CATEGORIES.map((cat) => (
                        <TouchableOpacity
                            key={cat}
                            style={[styles.catChip, selectedCategory === cat && styles.catChipActive]}
                            onPress={() => handleCategorySelect(cat)}
                        >
                            <Text style={[styles.catChipText, selectedCategory === cat && styles.catChipTextActive]}>
                                {cat}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={[styles.chipRow, { paddingTop: 0 }]}
                >
                    <TouchableOpacity
                        style={[styles.toggleChip, affordableOnly && styles.toggleChipActive]}
                        onPress={handleToggleAffordable}
                    >
                        <Icon name="wallet-outline" size={13} color={affordableOnly ? '#fff' : '#0369A1'} />
                        <Text style={[styles.toggleChipText, affordableOnly && styles.toggleChipTextActive]}>
                            Ücretsiz / Ekonomik
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.toggleChip, hiddenGemOnly && styles.toggleChipPurple]}
                        onPress={handleToggleHiddenGem}
                    >
                        <Icon name="sparkles-outline" size={13} color={hiddenGemOnly ? '#fff' : '#7C3AED'} />
                        <Text style={[styles.toggleChipText, hiddenGemOnly && styles.toggleChipTextActive]}>
                            Gizli / Bilinmeyen Yerler
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.toggleChip, sortByRating && styles.toggleChipAmber]}
                        onPress={handleToggleSortRating}
                    >
                        <Icon name="star-outline" size={13} color={sortByRating ? '#fff' : '#B45309'} />
                        <Text style={[styles.toggleChipText, sortByRating && styles.toggleChipTextActive]}>
                            En Yüksek Puanlı
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>

            {loading ? (
                <View style={styles.skeletonContainer}>
                    <SkeletonCard type="place" />
                    <SkeletonCard type="place" />
                    <SkeletonCard type="place" />
                </View>
            ) : (
                <FlatList
                    data={places}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => loadData(undefined, true)}
                            colors={['#007AFF']}
                        />
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <View style={styles.emptyIconCircle}>
                                <Icon name="compass-outline" size={38} color="#9CA3AF" />
                            </View>
                            <Text style={styles.emptyTitle}>
                                {radius
                                    ? `${radius} km çapında yer bulunamadı`
                                    : 'Bu şehirde henüz yer eklenmemiş'}
                            </Text>
                            <Text style={styles.emptySubtitle}>
                                {radius
                                    ? 'Arama yarıçapını genişleterek daha fazla popüler ve turistik noktaya ulaşabilirsiniz.'
                                    : 'İlk turistik mekanı veya işletmeyi sen ekleyerek keşfe başla!'}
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
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F3F4F6',
    },
    cityBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    cityLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    cityText: {
        fontWeight: '700',
        fontSize: 14,
        marginLeft: 6,
        color: '#111827',
    },
    gpsActiveDot: {
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: '#10B981',
        marginLeft: 8,
    },
    refreshButton: {
        padding: 4,
    },
    skeletonContainer: {
        flex: 1,
        paddingTop: 8,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 12,
        fontSize: 13,
        color: '#6B7280',
        fontWeight: '500',
    },
    list: {
        paddingVertical: 8,
    },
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
    emptyActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    emptyPrimaryButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
    },
    emptyPrimaryButtonText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '600',
        marginLeft: 6,
    },
    emptySecondaryButton: {
        backgroundColor: '#E5E7EB',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
    },
    emptySecondaryButtonText: {
        color: '#374151',
        fontSize: 13,
        fontWeight: '600',
    },
    filtersWrap: {
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
    },
    chipRow: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        gap: 8,
    },
    catChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: '#F3F4F6',
    },
    catChipActive: {
        backgroundColor: '#111827',
    },
    catChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#374151',
    },
    catChipTextActive: {
        color: '#FFFFFF',
    },
    toggleChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        backgroundColor: '#F9FAFB',
    },
    toggleChipActive: {
        backgroundColor: '#0284C7',
        borderColor: '#0284C7',
    },
    toggleChipPurple: {
        backgroundColor: '#7C3AED',
        borderColor: '#7C3AED',
    },
    toggleChipAmber: {
        backgroundColor: '#D97706',
        borderColor: '#D97706',
    },
    toggleChipText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#374151',
    },
    toggleChipTextActive: {
        color: '#FFFFFF',
    },
});

