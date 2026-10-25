import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Platform,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { locationService } from '../services/locationService';

export interface RadiusOption {
    label: string;
    value: number | null; // null = Tüm Şehir
    icon?: string;
}

const RADIUS_OPTIONS: RadiusOption[] = [
    { label: '1 km', value: 1 },
    { label: '3 km', value: 3 },
    { label: '5 km', value: 5 },
    { label: '10 km', value: 10 },
    { label: '25 km', value: 25 },
    { label: '50 km', value: 50 },
    { label: 'Tüm Şehir', value: null },
];

interface RadiusSelectorProps {
    selectedRadius?: number | null;
    onRadiusChange: (radius: number | null) => void;
    containerStyle?: object;
}

export const RadiusSelector: React.FC<RadiusSelectorProps> = ({
    selectedRadius: externalSelectedRadius,
    onRadiusChange,
    containerStyle,
}) => {
    // Başlangıçta MMKV'deki tercihi al
    const [selected, setSelected] = useState<number | null>(() => {
        if (externalSelectedRadius !== undefined) {
            return externalSelectedRadius;
        }
        return locationService.getSelectedRadius();
    });

    useEffect(() => {
        if (externalSelectedRadius !== undefined) {
            setSelected(externalSelectedRadius);
        }
    }, [externalSelectedRadius]);

    const handleSelect = (radius: number | null) => {
        setSelected(radius);
        locationService.setSelectedRadius(radius);
        onRadiusChange(radius);
    };

    return (
        <View style={[styles.wrapper, containerStyle]}>
            <View style={styles.headerRow}>
                <View style={styles.titleContainer}>
                    <Icon name="locate" size={15} color="#007AFF" />
                    <Text style={styles.titleText}>Civarımda Keşfet</Text>
                </View>
                <Text style={styles.selectedSubtitle}>
                    {selected === null ? 'Tüm Şehir' : `${selected} km çapında`}
                </Text>
            </View>

            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {RADIUS_OPTIONS.map((opt) => {
                    const isActive = selected === opt.value;
                    return (
                        <TouchableOpacity
                            key={opt.label}
                            onPress={() => handleSelect(opt.value)}
                            activeOpacity={0.8}
                            style={[
                                styles.chip,
                                isActive ? styles.chipActive : styles.chipInactive,
                            ]}
                        >
                            {isActive && (
                                <Icon
                                    name="checkmark-circle"
                                    size={13}
                                    color="#FFFFFF"
                                    style={styles.chipIcon}
                                />
                            )}
                            <Text
                                style={[
                                    styles.chipText,
                                    isActive ? styles.chipTextActive : styles.chipTextInactive,
                                ]}
                            >
                                {opt.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    wrapper: {
        backgroundColor: '#FFFFFF',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#F0F0F0',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        marginBottom: 8,
    },
    titleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    titleText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1F2937',
        marginLeft: 5,
        letterSpacing: 0.2,
    },
    selectedSubtitle: {
        fontSize: 11,
        fontWeight: '600',
        color: '#007AFF',
    },
    scrollContent: {
        paddingHorizontal: 12,
        alignItems: 'center',
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 20,
        marginRight: 8,
        borderWidth: 1,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.08,
                shadowRadius: 2,
            },
            android: {
                elevation: 1,
            },
        }),
    },
    chipActive: {
        backgroundColor: '#111827',
        borderColor: '#111827',
    },
    chipInactive: {
        backgroundColor: '#F9FAFB',
        borderColor: '#E5E7EB',
    },
    chipIcon: {
        marginRight: 4,
    },
    chipText: {
        fontSize: 12,
        fontWeight: '600',
    },
    chipTextActive: {
        color: '#FFFFFF',
    },
    chipTextInactive: {
        color: '#4B5563',
    },
});
