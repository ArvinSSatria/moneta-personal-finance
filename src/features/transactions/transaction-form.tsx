import { zodResolver } from '@hookform/resolvers/zod';
import { format } from 'date-fns';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { AppButton, ChoiceChip, Field, InlineMessage, Input, MoneyInput } from '@/src/components/form-controls';
import { PhotoField } from '@/src/components/photo-field';
import { photoReferencedByChat } from '@/src/features/chat/chat-history';
import { listCategories } from '@/src/database/repositories/categories';
import { createTransaction, duplicateKey, findPotentialDuplicate, getTransaction, updateTransaction } from '@/src/database/repositories/transactions';
import { InsufficientWalletBalanceError, listWallets } from '@/src/database/repositories/wallets';
import { DateField } from '@/src/features/transactions/date-field';
import { findDuplicatePhoto, fingerprintPhoto, forgetReceiptPhoto, rememberReceiptPhoto } from '@/src/features/transactions/receipt-fingerprint';
import { transactionSchema, type TransactionFormValues } from '@/src/features/transactions/transaction-schema';
import { useI18n } from '@/src/i18n';
import { spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Category, Wallet } from '@/src/types/finance';
import { CategoryIcon } from '@/src/features/categories/category-icon';
import { parseRupiahInput } from '@/src/utils/money';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';
import { removeStoredPhoto, storePhoto } from '@/src/utils/photos';

const today = () => format(new Date(), 'yyyy-MM-dd');

