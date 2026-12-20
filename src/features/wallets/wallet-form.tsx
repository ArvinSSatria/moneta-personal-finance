import { zodResolver } from '@hookform/resolvers/zod';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { AppButton, ChoiceChip, Field, InlineMessage, Input, MoneyInput } from '@/src/components/form-controls';
import { createWallet, getWallet, updateWallet } from '@/src/database/repositories/wallets';
import { walletSchema, type WalletFormValues } from '@/src/features/wallets/wallet-schema';
import { spacing } from '@/src/theme/tokens';
import { parseRupiahInput } from '@/src/utils/money';

export function WalletForm({ walletId, onSaved }: { walletId?: number; onSaved: () => void }) {
  const db = useSQLiteContext();
  const [loading, setLoading] = useState(Boolean(walletId));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { control, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<WalletFormValues>({
    resolver: zodResolver(walletSchema),
    defaultValues: { name: '', initialBalanceText: '0', type: 'cash' },
  });
  const type = watch('type');

  useEffect(() => {
    if (!walletId) return;
    let active = true;
    getWallet(db, walletId).then((wallet) => {
      if (!active) return;
      if (!wallet) { setLoadError('Wallet not found.'); return; }
      reset({ name: wallet.name, initialBalanceText: String(wallet.initial_balance), type: wallet.type });
    }).catch((error: unknown) => {
      if (active) setLoadError(error instanceof Error ? error.message : 'Could not load wallet.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, walletId, reset]);

  const save = handleSubmit(async (values) => {
    setSaveError(null);
    const initialBalance = parseRupiahInput(values.initialBalanceText);
    if (initialBalance === null) return;
    try {
      const input = { name: values.name, initialBalance, type: values.type };
      if (walletId) await updateWallet(db, walletId, input);
      else await createWallet(db, input);
      onSaved();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save wallet.');
    }
  });

  if (loading) return <InlineMessage message="Loading wallet…" />;
  if (loadError) return <InlineMessage message={loadError} danger />;

  return (
    <View style={styles.form}>
      <Field label="Wallet name" error={errors.name?.message}>
        <Controller control={control} name="name" render={({ field: { onChange, onBlur, value } }) => (
          <Input value={value} onBlur={onBlur} onChangeText={onChange} placeholder="e.g. Cash or Main Bank" maxLength={40} accessibilityLabel="Wallet name" />
        )} />
      </Field>
      <Field label="Wallet type" error={errors.type?.message}>
        <View style={styles.choices}>
          <ChoiceChip label="Cash" selected={type === 'cash'} onPress={() => setValue('type', 'cash')} />
          <ChoiceChip label="Bank" selected={type === 'bank'} onPress={() => setValue('type', 'bank')} />
          <ChoiceChip label="E-wallet" selected={type === 'ewallet'} onPress={() => setValue('type', 'ewallet')} />
        </View>
      </Field>
      <Field label="Opening balance (IDR)" error={errors.initialBalanceText?.message}>
        <Controller control={control} name="initialBalanceText" render={({ field: { onChange, onBlur, value } }) => (
          <MoneyInput value={value} onBlur={onBlur} onChangeText={onChange} accessibilityLabel="Opening balance in Rupiah" />
        )} />
        <InlineMessage message="Balance includes opening balance, income, expenses, and transfers. Editing the opening balance changes the calculated balance." />
      </Field>
      {saveError ? <InlineMessage message={saveError} danger /> : null}
      <AppButton title={walletId ? 'Save wallet' : 'Create wallet'} onPress={save} loading={isSubmitting} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
