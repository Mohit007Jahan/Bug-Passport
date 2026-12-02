import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ImagePlus, Trash2 } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { ConfirmationModal } from '../../components/ConfirmationModal';
import {
  ActionButton,
  DiagnosticCard,
  LoadingState,
  MetadataRow,
  WarningBanner,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { Radii, Spacing, Typography } from '../../theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'AnnotationEditor'>;

export function AnnotationEditorScreen({ navigation, route }: Props) {
  const { sessionId, annotationId, linkedEventId } = route.params;
  const { colors } = useTheme();
  const { repository } = useDiagnostics();

  const [note, setNote] = useState('');
  const [screenshotUri, setScreenshotUri] = useState<string | undefined>();
  const [screenshotLabel, setScreenshotLabel] = useState<string | undefined>();
  const [loading, setLoading] = useState(Boolean(annotationId));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!annotationId) return;
    let active = true;
    (async () => {
      try {
        const list = await repository.getAnnotationsForSession(sessionId);
        const existing = list.find(a => a.id === annotationId);
        if (active && existing) {
          setNote(existing.note);
          setScreenshotUri(existing.screenshotUri);
          setScreenshotLabel(existing.screenshotLabel);
        }
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : 'Unable to load note.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [annotationId, repository, sessionId]);

  const handlePickScreenshot = async () => {
    setError(null);
    try {
      const picked = await repository.pickScreenshotFromUser();
      if (picked) {
        setScreenshotUri(picked.uri);
        setScreenshotLabel(picked.label);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to attach screenshot.');
    }
  };

  const handleSave = async () => {
    if (!note.trim()) {
      setError('Please enter an observation note before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await repository.saveAnnotation(
        sessionId,
        note.trim(),
        annotationId,
        linkedEventId,
        screenshotUri,
        screenshotLabel,
      );
      navigation.goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save annotation.');
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!annotationId) return;
    setConfirmDelete(false);
    setSaving(true);
    try {
      await repository.deleteAnnotation(annotationId);
      navigation.goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete annotation.');
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Loading annotation..." />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      {error ? (
        <WarningBanner tone="warning" title="Notice" message={error} />
      ) : null}

      <DiagnosticCard>
        <Text style={[Typography.h3, { color: colors.textPrimary }]}>
          Observation Note
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          Notes are timestamped automatically and linked to this investigation.
        </Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          placeholder="e.g. The screen froze right after toggling airplane mode..."
          placeholderTextColor={colors.textMuted}
          style={[
            Typography.body,
            styles.input,
            {
              backgroundColor: colors.surfaceInset,
              borderColor: colors.border,
              color: colors.textPrimary,
            },
          ]}
        />
        {linkedEventId ? (
          <MetadataRow label="Linked Event ID" value={linkedEventId} mono />
        ) : null}
        {screenshotLabel ? (
          <MetadataRow label="Attached Screenshot" value={screenshotLabel} />
        ) : null}

        <ActionButton
          label={
            screenshotLabel
              ? 'Change User-Selected Screenshot'
              : 'Attach Screenshot (User Picker)'
          }
          variant="secondary"
          icon={<ImagePlus size={16} color={colors.textPrimary} />}
          onPress={handlePickScreenshot}
        />
        {screenshotLabel ? (
          <ActionButton
            label="Remove Attached Screenshot"
            variant="ghost"
            onPress={() => {
              setScreenshotUri(undefined);
              setScreenshotLabel(undefined);
            }}
          />
        ) : null}
      </DiagnosticCard>

      <WarningBanner
        tone="accent"
        title="Consent-Only Attachments"
        message="Bug Passport never captures screenshots silently. Attachments are selected strictly by you via the Android system picker."
      />

      <View style={styles.actions}>
        <ActionButton
          label={annotationId ? 'Update Note' : 'Save Timestamped Note'}
          loading={saving}
          onPress={handleSave}
        />
        {annotationId ? (
          <ActionButton
            label="Delete Note"
            variant="danger"
            icon={<Trash2 size={16} color={colors.onAccent} />}
            onPress={() => setConfirmDelete(true)}
          />
        ) : null}
      </View>

      <ConfirmationModal
        visible={confirmDelete}
        title="Delete Annotation?"
        message="This removes the manual note from the investigation timeline."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    minHeight: 120,
    textAlignVertical: 'top',
  },
  actions: {
    gap: Spacing.sm,
  },
});
