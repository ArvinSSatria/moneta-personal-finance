# Moneta

Moneta is an offline-first personal finance app for iPhone, built with Expo, React Native, TypeScript, and Expo Router.

## Current status: Phase 6 validation

The project has a five-tab navigation shell (Home, Activity, Add, Stats, Profile) with a centered Add action and balanced pairs of tabs on either side, shared design tokens, safe-area-aware screens, and a System / Light / Dark appearance setting. The appearance choice is stored on the device.

Profile also offers Bahasa Indonesia and English. The choice is stored on the device and updates navigation, screens, dates, forms, alerts, and built-in category labels. Custom category and wallet names remain as entered. Existing installations keep English until another language is selected.

The interface uses Inter Regular, Medium, and SemiBold. Money values use tabular numerals and restrained weights so balances stay easy to scan without making every label bold. Fonts load at startup in Expo Go.

The spacing scale is defined in `src/theme/tokens.ts`: 8 px within related content, 16 px between screen sections and form fields and inside standard cards, and 24 px for screen side margins. The shared `Screen` and `Surface` components apply these defaults. Use `Surface compact` for option lists, which keep 48 px touch rows. Keep the bottom navigation inside the iPhone safe area.

SQLite opens during app startup and runs versioned migrations. Version 1 creates transactions, categories, wallets, budgets, and settings with foreign keys and integer Rupiah amounts. Fourteen default categories are inserted once; no sample transactions or wallets are created.

You can create and edit wallets from Profile, create custom categories, and add income or expense transactions. Activity lists saved entries with description search, type/category/period filters, sorting, and pagination. Each entry has a detail screen with edit and delete actions. The Add tab requires a wallet before saving a transaction. Profile shows local category and wallet counts.

The Add tab and Wallets screen also offer transfers between two wallets. A transfer needs a positive amount and enough money in the source wallet. It appears in Activity and recent activity, changes both wallet balances, and leaves income, expense, statistics, and budgets unchanged. Its detail screen can delete the transfer.

Profile > Assets records property, vehicles, investments, and other valuable items with an optional purchase price, a manually updated current value, and an optional remaining loan. Assets can be added, edited, and deleted. The Assets screen shows net worth as wallet balances plus current asset values minus remaining loans. Purchase prices are for reference and do not affect net worth. Asset values stay separate from wallet balances and do not affect income, expenses, or budgets.

Each asset has a detail page with its ownership date, purchase price, current value, and value history. Updating its value records a dated history entry without creating income or expense. Selling an asset records the sale proceeds in a chosen wallet, sets the asset value to zero, and keeps the sale outside income and budgets. An accidental sale can be undone; any remaining loan stays recorded until edited.

The transaction date field uses a compact calendar with localized month and weekday labels. Month arrows change the visible month; selecting a day updates the transaction date. The calendar grid is checked with `npm run test:calendar`.

Home reads actual SQLite data: total balance across wallets, income and expenses for the current month, monthly net flow, and the five most recent transactions. The balance includes each wallet's opening balance once and all income and expenses regardless of month. Home refreshes whenever you return to its tab.

Stats shows a six-month income and expense chart, the selected month's totals, the expense difference from the previous month, and category spending with percentages. Use the month arrows to browse history. Monthly budgets can be created, edited, and deleted by expense category. Budget usage comes from transactions in that month; Home shows the current month's aggregate progress and the number of categories over budget. No sample financial data is created.

## Run

1. Install dependencies with `npm install`.
2. Sign in to Expo CLI with `npx expo login`, following the link shown in the terminal. Verify the account with `npx expo whoami`.
3. Start Metro with `npm start`. This explicitly creates an Expo Go QR code, even when `expo-dev-client` is installed.
4. Install Expo Go on the iPhone from the App Store, then sign in with the same Expo account and scan the QR code. The iPhone and development computer should be on the same network.

If iPhone Camera says it cannot find usable data, open the project from Expo Go using the `exp://` URL shown by Expo CLI. Check that the URL uses the computer's Wi-Fi IPv4 address, not `127.0.0.1` or `localhost`. On Windows PowerShell, set `$env:REACT_NATIVE_PACKAGER_HOSTNAME = '<computer Wi-Fi IPv4>'` before running `npx expo start --go --lan`. Expo Go needs Local Network permission on iPhone, and the CLI and Expo Go should be signed in to the same Expo account.

Run `npm run typecheck` for TypeScript verification, `npm run test:database` to verify migrations, CRUD, filtering, balances, statistics, and budgets, and `npm run test:i18n` to check translation coverage. `npx expo export --platform ios` verifies the iOS JavaScript bundle. iOS behavior should be checked on an iPhone before release. Restart Metro after installing new native modules.

The Home chatbot can prepare income, expense, and savings drafts from local text rules. Run `npm run test:chat` to check phrase and receipt parsing. Receipt scanning uses native on-device OCR, so it needs a new development or release build after `npm install`; Expo Go does not include this OCR module. The install script bundles the Android text model with the app. The OCR result always becomes an editable draft before any transaction is saved. In Expo Go, the photo remains attached and the assistant opens an editable manual draft.

To test automatic receipt scanning on an iPhone, install the `development` EAS build configured in `eas.json`, then start Metro with `npm run start:dev`. The build contains `expo-text-extractor` and `expo-dev-client`; it replaces Expo Go for this project. Building an iPhone app locally requires macOS and Xcode. EAS can build it remotely, but uploads the project source to Expo's build service and requires iOS signing credentials for a physical device.

## iPhone acceptance checks

1. Add a wallet and an expense and income transaction. Confirm Home, Wallets, Activity, and Stats agree on the amounts.
2. Create a budget for the expense category. Confirm its usage in Budgets and Home, then edit and delete it.
3. Edit and delete a transaction; confirm balances, statistics, and budget usage refresh.
4. Try light and dark appearance and browse months around a year boundary.
