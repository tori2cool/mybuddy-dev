import React from "react";
import { Platform, Text } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import ProfileScreen from "@/screens/ProfileScreen";
import { useAuth } from "@/contexts/AuthContext";
import { useCurrentChild } from "@/contexts/ChildContext";
import { useTheme } from "@/hooks/useTheme";
import { getCommonScreenOptions } from "@/navigation/screenOptions";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ThemedText } from "@/components/ThemedText";
import { TabHeader } from "@/components/TabHeader";

export type ProfileStackParamList = {
  Profile: { accountDeleted?: boolean } | undefined;
};

const Stack = createNativeStackNavigator<ProfileStackParamList>();

export default function ProfileStackNavigator() {
  const { theme, isDark } = useTheme();
  const { logout } = useAuth();
  const { setChildId } = useCurrentChild();

  const handleLogout = async () => {
    await setChildId(null);
    await logout(); // central logout from AuthContext
    await AsyncStorage.removeItem("selected_child_id");
    await AsyncStorage.removeItem("child_session_active");
  };

  return (
    <Stack.Navigator screenOptions={getCommonScreenOptions({ theme, isDark, transparent: true })}>
      <Stack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          headerShown: true,
          header: () => (
            <TabHeader
              title="My Profile"
              onLogoutPress={handleLogout}
            />
          ),
        }}
        listeners={({ navigation, route }) => ({
          focus: () => {
            if (route.params?.accountDeleted) {
              handleLogout(); // triggers full logout + cleanup
              navigation.setParams({ accountDeleted: undefined }); // clear param
            }
          },
        })}
      />
    </Stack.Navigator>
  );
}
