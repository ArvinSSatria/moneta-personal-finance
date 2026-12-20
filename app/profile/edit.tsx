import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText as Text } from '@/src/components/app-text';
import { BackLink } from '@/src/components/back-link';
import { AppButton, Field, InlineMessage, Input } from '@/src/components/form-controls';
import { PhotoField } from '@/src/components/photo-field';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { getProfile, saveProfile } from '@/src/database/repositories/profile';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { removeStoredPhoto, storePhoto } from '@/src/utils/photos';

export default function EditProfileScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t } = useI18n();
  const [name, setName] = useState('Arvin');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [savedPhotoUri, setSavedPhotoUri] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    getProfile(db).then((profile) => {
      if (active) {
        setName(profile.name);
        setPhotoUri(profile.photoUri);
        setSavedPhotoUri(profile.photoUri);
        setProfileError(null);
      }
    }).catch((cause: unknown) => {
      if (active) setProfileError(cause instanceof Error ? cause.message : 'Could not load profile.');
    });
    return () => { active = false; };
  }, [db]));

  const savePersonalProfile = async () => {
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileError(null);
    let storedUri = photoUri;
    try {
      if (photoUri && photoUri !== savedPhotoUri) storedUri = await storePhoto(photoUri);
      await saveProfile(db, { name, photoUri: storedUri });
      if (savedPhotoUri && savedPhotoUri !== storedUri) removeStoredPhoto(savedPhotoUri);
      router.back();
    } catch (cause) {
      if (storedUri && storedUri !== photoUri) removeStoredPhoto(storedUri);
      setProfileError(cause instanceof Error ? cause.message : 'Could not save profile.');
    } finally { setSavingProfile(false); }
  };

  return <Screen>
    <BackLink label="Profile" />
    <PageHeader eyebrow="Personal profile" title="Edit profile" />
    <Surface>
      <View style={styles.form}>
        <View style={[styles.photoSection, { borderBottomColor: colors.border }]}>
          <PhotoField profile uri={photoUri} onChange={setPhotoUri} />
        </View>
        <View style={styles.nameSection}>
          <Field label="Your name">
            <Input value={name} onChangeText={setName} maxLength={40} placeholder="Your name" />
          </Field>
          <Text style={[styles.description, { color: colors.muted }]}>{t('This name appears in your home greeting.')}</Text>
        </View>
        {profileError && <InlineMessage message={profileError} danger />}
        <AppButton title="Save profile" onPress={() => void savePersonalProfile()} loading={savingProfile} />
      </View>
    </Surface>
  </Screen>;
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  photoSection: { paddingBottom: spacing.lg, borderBottomWidth: 1 },
  nameSection: { gap: spacing.sm },
  description: { fontSize: typography.body, lineHeight: 22 },
});