export function TransactionForm({ transactionId, onSaved, onCreateWallet, onCreateCategory }: {
  transactionId?: number;
  onSaved: (id: number) => void;
  onCreateWallet: () => void;
  onCreateCategory: () => void;
}) {
  const formatRupiah = usePrivateRupiah();
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const { t, categoryName } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [savedPhotoUri, setSavedPhotoUri] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ id: number; key: string; photoHash: string | null } | null>(null);
  const submittingRef = useRef(false);
  const { control, handleSubmit, reset, watch, setValue, getValues, formState: { errors, isSubmitting } } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: { type: 'expense', amountText: '', categoryId: 0, walletId: 0, description: '', date: today() },
  });
  const type = watch('type');
  const amount = parseRupiahInput(watch('amountText'));
  const currentValues = watch();
  const currentDuplicateKey = duplicateKey({ type: currentValues.type, amount: amount ?? 0, date: currentValues.date,
    description: currentValues.description, walletId: currentValues.walletId, categoryId: currentValues.categoryId });
  const visibleCategories = categories.filter((category) => category.type === type);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    Promise.all([listCategories(db), listWallets(db), transactionId ? getTransaction(db, transactionId) : Promise.resolve(null)])
      .then(([nextCategories, nextWallets, transaction]) => {
        if (!active) return;
        setCategories(nextCategories);
        setWallets(nextWallets);
        if (transactionId) {
          if (!transaction) throw new Error('Transaction not found.');
          reset({ type: transaction.type, amountText: String(transaction.amount), categoryId: transaction.category_id,
            walletId: transaction.wallet_id, description: transaction.description, date: transaction.date });
          setPhotoUri(transaction.photo_uri);
          setSavedPhotoUri(transaction.photo_uri);
        } else {
          const values = getValues();
          if (!nextWallets.some((wallet) => wallet.id === values.walletId)) {
            setValue('walletId', nextWallets[0]?.id ?? 0);
          }
          if (!nextCategories.some((category) => category.id === values.categoryId && category.type === values.type)) {
            setValue('categoryId', nextCategories.find((category) => category.type === values.type)?.id ?? 0);
          }
        }
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (active) { setLoadError(error instanceof Error ? error.message : 'Could not load transaction data.'); setLoading(false); }
      });
    return () => { active = false; };
  }, [db, transactionId, reset, getValues, setValue, reload]));

  const save = async (allowDuplicate = false) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    try { await handleSubmit(async (values) => {
    setSaveError(null);
    const selectedCategory = categories.find((category) => category.id === values.categoryId && category.type === values.type);
    const selectedWallet = wallets.find((wallet) => wallet.id === values.walletId);
    const parsedAmount = parseRupiahInput(values.amountText);
    if (!selectedCategory || !selectedWallet || parsedAmount === null) {
      setSaveError('Choose a valid category, wallet, and amount.');
      return;
    }
    const inputKey = duplicateKey({ type: values.type, amount: parsedAmount, categoryId: values.categoryId,
      walletId: values.walletId, description: values.description, date: values.date });
    const photoHash = await fingerprintPhoto(photoUri);
    try {
      if (!allowDuplicate || duplicate?.key !== inputKey || duplicate.photoHash !== photoHash) {
        const photoMatch = await findDuplicatePhoto(db, photoHash, transactionId);
        const match = photoMatch ?? (await findPotentialDuplicate(db, { type: values.type, amount: parsedAmount, categoryId: values.categoryId,
          walletId: values.walletId, description: values.description, date: values.date }, transactionId))?.id;
        if (match) { setDuplicate({ id: match, key: inputKey, photoHash }); return; }
      }
    } catch (cause) { setSaveError(cause instanceof Error ? cause.message : String(cause)); return; }
    setDuplicate(null);
    let storedPhotoUri = photoUri;
    let newStoredPhoto = false;
    try {
      if (photoUri && photoUri !== savedPhotoUri) {
        storedPhotoUri = await storePhoto(photoUri);
        newStoredPhoto = storedPhotoUri !== photoUri;
      }
      const input = { type: values.type, amount: parsedAmount, categoryId: values.categoryId, walletId: values.walletId,
        description: values.description, date: values.date, photoUri: storedPhotoUri };
      if (transactionId) {
        await updateTransaction(db, transactionId, input);
        if (savedPhotoUri && savedPhotoUri !== storedPhotoUri) await forgetReceiptPhoto(db, await fingerprintPhoto(savedPhotoUri), transactionId).catch(() => undefined);
        await rememberReceiptPhoto(db, photoHash, transactionId).catch(() => undefined);
        if (savedPhotoUri && savedPhotoUri !== storedPhotoUri && !await photoReferencedByChat(savedPhotoUri)) removeStoredPhoto(savedPhotoUri);
        onSaved(transactionId);
      } else {
        const transaction = await createTransaction(db, input);
        await rememberReceiptPhoto(db, photoHash, transaction.id).catch(() => undefined);
        reset({ ...values, amountText: '', description: '', date: today() });
        setPhotoUri(null);
        onSaved(transaction.id);
      }
    } catch (error) {
      if (newStoredPhoto) removeStoredPhoto(storedPhotoUri);
      if (error instanceof InsufficientWalletBalanceError) {
        setSaveError(t('The {wallet} balance is {available}, short by {shortage}. Choose another wallet or enter only the amount actually paid. Record the unpaid part as debt.', {
          wallet: wallets.find((wallet) => wallet.id === error.walletId)?.name ?? t('Wallet'),
          available: formatRupiah(error.available), shortage: formatRupiah(error.required - error.available),
        }));
      } else setSaveError(error instanceof Error ? t(error.message) : t('Could not save transaction.'));
    }
    })(); } finally { submittingRef.current = false; }
  };

  if (loading) return <InlineMessage message="Loading transaction form…" />;
  if (loadError) return <View style={styles.form}><InlineMessage message={loadError} danger /><AppButton title="Try again" onPress={() => setReload((value) => value + 1)} secondary /></View>;
  if (wallets.length === 0) return (
    <View style={styles.form}>
      <InlineMessage message="Create a wallet before adding a transaction. Your wallet holds the opening balance and future entries." />
      <AppButton title="Create a wallet" onPress={onCreateWallet} />
    </View>
  );

  return (
    <View style={styles.form}>
      <Field label="Type">
        <View style={styles.choices}>
          <ChoiceChip label="Expense" selected={type === 'expense'} onPress={() => {
            setValue('type', 'expense', { shouldValidate: true });
            setValue('categoryId', categories.find((category) => category.type === 'expense')?.id ?? 0, { shouldValidate: true });
          }} />
          <ChoiceChip label="Income" selected={type === 'income'} onPress={() => {
            setValue('type', 'income', { shouldValidate: true });
            setValue('categoryId', categories.find((category) => category.type === 'income')?.id ?? 0, { shouldValidate: true });
          }} />
        </View>
      </Field>

      <Field label="Amount (IDR)" error={errors.amountText?.message}>
        <Controller control={control} name="amountText" render={({ field: { onChange, onBlur, value } }) => (
          <MoneyInput value={value} onBlur={onBlur} onChangeText={onChange} accessibilityLabel="Amount in Rupiah" />
        )} />
        {amount !== null && amount > 0 ? <Text style={[styles.hint, { color: colors.muted }]}>{formatRupiah(amount)}</Text> : null}
      </Field>

      <Field label="Category" error={errors.categoryId?.message}>
        <Controller control={control} name="categoryId" render={({ field: { onChange, value } }) => (
          <View style={styles.choices}>{visibleCategories.map((category) => (
            <ChoiceChip key={category.id} label={categoryName(category.name, Boolean(category.is_default))} translateLabel={false} selected={value === category.id} onPress={() => onChange(category.id)}
              leading={<CategoryIcon name={category.icon} color={value === category.id ? colors.primary : category.color} size={17} />} />
          ))}</View>
        )} />
        <Pressable accessibilityRole="button" onPress={onCreateCategory}><Text style={[styles.hint, { color: colors.primary }]}>{t('+ Add a category')}</Text></Pressable>
      </Field>

      <Field label="Wallet" error={errors.walletId?.message}>
        <Controller control={control} name="walletId" render={({ field: { onChange, value } }) => (
          <View style={styles.choices}>{wallets.map((wallet) => (
            <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false} selected={value === wallet.id} onPress={() => onChange(wallet.id)} />
          ))}</View>
        )} />
        <Pressable accessibilityRole="button" onPress={onCreateWallet}><Text style={[styles.hint, { color: colors.primary }]}>{t('+ Add another wallet')}</Text></Pressable>
      </Field>

      <Field label="Date" error={errors.date?.message}>
        <Controller control={control} name="date" render={({ field: { onChange, value } }) => <DateField value={value} onChange={onChange} />} />
      </Field>

      <Field label="Description (optional)" error={errors.description?.message}>
        <Controller control={control} name="description" render={({ field: { onChange, onBlur, value } }) => (
          <Input value={value} onBlur={onBlur} onChangeText={onChange} placeholder="What was this for?"
            maxLength={160} accessibilityLabel="Description" />
        )} />
      </Field>

      <PhotoField uri={photoUri} onChange={(uri) => { setPhotoUri(uri); setDuplicate(null); }} />

      {duplicate?.key === currentDuplicateKey && <View style={[styles.duplicate, { backgroundColor: colors.softExpense }]}>
        <Text style={[styles.duplicateTitle, { color: colors.text }]}>{t('Possible duplicate transaction')}</Text>
        <Text style={[styles.hint, { color: colors.muted }]}>{t('A transaction with the same amount, date, and details already exists. Check it before saving again.')}</Text>
        <Pressable onPress={() => router.push({ pathname: '/transactions/[id]', params: { id: String(duplicate.id) } })}
          accessibilityRole="button"><Text style={[styles.hint, { color: colors.primary }]}>{t('View existing transaction')}</Text></Pressable>
        <AppButton title="Save anyway" secondary onPress={() => { void save(true); }} loading={isSubmitting} />
      </View>}
      {saveError ? <InlineMessage message={saveError} danger /> : null}
      <AppButton title={transactionId ? 'Save changes' : 'Add transaction'} onPress={() => { void save(); }} loading={isSubmitting} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hint: { fontSize: typography.label, lineHeight: 19 },
  duplicate: { gap: spacing.sm, padding: spacing.md, borderRadius: 12 },
  duplicateTitle: { fontSize: typography.body, fontWeight: '700' },
});
