import React, { useState, useEffect } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Image,
  Pressable,
  ScrollView,
  Platform,
  Alert,
} from "react-native";
import { ScreenScrollView } from "@/components/ScreenScrollView";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp, NativeStackScreenProps } from "@react-navigation/native-stack";
import { createChild } from "@/services/childrenService";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { CancelXButton } from "@/components/CancelXButton";
import { Button } from "@/components/Button";
import { OnboardingParamList } from "@/navigation/OnboardingNavigator";
import { Spacing, Typography, BorderRadius } from "@/constants/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/hooks/useTheme";
import { DatePicker } from "@/components/DatePicker/index";
import { getAvatars } from "@/services/avatarsService";
import { getInterests } from "@/services/interestsService";
import * as AgeRange from 'expo-age-range';

// IMPORTANT: use the API types you showed (no Avatar.key / Interest.key)
import type { Avatar, Interest, UUID } from "@/types/models";

type NameAvatarNav = NativeStackNavigationProp<OnboardingParamList, "NameAvatar">;

type Props = NativeStackScreenProps<OnboardingParamList, "NameAvatar"> & {
  onComplete: (childId: string) => void | Promise<void>;
};

export default function OnboardingNameAvatarScreen({ route, onComplete }: Props) {
  const navigation = useNavigation<NameAvatarNav>();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();

  const handleCancel = () => {
    // NameAvatar is inside the nested onboarding navigator; reset the parent root stack
    const parent = navigation.getParent();
    if (parent) {
      parent.reset({ index: 0, routes: [{ name: "ChildSelect" as never }] });
      return;
    }

    navigation.navigate("ChildSelect" as never);
  };

  // Assumption based on your previous code: route params contains a list of interest IDs.
  // If it's actually "keys" (like "sports"), then fix that at the source and pass UUIDs instead.
  const { interests } = route.params as Readonly<{ interests: UUID[] }>;

  const interestIds: UUID[] | null = interests && interests.length > 0 ? interests : null;

  const [name, setName] = useState("");
  const [birthday, setBirthday] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);

  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [selectedAvatarId, setSelectedAvatarId] = useState<UUID | null>(null);

  const [isLoadingAvatars, setIsLoadingAvatars] = useState(true);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  // You don't actually need the full interests list for submission anymore
  // (since we should submit IDs), but keeping it if you display labels elsewhere.
  const [interestsList, setInterestsList] = useState<Interest[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [ageRangeLower, setAgeRangeLower] = useState<number>(0);
  const [ageRangeUpper, setAgeRangeUpper] = useState<number | null>(null);
  const [ageStatus, setAgeStatus] = useState<string>('Not requested yet');

  useEffect(() => {
    let aborted = false;

    const fetchAvatars = async () => {
      try {
        const data = await getAvatars();
        if (aborted) return;

        setAvatars(data);
        setAvatarError(null);

        // Default to first avatar ID if none selected
        if (data.length > 0 && !selectedAvatarId) {
          setSelectedAvatarId(data[0].id);
        }
      } catch (err: any) {
        if (!aborted) {
          setAvatarError(err?.message ?? "Failed to load avatars");
        }
      } finally {
        if (!aborted) {
          setIsLoadingAvatars(false);
        }
      }
    };

    fetchAvatars();

    return () => {
      aborted = true;
    };
    // selectedAvatarId intentionally omitted to avoid re-fetch loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let aborted = false;

    const fetchInterests = async () => {
      try {
        const data = await getInterests();
        if (!aborted) setInterestsList(data);
      } catch (err: any) {
        console.warn("Failed to load interests:", err);
      }
    };

    fetchInterests();

    return () => {
      aborted = true;
    };
  }, []);

  const requestAgeRange = async () => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      setAgeStatus('Web: defaulting to adult (18+)');
      setAgeRangeLower(18);
      return;
    }

    try {
      const result = await AgeRange.requestAgeRangeAsync({
        threshold1: 13, 
        threshold2: 18,
      });

      const lower = result.lowerBound ?? 18;
      const upper = result.upperBound ?? null;

      setAgeRangeLower(lower);
      setAgeRangeUpper(upper);

      let displayText = '';
      if (lower < 13) {
        displayText = 'Under 13';
      } else if (lower >= 13 && upper !== null && upper < 18) {
        displayText = '13-17';
      } else {
        displayText = '18+';
      }

      setAgeStatus(`Age range: ${displayText}`);
    } catch (err: any) {
      console.error('Age range request failed:', err);

      const code = err.code || '';
      let message = 'Failed to get age range';

      if (code.includes('DECLINED') || code.includes('USER_DECLINED')) {
        message = 'Age sharing declined — using default (18+)';
        Alert.alert('Age Sharing Declined', 'You can continue without sharing. Content will be general.');
        setAgeRangeLower(18);
      } else if (code.includes('NOT_AVAILABLE')) {
        message = 'Age range not available on this device — using default (18+)';
        setAgeRangeLower(18);
      } else {
        message = err.message || 'An error occurred';
      }
    }
  };

  const handleFinish = async () => {
    setSubmitting(true);
    setError(null);

    if (name.trim().length === 0) {
          setError("Please enter your name");
          setSubmitting(false);
          return;
    }

    if (ageRangeLower === 0) {
      // Optional: prompt to request age first, or allow fallback
      await requestAgeRange();  // Try one more time
      if (ageRangeLower === 0) {
        setError("Age range is required for personalized content");
        setSubmitting(false);
        return;
      }
    }

    try {
      const created = await createChild({
        name: name.trim(),
        ageRangeLower,
        ageRangeUpper,
        avatarId: selectedAvatarId,
        interests: interestIds,
      });

      await onComplete(created.id);
    } catch (e: any) {
      setError(e?.message ?? "Failed to create child");
      return;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <CancelXButton onPress={handleCancel} />
      <ScreenScrollView
        style={[styles.scrollView, { backgroundColor: "transparent" }]}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.xl }]}
      >
        <ThemedText type="title" style={styles.title}>
          Create Your Profile
        </ThemedText>
        <ThemedText style={styles.subtitle}>
          Choose your avatar and tell us your name
        </ThemedText>

        <View style={styles.section}>
          <ThemedText type="headline" style={styles.sectionTitle}>
            Pick Your Avatar
          </ThemedText>

          {isLoadingAvatars ? (
            <ThemedText style={styles.centeredText}>Loading avatars...</ThemedText>
          ) : avatarError ? (
            <ThemedText style={[styles.centeredText, { color: theme.error }]}>
              {avatarError}
            </ThemedText>
          ) : avatars.length === 0 ? (
            <ThemedText style={styles.centeredText}>No avatars available</ThemedText>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.avatarScroll}
            >
              {avatars.map((avatar) => (
                <Pressable
                  key={avatar.id}
                  onPress={() => setSelectedAvatarId(avatar.id)}
                  style={[
                    styles.avatarContainer,
                    {
                      borderColor:
                        selectedAvatarId === avatar.id ? theme.primary : "transparent",
                    },
                  ]}
                >
                  <Image source={{ uri: avatar.imagePath }} style={styles.avatar} />
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        <View style={styles.section}>
          <ThemedText type="headline" style={styles.sectionTitle}>
            What's Your Name?
          </ThemedText>

          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Enter your name"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.input,
              {
                backgroundColor: theme.backgroundDefault,
                color: theme.text,
                borderColor: theme.backgroundSecondary,
              },
            ]}
          />
        </View>

        {/* NEW: Age Range Section */}
        <View style={styles.section}>
          <ThemedText type="headline" style={styles.sectionTitle}>
            Share Your Age Range (for better content)
          </ThemedText>
          <ThemedText style={styles.helperText}>
            This helps us tailor learning and activities. Apple/Google handle privacy — we only get a broad range.
          </ThemedText>

          <Button 
            onPress={requestAgeRange}
            disabled={submitting}
          >
            Share Age Range
          </Button>

          <ThemedText style={{ marginTop: Spacing.md, color: ageRangeLower > 0 ? theme.success : theme.textSecondary }}>
            {ageStatus}
          </ThemedText>
        </View>

        {error ? (
          <ThemedText style={{ color: theme.error, marginBottom: Spacing.md }}>
            {error}
          </ThemedText>
        ) : null}

        <Button
          onPress={handleFinish}
          disabled={name.trim().length === 0 || ageRangeLower === 0 || submitting}
          style={styles.button}
        >
          {submitting ? "Saving..." : "Finish Setup"}
        </Button>
      </ScreenScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  title: {
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  subtitle: {
    ...Typography.body,
    textAlign: "center",
    marginBottom: Spacing.xxl,
  },
  section: {
    marginBottom: Spacing.xxl,
  },
  sectionTitle: {
    marginBottom: Spacing.lg,
  },
  avatarScroll: {
    gap: Spacing.md,
    paddingHorizontal: 4,
  },
  avatarContainer: {
    borderWidth: 4,
    borderRadius: BorderRadius.lg,
    padding: 4,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: BorderRadius.md,
  },
  input: {
    height: Spacing.inputHeight,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.lg,
    fontSize: 16,
    borderWidth: 2,
  },
  button: {
    marginTop: Spacing.lg,
  },
  centeredText: {
    ...Typography.body,
    textAlign: "center",
    paddingVertical: Spacing.xl,
  },
  helperText: {
  ...Typography.caption,
  marginBottom: Spacing.md,
  textAlign: 'center',
  },
});
