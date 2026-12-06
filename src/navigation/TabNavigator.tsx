import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { HomeScreen } from '../screens/HomeScreen';
import { CampaignsScreen } from '../screens/CampaignsScreen';
import { CreateScreen } from '../screens/CreateScreen';
import { MenuScreen } from '../screens/MenuScreen';

const Tab = createBottomTabNavigator();

export const TabNavigator = () => {
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color }) => {
          let iconName: string = 'help-outline';

          if (route.name === 'Home') {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === 'Discounts') {
            iconName = focused ? 'pricetags' : 'pricetags-outline';
          } else if (route.name === 'Create') {
            iconName = focused ? 'add-circle' : 'add-circle-outline';
          } else if (route.name === 'Menu') {
            iconName = focused ? 'grid' : 'grid-outline';
          }

          if (route.name === 'Create') {
            return <Icon name={iconName} size={30} color={color} />;
          }

          return <Icon name={iconName} size={24} color={color} />;
        },
        tabBarActiveTintColor: '#0095f6',
        tabBarInactiveTintColor: '#6b7280',
        headerShown: false,
        tabBarShowLabel: true,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginBottom: 2,
        },
        tabBarStyle: {
          borderTopWidth: 1,
          borderTopColor: '#ececec',
          backgroundColor: '#fff',
          height: Platform.OS === 'android' ? 62 + insets.bottom : 72,
          paddingBottom: Platform.OS === 'android' ? Math.max(insets.bottom, 8) : 18,
          paddingTop: 6,
        },
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ title: 'Ana Sayfa', tabBarLabel: 'Ana Sayfa', headerShown: true }}
      />
      <Tab.Screen
        name="Discounts"
        component={CampaignsScreen}
        options={{ title: 'İndirimler', tabBarLabel: 'İndirimler', headerShown: true }}
      />
      <Tab.Screen
        name="Create"
        component={CreateScreen}
        options={{
          title: 'Oluştur',
          tabBarLabel: 'Paylaş',
          headerShown: false,
          tabBarStyle: { display: 'none' },
        }}
      />
      <Tab.Screen
        name="Menu"
        component={MenuScreen}
        options={{ title: 'Menü', tabBarLabel: 'Menü', headerShown: false }}
      />
    </Tab.Navigator>
  );
};
