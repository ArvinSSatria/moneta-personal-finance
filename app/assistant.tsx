import { router, useFocusEffect } from 'expo-router';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowLeft, Camera, CheckCircle2, ChevronRight, MessageCircle, Send } from 'lucide-react-native';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText as Text } from '@/src/components/app-text';
import { AppButton, ChoiceChip, Field, InlineMessage, Input, MoneyInput } from '@/src/components/form-controls';
import { Surface } from '@/src/components/screen';
import { listCategories } from '@/src/database/repositories/categories';
import { addContribution, listGoals, type SavingsGoal } from '@/src/database/repositories/planning';
import { createTransaction, duplicateKey, findPotentialDuplicate } from '@/src/database/repositories/transactions';
import { InsufficientWalletBalanceError, listWallets } from '@/src/database/repositories/wallets';
import { inferCategory, parseLocalEntry, reviseDraft, type ChatDraft } from '@/src/features/chat/parse-entry';
import { parseReceipt } from '@/src/features/chat/parse-receipt';
import { ChatDoodleBackground } from '@/src/features/chat/chat-doodle-background';
import { loadChatHistory, saveChatHistory, type ChatMessage } from '@/src/features/chat/chat-history';
import { DateField } from '@/src/features/transactions/date-field';
import { findDuplicatePhoto, fingerprintPhoto, rememberReceiptPhoto } from '@/src/features/transactions/receipt-fingerprint';
import { getEmergencyFundSettings, syncEmergencyFundReminder } from '@/src/features/goals/emergency-fund';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import type { Category, Wallet } from '@/src/types/finance';
import { parseRupiahInput } from '@/src/utils/money';
import { pickPhoto, removeStoredPhoto, storePhoto } from '@/src/utils/photos';
import { usePrivateRupiah } from '@/src/utils/use-private-rupiah';

