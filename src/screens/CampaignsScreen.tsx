import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    FlatList,
    StyleSheet,
    ActivityIndicator,
    TouchableOpacity,
    Alert,
    RefreshControl,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { campaignService } from '../services/campaignService';
import { locationService } from '../services/locationService';
import { CampaignCard } from '../components/CampaignCard';
import { RadiusSelector } from '../components/RadiusSelector';
import { SkeletonCard } from '../components/SkeletonCard';
import { useLanguage } from '../context/LanguageContext';
import Icon from 'react-native-vector-icons/Ionicons';

export const CampaignsScreen = () => {
    const navigation = useNavigation<any>();
    const { t } = useLanguage();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [campaigns, setCampaigns] = useState<any[]>([]);
    const [city, setCity] = useState('');
    const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
    const [radius, setRadius] = useState<number | null>(() => locationService.getSelectedRadius());

    const loadData = useCallback(async (currentRadius: number | null = radius, isRefresh = false) => {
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

            const data = await campaignService.getCampaigns({
                city: detectedCity,
                lat: currentCoords?.latitude,
                lng: currentCoords?.longitude,
                radius: currentRadius,
            });

            setCampaigns(data || []);
        } catch (error) {
            console.error('Campaigns loadData error:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [radius]);

    useEffect(() => {
        loadData(radius);
    }, []);

    const handleRadiusChange = (newRadius: number | null) => {
        setRadius(newRadius);
        loadData(newRadius);
    };

    const handleIncreaseRadius = () => {
        const nextRadius = radius === null ? null : (radius < 10 ? 10 : (radius < 25 ? 25 : 50));
        handleRadiusChange(nextRadius);
    };

    const handleShowAllCity = () => {
        handleRadiusChange(null);
    };

    const handleClaimCode = async (campaign: any) => {
        try {
            const result = await campaignService.claimCode(campaign.id);
            Alert.alert(
                'Tebrikler!',
                `İndirim kodunuz: ${result.code}\nBu kodu işletmede göstererek indiriminizi kullanabilirsiniz.`,
            );
        } catch (error: any) {
            const msg = error.response?.data?.message || 'Kod alınamadı.';
            Alert.alert('Hata', msg);
        }
    };

    const renderItem = ({ item }: { item: any }) => (
        <CampaignCard item={item} onClaim={handleClaimCode} hideOptions={true} />
    );

    return (
        <View style={styles.container}>
            {/* Şehir Çubuğu */}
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

            {/* Yarıçap (Km) Seçim Barı */}
            <RadiusSelector
                selectedRadius={radius}
                onRadiusChange={handleRadiusChange}
            />

            {loading ? (
                <View style={styles.skeletonContainer}>
                    <SkeletonCard type="campaign" />
                    <SkeletonCard type="campaign" />
                    <SkeletonCard type="campaign" />
                </View>
            ) : (
                <FlatList
                    data={campaigns}
                    renderItem={renderItem}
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
});