export default function AssistantScreen() {
  const db = useSQLiteContext();
  const { colors, scheme } = useTheme();
  const { language, t, categoryName, date: formatDate } = useI18n();
  const formatRupiah = usePrivateRupiah();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const shouldScrollToLatest = useRef(true);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState<ChatDraft | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [editingDraft, setEditingDraft] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creditOffer, setCreditOffer] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<{ key: string; id: number; photoHash: string | null } | null>(null);

  useEffect(() => {
    let active = true;
    loadChatHistory().then((history) => {
      if (active) { setMessages(history.messages); setDraft(history.draft); setHistoryLoaded(true); }
    }).catch((cause: unknown) => {
      if (active) { setError(cause instanceof Error ? cause.message : String(cause)); setHistoryLoaded(true); }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!historyLoaded) return;
    void saveChatHistory({ messages, draft }).catch((cause: unknown) =>
      setError(cause instanceof Error ? cause.message : String(cause)));
  }, [messages, draft, historyLoaded]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    Promise.all([listWallets(db), listCategories(db), listGoals(db)])
      .then(([nextWallets, nextCategories, nextGoals]) => {
        if (active) { setWallets(nextWallets); setCategories(nextCategories); setGoals(nextGoals); setError(null); }
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load chatbot data.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db]));

  const addMessage = (role: ChatMessage['role'], text: string, details: Partial<ChatMessage> = {}) => {
    shouldScrollToLatest.current = true;
    setMessages((previous) => [...previous, { id: Date.now() + Math.random(), role, text, createdAt: new Date().toISOString(), ...details }]);
  };

  const scrollToLatest = () => {
    shouldScrollToLatest.current = true;
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
  };

  const submit = (value = input) => {
    const text = value.trim();
    if (!text || loading || !historyLoaded || saving || scanning) return;
    addMessage('user', text);
    setInput('');
    setError(null);
    const lower = text.toLocaleLowerCase();
    if (draft && /^(ya|yes|y|simpan|save|konfirmasi)$/i.test(text)) {
      void save();
      return;
    }
    if (draft && /^(batal|cancel|tidak|no)$/i.test(text)) {
      setDraft(null);
      setDuplicateWarning(null);
      setCreditOffer(false);
      setEditingDraft(false);
      addMessage('assistant', t('Okay, I cancelled that draft.'));
      scrollToLatest();
      return;
    }
    if (draft && /^(piutang|receivable)$/i.test(text)) {
      addMessage('assistant', t('For a purchase you have not fully paid, the remainder is debt you owe. A receivable is money someone else owes you. Enter only what you paid in the draft, then record the remainder under Debts.'));
      setEditingDraft(true);
      scrollToLatest();
      return;
    }
    if (draft && /^(utang|kredit|cicilan|debt|credit)$/i.test(text)) {
      addMessage('assistant', t('Enter only the amount paid now in the draft. Record the unpaid remainder under Profile > Debts and receivables as I owe. If nothing was paid yet, cancel the expense draft and record the debt only.'));
      setEditingDraft(true);
      scrollToLatest();
      return;
    }
    if (draft && /^(sebagian|partial|dompet lain|another wallet)$/i.test(text)) {
      addMessage('assistant', t('Edit the draft to match the wallet and amount actually paid. If there is an unpaid remainder, record it separately as debt.'));
      setEditingDraft(true);
      scrollToLatest();
      return;
    }
    if (draft) {
      const fresh = parseLocalEntry(text, wallets, categories, goals);
      if (fresh) {
        setDraft(fresh);
        setDuplicateWarning(null);
        setEditingDraft(false);
        addMessage('assistant', t('I prepared a new draft. Review it before saving.'));
        scrollToLatest();
        return;
      }
      const revised = reviseDraft(text, draft, wallets, categories, goals);
      if (revised) {
        setDraft(revised);
        setDuplicateWarning(null);
        setEditingDraft(false);
        addMessage('assistant', t('Updated. Please review the draft again.'));
        scrollToLatest();
        return;
      }
    }
    if (/^(halo|hai|hi|hello|hey)[!?.\s]*$/i.test(text)) {
      addMessage('assistant', t('Hi! I can record income, expenses, and savings goals. Try “coffee 18k” or tap the camera to scan a receipt.'));
      scrollToLatest();
      return;
    }
    if (/\b(tutorial|bantuan|help|panduan|bisa apa)\b/i.test(lower)) {
      addMessage('assistant', t('Write an expense, income, or saving with an amount. You can reply YES to save, CANCEL to discard, or send a correction such as “30 ribu”. The camera reads receipts on your device.'));
      scrollToLatest();
      return;
    }
    if (/\b(ai|api|offline|lokal|local)\b/i.test(lower)) {
      addMessage('assistant', t('I use local rules for chat and on-device text recognition for receipts. Your entries are saved on this device.'));
      scrollToLatest();
      return;
    }
    const next = parseLocalEntry(text, wallets, categories, goals);
    if (next) {
      setDraft(next);
      setEditingDraft(false);
      addMessage('assistant', t('I prepared a draft. Review it, then reply YES to save or CANCEL to discard. You can also send a correction.'));
    } else {
      addMessage('assistant', t('I could not identify the amount and type. Try “lunch 35k” or “salary 2 million”.'));
    }
    scrollToLatest();
  };

  const scanReceipt = async (source: 'camera' | 'gallery') => {
    setError(null);
    try {
      const uri = await pickPhoto(source);
      if (!uri) return;
      setDuplicateWarning(null);
      setScanning(true);
      const savedUri = await storePhoto(uri);
      addMessage('user', t('Scan this receipt'), { imageUri: savedUri });
      const previousPhoto = await findDuplicatePhoto(db, await fingerprintPhoto(savedUri)).catch(() => null);
      if (previousPhoto) addMessage('assistant', t('This receipt photo has been used before. Review the draft before saving another transaction.'));
      const prepareManualReceipt = () => {
        setDraft({ kind: 'expense', amount: 0, date: format(new Date(), 'yyyy-MM-dd'), description: '',
          walletId: wallets.length === 1 ? wallets[0].id : null, categoryId: null, goalId: null, photoUri: savedUri });
        setEditingDraft(true);
        addMessage('assistant', t('Automatic receipt reading needs a new app build. Your photo is attached; enter the amount and details below.'));
      };
      if (!requireOptionalNativeModule('ExpoTextExtractor')) { prepareManualReceipt(); return; }
      const { extractTextFromImage, isSupported } = await import('expo-text-extractor');
      if (!isSupported) { prepareManualReceipt(); return; }
      const ocrUri = Platform.OS === 'android' ? uri.replace(/^file:\/\//, '') : uri;
      const lines = await extractTextFromImage(ocrUri);
      if (!lines.length) throw new Error('No text found on the receipt. Try a clearer photo.');
      const receipt = parseReceipt(lines);
      setDraft({ kind: 'expense', amount: receipt.amount ?? 0, date: receipt.date ?? format(new Date(), 'yyyy-MM-dd'),
        description: receipt.merchant ?? '', walletId: wallets.length === 1 ? wallets[0].id : null,
        categoryId: inferCategory(lines.join(' '), categories, 'expense')?.id ?? null, goalId: null, photoUri: savedUri });
      setEditingDraft(true);
      addMessage('assistant', t(receipt.amount
        ? 'I found a total on the receipt. Check the amount, category, and wallet before saving.'
        : 'I read the receipt, but could not find a reliable total. Enter the amount in the draft below.'));
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : '';
      addMessage('assistant', t(/ExpoTextExtractor|native module/i.test(detail)
        ? 'Receipt scanning requires a new app build.' : detail || 'Could not read the receipt.'));
    } finally {
      setScanning(false);
      scrollToLatest();
    }
  };

  const openReceiptOptions = () => Alert.alert(t('Scan receipt'), t(draft
    ? 'Scanning a receipt will replace the draft you are editing.' : 'Choose a photo source.'), [
    { text: t('Take photo'), onPress: () => void scanReceipt('camera') },
    { text: t('Choose from gallery'), onPress: () => void scanReceipt('gallery') },
    { text: t('Cancel'), style: 'cancel' },
  ]);

  const save = async (allowDuplicate = false) => {
    if (!draft || savingRef.current) return;
    if (!Number.isSafeInteger(draft.amount) || draft.amount <= 0) { setError('Enter a positive amount.'); setEditingDraft(true); return; }
    if (draft.kind === 'saving' ? !draft.goalId : !draft.walletId || !draft.categoryId) {
      setError(draft.kind === 'saving' ? 'Choose a savings goal.' : 'Choose a category and wallet.');
      setEditingDraft(true);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    if (draft.kind !== 'saving') {
      const transactionInput = { type: draft.kind, amount: draft.amount, date: draft.date, description: draft.description,
        walletId: draft.walletId!, categoryId: draft.categoryId! };
      const key = duplicateKey(transactionInput);
      try {
        const photoHash = await fingerprintPhoto(draft.photoUri);
        if (!allowDuplicate || duplicateWarning?.key !== key || duplicateWarning.photoHash !== photoHash) {
          const photoMatch = await findDuplicatePhoto(db, photoHash);
          const duplicate = photoMatch ?? (await findPotentialDuplicate(db, transactionInput))?.id;
          if (duplicate && (duplicateWarning?.key !== key || duplicateWarning.photoHash !== photoHash)) {
            setDuplicateWarning({ key, id: duplicate, photoHash });
            addMessage('assistant', t('This looks like a transaction already saved on the same date. Review it, or tap Save anyway if it is a different purchase.'));
            scrollToLatest();
            savingRef.current = false;
            setSaving(false);
            return;
          }
        }
      } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); savingRef.current = false; setSaving(false); return; }
    }
    let storedPhotoUri: string | null = null;
    try {
      if (draft.photoUri) storedPhotoUri = await storePhoto(draft.photoUri, true);
      if (draft.kind === 'saving') {
        await addContribution(db, draft.goalId!, draft.amount, draft.date);
        await getEmergencyFundSettings(db).then((emergency) => emergency.goalId === draft.goalId
          ? syncEmergencyFundReminder(db, language) : undefined).catch(() => undefined);
        addMessage('assistant', t('Saved {amount} to your savings goal.', { amount: formatRupiah(draft.amount) }), { goalId: draft.goalId! });
      } else {
        const transaction = await createTransaction(db, { type: draft.kind, amount: draft.amount, date: draft.date,
          categoryId: draft.categoryId!, walletId: draft.walletId!, description: draft.description, photoUri: storedPhotoUri });
        await rememberReceiptPhoto(db, await fingerprintPhoto(storedPhotoUri), transaction.id).catch(() => undefined);
        const walletName = wallets.find((wallet) => wallet.id === draft.walletId)?.name ?? '';
        addMessage('assistant', t('{amount} recorded in {wallet}.', { amount: formatRupiah(draft.amount), wallet: walletName }), { transactionId: transaction.id });
      }
      setDraft(null);
      setDuplicateWarning(null);
      setEditingDraft(false);
      scrollToLatest();
    } catch (cause) {
      if (storedPhotoUri && storedPhotoUri !== draft.photoUri) removeStoredPhoto(storedPhotoUri);
      if (cause instanceof InsufficientWalletBalanceError) {
        setCreditOffer(draft.kind === 'expense');
        const wallet = wallets.find((item) => item.id === cause.walletId)?.name ?? t('Wallet');
        addMessage('assistant', t('The {wallet} balance is {available}, short by {shortage}. Nothing was saved. Did you pay from another wallet, pay only part now, or buy on credit? Choose the wallet or enter the amount actually paid; record any unpaid remainder as debt.', {
          wallet, available: formatRupiah(cause.available), shortage: formatRupiah(cause.required - cause.available),
        }));
        setEditingDraft(true);
        scrollToLatest();
      } else setError(cause instanceof Error ? cause.message : 'Could not save transaction.');
    } finally { savingRef.current = false; setSaving(false); }
  };

  const updateDraft = (change: Partial<ChatDraft>) => {
    setDuplicateWarning(null);
    setDraft((current) => current ? { ...current, ...change } : null);
  };
  const availableCategories = categories.filter((category) => category.type === draft?.kind);
  const selectedCategory = categories.find((category) => category.id === draft?.categoryId);
  const selectedWallet = wallets.find((wallet) => wallet.id === draft?.walletId);
  const selectedGoal = goals.find((goal) => goal.id === draft?.goalId);

  return <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.surface }]}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.chatHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('Back')} style={styles.backButton}>
          <ArrowLeft color={colors.text} size={22} />
        </Pressable>
        <View style={[styles.botAvatar, { backgroundColor: colors.softPrimary }]}><MessageCircle color={colors.primary} size={23} /></View>
        <View style={styles.headerLabels}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Moneta Assistant')}</Text>
          <Text style={[styles.headerSubtitle, { color: colors.muted }]}>{t('Record money by chat')}</Text>
        </View>
      </View>
      <View style={styles.chatBody}>
      <ChatDoodleBackground color={colors.primary} opacity={scheme === 'dark' ? 0.11 : 0.09} />
      <ScrollView ref={scrollRef} style={styles.chatScroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}
        onContentSizeChange={() => { if (historyLoaded && shouldScrollToLatest.current) {
          scrollRef.current?.scrollToEnd({ animated: false }); shouldScrollToLatest.current = false;
        } }}>
        {historyLoaded && messages.length === 0 && <View style={[styles.message, styles.assistantMessage, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.messageText, { color: colors.text }]}>{t('Hi! I can help record your income, expenses, and savings. Type a message or scan a receipt.')}</Text>
        </View>}
        {historyLoaded && messages.length === 0 && <View style={styles.suggestions}>
            {(language === 'id' ? ['Makan siang 35 ribu', 'Gaji 2 juta', 'Nabung 100 ribu']
              : ['Lunch 35k', 'Salary 2 million', 'Save 100k']).map((example) =>
              <Pressable key={example} onPress={() => submit(example)} accessibilityRole="button" style={[styles.suggestion, { backgroundColor: colors.softPrimary }]}>
                <Text style={[styles.suggestionText, { color: colors.primary }]}>{example}</Text>
              </Pressable>)}
        </View>}
        {loading && <InlineMessage message="Loading chatbot data…" />}
        {messages.map((message, index) => <View key={message.id}>
          {(index === 0 || format(parseISO(messages[index - 1].createdAt), 'yyyy-MM-dd') !== format(parseISO(message.createdAt), 'yyyy-MM-dd')) &&
            <View style={[styles.dateSeparator, { backgroundColor: colors.softPrimary }]}>
              <Text style={[styles.dateSeparatorText, { color: colors.primary }]}>
                {isToday(parseISO(message.createdAt)) ? t('Today') : isYesterday(parseISO(message.createdAt)) ? t('Yesterday') : formatDate(parseISO(message.createdAt), 'd MMM yyyy')}
              </Text>
            </View>}
          <View style={[styles.message, message.role === 'user' ? styles.userMessage : styles.assistantMessage,
          { backgroundColor: message.role === 'user' ? colors.primary : colors.surface,
            borderColor: message.role === 'user' ? colors.primary : colors.border }]}>
          {message.imageUri && <Image source={{ uri: message.imageUri }} style={styles.messageImage} />}
          {message.transactionId || message.goalId ? <>
            <View style={styles.savedHeading}><CheckCircle2 color={colors.income} size={19} />
              <Text style={[styles.savedTitle, { color: colors.income }]}>{t('Saved')}</Text></View>
            <Text style={[styles.messageText, { color: colors.text }]}>{message.text}</Text>
            <Pressable onPress={() => message.transactionId
              ? router.push({ pathname: '/transactions/[id]', params: { id: String(message.transactionId) } })
              : router.push('/goals')} accessibilityRole="button" style={[styles.savedLink, { borderTopColor: colors.border }]}>
              <Text style={[styles.savedLinkText, { color: colors.primary }]}>{t(message.transactionId ? 'View transaction' : 'View savings goal')}</Text>
              <ChevronRight color={colors.primary} size={18} />
            </Pressable>
          </> : <Text style={[styles.messageText, { color: message.role === 'user' ? (scheme === 'dark' ? '#101923' : '#FFFFFF') : colors.text }]}>{message.text}</Text>}
          </View>
        </View>)}
        {scanning && <View style={[styles.message, styles.assistantMessage, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.messageText, { color: colors.muted }]}>{t('Reading receipt on this device…')}</Text>
        </View>}
        {draft && <Surface>
          <View style={styles.draft}>
            <Text style={[styles.draftTitle, { color: colors.text }]}>{t('Review entry')}</Text>
            <Text style={[styles.draftType, { color: colors.primary }]}>{t(draft.kind === 'saving' ? 'Savings goal' : draft.kind === 'income' ? 'Income' : 'Expense')}</Text>
            <Text style={[styles.draftAmount, { color: colors.text }]}>{draft.amount > 0 ? formatRupiah(draft.amount) : t('Amount needed')}</Text>
            <Text style={[styles.draftSummary, { color: colors.muted }]}>
              {draft.kind === 'saving'
                ? selectedGoal?.name ?? t('Choose a savings goal.')
                : `${selectedCategory ? categoryName(selectedCategory.name, Boolean(selectedCategory.is_default)) : t('Choose a category.')} · ${selectedWallet?.name ?? t('Choose a wallet.')}`}
            </Text>
            <Text style={[styles.draftSummary, { color: colors.muted }]}>{formatDate(parseISO(draft.date), 'd MMM yyyy')}</Text>
            {draft.kind === 'saving' && <InlineMessage message="Goal progress is a planning record. Move money between wallets separately." />}
            <Pressable onPress={() => setEditingDraft((current) => !current)} accessibilityRole="button" accessibilityState={{ expanded: editingDraft }}
              style={styles.editDetailsButton}>
              <Text style={[styles.editDetailsText, { color: colors.primary }]}>{t(editingDraft ? 'Hide details' : 'Edit details')}</Text>
            </Pressable>
            {editingDraft && <>
            {draft.photoUri && <Image source={{ uri: draft.photoUri }} style={styles.draftImage} />}
            <Field label="Amount (IDR)">
              <MoneyInput value={String(draft.amount || '')} onChangeText={(value) => updateDraft({ amount: parseRupiahInput(value) ?? 0 })} />
            </Field>
            {draft.kind === 'saving' ? <>
              <Field label="Savings goal">
                <View style={styles.choices}>{goals.map((goal) => <ChoiceChip key={goal.id} label={goal.name} translateLabel={false}
                  selected={draft.goalId === goal.id} onPress={() => updateDraft({ goalId: goal.id })} />)}</View>
                {goals.length === 0 && <>
                  <InlineMessage message="Create a savings goal first." />
                  <AppButton title="Create a savings goal" onPress={() => router.push('/goals')} secondary />
                </>}
              </Field>
            </> : <>
              <Field label="Wallet">
                <View style={styles.choices}>{wallets.map((wallet) => <ChoiceChip key={wallet.id} label={wallet.name} translateLabel={false}
                  selected={draft.walletId === wallet.id} onPress={() => updateDraft({ walletId: wallet.id })} />)}</View>
                {wallets.length === 0 && <AppButton title="Create a wallet" onPress={() => router.push('/wallets/new')} secondary />}
              </Field>
              <Field label="Category">
                <View style={styles.choices}>{availableCategories.map((category) => <ChoiceChip key={category.id}
                  label={categoryName(category.name, Boolean(category.is_default))} translateLabel={false}
                  selected={draft.categoryId === category.id} onPress={() => updateDraft({ categoryId: category.id })} />)}</View>
              </Field>
              <Field label="Description (optional)"><Input value={draft.description} onChangeText={(description) => updateDraft({ description })} maxLength={160} /></Field>
            </>}
            <Field label="Date"><DateField value={draft.date} onChange={(date) => updateDraft({ date })} /></Field>
            </>}
            {error && <InlineMessage message={error} danger />}
            {duplicateWarning && draft.kind !== 'saving' && duplicateWarning.key === duplicateKey({ type: draft.kind,
              amount: draft.amount, date: draft.date, description: draft.description,
              walletId: draft.walletId ?? 0, categoryId: draft.categoryId ?? 0 }) && <View style={[styles.duplicateNotice, { backgroundColor: colors.softExpense }]}>
              <Text style={[styles.draftSummary, { color: colors.text }]}>{t('Possible duplicate transaction')}</Text>
              <Pressable onPress={() => router.push({ pathname: '/transactions/[id]', params: { id: String(duplicateWarning.id) } })}
                accessibilityRole="button"><Text style={[styles.editDetailsText, { color: colors.primary }]}>{t('View existing transaction')}</Text></Pressable>
              <AppButton title="Save anyway" secondary onPress={() => void save(true)} loading={saving} />
            </View>}
            {creditOffer && draft.kind === 'expense' && <AppButton title="Buy on credit" secondary onPress={() => {
              const current = draft;
              setDraft(null); setCreditOffer(false); setEditingDraft(false);
              router.push({ pathname: '/add', params: { mode: 'credit', total: String(current.amount), description: current.description,
                categoryId: String(current.categoryId ?? ''), walletId: String(current.walletId ?? ''), date: current.date } });
            }} />}
            <AppButton title="Save entry" onPress={() => void save()} loading={saving} />
            <AppButton title="Cancel" onPress={() => { setDraft(null); setEditingDraft(false); setError(null); }} secondary />
          </View>
        </Surface>}
        {!draft && error && <InlineMessage message={error} danger />}
      </ScrollView>
      </View>
      <View style={[styles.composer, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        <Pressable onPress={() => Platform.OS === 'web' ? void scanReceipt('gallery') : openReceiptOptions()}
          disabled={loading || !historyLoaded || scanning || saving} accessibilityRole="button" accessibilityLabel={t('Scan receipt')}
          style={styles.cameraButton}><Camera color={colors.primary} size={23} /></Pressable>
        <Input value={input} onChangeText={setInput} placeholder="Type a transaction..." accessibilityLabel="Type a transaction" style={styles.composerInput}
          onSubmitEditing={() => submit()} returnKeyType="send" />
        <Pressable onPress={() => submit()} disabled={!input.trim() || loading || !historyLoaded || saving || scanning} accessibilityRole="button" accessibilityLabel={t('Send')}
          style={[styles.sendButton, { backgroundColor: colors.primary, opacity: !input.trim() || loading || !historyLoaded || saving || scanning ? 0.45 : 1 }]}>
          <Send color={scheme === 'dark' ? '#101923' : '#FFFFFF'} size={20} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  chatHeader: { minHeight: 66, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  backButton: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
  botAvatar: { width: 42, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  headerLabels: { flex: 1 },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  headerSubtitle: { fontSize: typography.caption, marginTop: 2 },
  chatBody: { flex: 1, overflow: 'hidden' },
  chatScroll: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  suggestion: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  suggestionText: { fontSize: typography.label, fontWeight: '600' },
  dateSeparator: { alignSelf: 'center', borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, marginBottom: spacing.md },
  dateSeparatorText: { fontSize: typography.caption, fontWeight: '600' },
  message: { maxWidth: '88%', borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  userMessage: { alignSelf: 'flex-end' },
  assistantMessage: { alignSelf: 'flex-start' },
  messageText: { fontSize: typography.body, lineHeight: 22 },
  messageImage: { width: 160, height: 160, borderRadius: radius.sm },
  savedHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  savedTitle: { fontSize: typography.body, fontWeight: '700' },
  savedLink: { borderTopWidth: 1, paddingTop: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  savedLinkText: { fontSize: typography.label, fontWeight: '700' },
  draft: { gap: spacing.lg },
  draftImage: { width: '100%', height: 180, borderRadius: radius.md },
  draftTitle: { fontSize: 19, fontWeight: '700' },
  draftType: { fontSize: typography.label, fontWeight: '700' },
  draftAmount: { fontSize: 25, fontWeight: '700', fontVariant: ['tabular-nums'] },
  draftSummary: { fontSize: typography.label, lineHeight: 19 },
  editDetailsButton: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  editDetailsText: { fontSize: typography.label, fontWeight: '700' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  duplicateNotice: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  composer: { borderTopWidth: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  cameraButton: { width: 40, height: 48, alignItems: 'center', justifyContent: 'center' },
  composerInput: { flex: 1, minHeight: 48 },
  sendButton: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
