# Working on the app from any computer

This file is for anyone who continues work on this project: the owner on a new computer, another developer, or a new Claude Code chat. Everything needed is in this GitHub repo, except passwords and keys (see "Secrets").

Claude Code's memory and chat history stay on the computer they were made on. Anything a later chat must know goes in this file or in `CLAUDE.md`, and gets pushed to GitHub.

## What is in this repo

- `/` (root): the server and the web admin (Next.js). Live at https://app.pakogsend.dk.
- `mobile/`: the shop tablet app for Android, iPhone and iPad (Expo).
- `CLAUDE.md`: the permanent rules for the app. Read them before any change.
- `KIOSK_SETUP.md`: setting up a shop tablet (kiosk lock, printer).
- `docs/IOS_APP_STORE.md`: the iPhone/iPad version and the App Store.

## Accounts

| Service | Account | Used for |
| --- | --- | --- |
| GitHub | `chrjensen55-hub`, repo `chrjensen55-hub/shipmondo`, branch `master` | The code, and the app versions the tablets download |
| Vercel | Team `shipmondo`, project `shipmondo` | Runs the server. Deploys by itself when `master` changes |
| Expo | Organization `pakogsend` (owner login `shipmondo`; the login `shipmondoforshop` is Admin since 26 Nov 2026), project `pak-and-send` | Keeps the app's signing key. New app versions are built on GitHub with it |
| Shipmondo | Sandbox account for tests; each shop's live account is entered on its tablets | Prices, bookings and labels |
| Upstash Redis | Database `shipmondo-message-center`, made 19 Nov 2026 through Vercel (project `shipmondo` → Storage). Free plan, Frankfurt, automatic upgrade to a paid plan switched off | Database of the Message Center (messages, online status, parcel numbers) |
| Mailbox (SMTP) | `info@pakogsend.dk` at DanDomain, outgoing server `asmtp.dandomain.dk`, port 587 | Sends the Message Center e-mails |
| Apple Developer | Not set up yet | iPhone/iPad, see `docs/IOS_APP_STORE.md` |

Always build the app with the Expo organization `pakogsend`, project `pak-and-send`. Its Android signing key is stored at Expo, and a kiosk tablet only accepts updates signed with that same key. A build from another Expo account or project can't update the tablets. The login `shipmondoforshop` also has an empty project of its own (`shipmondoforshop`, in the organization `shipmondoforshops-team`). That is not the app: never build there, and don't connect the GitHub repo to it.

## Start on a new computer

1. Install Git, Node.js (LTS; the project was last built with Node 24), the GitHub CLI (`gh`), and VS Code with the Claude Code extension.
2. Get the code and its packages:
   ```bash
   git clone https://github.com/chrjensen55-hub/shipmondo.git
   cd shipmondo
   npm install
   cd mobile
   npm install
   ```
3. Log in:
   - GitHub: `gh auth login` as `chrjensen55-hub`, or with your own account (see "Another person"). Needed to push changes and publish app versions.
   - Git: set your name and email, `git config user.name "chrjensen55-hub"` and `git config user.email "318182071+chrjensen55-hub@users.noreply.github.com"` (or your own).
   - Expo: `npx eas-cli login` as `shipmondo`. Only needed to look at the Expo project or to build on Expo's own servers. The normal build runs on GitHub and needs no Expo login on the computer.
   - Vercel: no login needed for normal work.
4. In the root folder, copy `.env.example` to `.env` and fill it in:
   - `SHIPMONDO_API_USERNAME`, `SHIPMONDO_API_KEY`: the Shipmondo **sandbox** API user and key (sandbox → Settings → API access). `SHIPMONDO_API_BASE_URL=https://sandbox.shipmondo.com/api/public/v3`, `SHIPMONDO_MOCK_MODE=false`. Without sandbox keys, keep `SHIPMONDO_MOCK_MODE=true`.
   - `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `AUTH_SECRET`: any values you choose, for logging in to `/admin` on your own computer. `AUTH_SECRET` is a long random text.
   - `DATABASE_URL`: not used yet, leave it empty.
5. Open the folder in VS Code, start a new Claude Code chat and say what you want. Claude reads `CLAUDE.md` and this file by itself.

No computer at hand? Claude Code on the web (claude.ai/code) can also open this GitHub repo. That's fine for code changes. Build new app versions from a computer with the Expo login.

## Every time you start and finish

- Before you change anything: `git pull`. Another computer or person may have pushed changes.
- When you are done: commit and push to `master`. Then the next computer starts from the latest version.

## Another person

- GitHub: repo → Settings → Collaborators → Add people, with write access. Needed to push changes and publish app versions.
- Expo: expo.dev → organization `pakogsend` → Members → Invite. Only needed to look at the Expo project or its signing key. The owner does this in the browser: Expo asks for the password again for it and refuses it from the command line.
- Vercel: team `shipmondo` → Members. Needed to change server settings or read server logs, and if Vercel blocks deploys from their commits.
- Any Claude Code account works. The code, rules and guides all come from GitHub.

## Secrets (never in GitHub)

- `.env`: sandbox keys and a local admin login, for tests on your own computer only.
- Each shop's live Shipmondo keys and its Danadresse key are entered on the tablet (Admin → Settings) and sent to the server with each request.
- The server's own settings (admin login and so on) are in Vercel → project `shipmondo` → Settings → Environment Variables. The Shipmondo values there are marked Sensitive and can't be read back.
- Message Center database: Vercel adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` to the project when the Upstash Redis database is connected (Storage → Create Database → Upstash for Redis → Connect Project). Redeploy after connecting. This was done on 19 Nov 2026 for Production only, with `vercel integration add upstash/upstash-kv --plan free -m primaryRegion=fra1 -m autoUpgrade=false -e production` (Upstash's terms have to be accepted once in the browser; the command gives the link).
- Message Center e-mail: `SMTP_HOST`, `SMTP_PORT` (587), `SMTP_USER` and `SMTP_PASS` in Vercel are the outgoing-mail settings of the mailbox the e-mails are sent from. `MAIL_FROM` (optional) changes the sender name, for example `Pak & Send <info@pakogsend.dk>`. In Production they are set to DanDomain's server `asmtp.dandomain.dk` (from DanDomain's help pages), port 587, user `info@pakogsend.dk`. `SMTP_PASS` is the mailbox password: only the owner types it, straight into Vercel as a Secret. If the mailbox password is changed at DanDomain, change `SMTP_PASS` too and redeploy.
- A changed setting in Vercel only counts after a new deploy: `vercel redeploy <newest production address> --target production`, or push a commit.
- The Android signing key and the iOS certificates are stored at Expo. For an extra backup, download the Android keystore once with `npx eas-cli credentials --platform android` and keep it in a password manager.
- `EXPO_TOKEN` (GitHub → the repo → Settings → Secrets and variables → Actions): an Expo access token that lets the GitHub build read the signing key. It was made on 26 Nov 2026 under the login `shipmondo`, is named "GitHub Actions: build Android app", and is limited to the organization `pakogsend` with the rights View and Publish. To replace it: expo.dev → Settings → Access tokens → create a new one, save it in the GitHub secret, then delete the old one.
- The App Store Connect key (`.p8` file) is kept outside the repo, see `docs/IOS_APP_STORE.md`.
- The `apk/` folder (the old Google Play web-app package `dk.pakogsend.app.twa` and its signing key) exists only on the original Windows PC. If that app is on Google Play, back the folder up somewhere safe.
- Keep passwords and keys in a password manager, not in code, commits or chat messages.

## How a change goes live

**Server or web admin** (`src/`, `public/`):
1. Commit and push to `master`.
2. Vercel deploys https://app.pakogsend.dk within a few minutes. The commit gets a green tick on GitHub when it's live.
3. The tablets use the new server right away. No new app version is needed.

**Tablet app** (`mobile/`): needs a new app version.
1. If the change also needs the server, push that first and wait until it's live.
2. Raise `expo.version` in `mobile/app.json`, for example `1.11.1` → `1.12.0`, then commit and push. The version and the release tag must match.
3. Build and publish on GitHub: `gh workflow run build-android.yml -f publish=true -f notes="<what changed>"`, or GitHub → Actions → "Build Android app" → Run workflow. It takes about 30 minutes; `gh run watch` shows when it is done. It publishes the release `mobile-vX.Y.Z` with the APK by itself.
4. Check that the run is green. It stops without publishing when the APK is signed with another key, or has a lower build number, than the newest published version.
5. Delete the oldest release so exactly 5 are left (rule 1 in `CLAUDE.md`): `gh release delete mobile-vX.Y.Z --cleanup-tag --yes`.
6. On each tablet, open the download page https://app.pakogsend.dk/admin/settings/app (staff login) and install the Latest Version.

The build runs on GitHub's machines (`.github/workflows/build-android.yml`, `eas build --local`), not on Expo's build servers. It uses none of Expo's monthly builds and doesn't wait in Expo's queue; the signing key is still read from the Expo project. With `publish=false` it only builds, and the APK can be downloaded from the run's page for 14 days. The repo is public, so the build log is public too: the token is hidden in it and the key's passwords are not printed (checked on the first run, 26 Nov 2026). Keep it that way when the workflow is changed.

Building on Expo's servers still works as a reserve: `cd mobile`, `npx eas-cli build --platform android --profile preview --non-interactive`, download the APK, name it `pak-and-send-native.apk`, and publish it with `gh release create mobile-vX.Y.Z pak-and-send-native.apk --title "Pak & Send — Native Android App vX.Y.Z" --notes "<what changed>"`. Each such build counts against Expo's free builds for the month.

iPhone and iPad get new versions through TestFlight or the App Store instead, see `docs/IOS_APP_STORE.md`.

## Checks before a release

- Root: `npm run lint`, `npm test`, `npm run build`.
- App: in `mobile/`, `npx tsc --noEmit` and `npx expo lint`.
- The testing checklist at the end of `CLAUDE.md`.
- Test bookings only with the Shipmondo sandbox, never with a shop's live account.

## Good to know

- The GitHub repo is public: anyone can read the code, only collaborators can change it. It contains no passwords. The download page reads the releases without a login, so making the repo private would break tablet updates until the page gets a GitHub token.
- The owner chose the delivery options per carrier: PostNord and GLS have Service point, Home and Business; Bring and dao have Service point and Home. From app version 1.15.0 each location can turn single options off per carrier on its tablet (rule 1a in `CLAUDE.md`); it cannot turn on one the carrier does not have. Giving Bring or dao a Business option would take a Shipmondo product for it in `PRODUCTS_BY_DELIVERY` (and the tables named below), checked in the sandbox first. Business uses the Home price (the owner said so again on 22 Dec 2026, "for now", although the 2027 sheet has business prices of its own). From app version 1.14.0 no carrier is sold with a pickup point outside Denmark. The Shipmondo product for each option is in `src/lib/shipmondo/quotes.ts` (`PRODUCTS_BY_DELIVERY`). The options the app shows are in `mobile/src/lib/carriers.ts` (`DELIVERY_OPTIONS`), the server's price check has the same table in `src/lib/priceCheck.ts` (`CARRIER_DELIVERY_CHOICES`), and the web wizard has `src/components/customer/send-wizard.tsx` (`BUSINESS_CARRIERS`). Change them together.
- The country names in Danish and the phone country codes exist twice, once for the tablet app (`mobile/src/lib/countryNames.ts`, `mobile/src/lib/dialCodes.ts`) and once for the web (`src/lib/i18n.ts`, `src/lib/dialCodes.ts`). Change both together.
- Looking at the tablet app's screens without a tablet (for design work): `npx expo export --platform web` in `mobile/` renders the same screens in a browser. It needs `react-native-web` installed without saving it (`npm install --no-save react-native-web@~0.21.0`), and temporary stand-ins for `expo-secure-store` and `react-native-ble-plx` in `metro.config.js` (`resolver.resolveRequest`), because those two have no browser version. Answer the app's calls to `https://app.pakogsend.dk` with sample data in the browser test tool, so nothing is booked. In the browser, pictures ignore their size classes and flags show as letters; on a tablet both are right. Undo all of it before committing.
- The browser test above also works for checking taps: add a small script to the exported `index.html` that replaces `fetch` for `https://app.pakogsend.dk` with sample answers, then click a button several times in a row from the browser test tool and count the page changes and the calls. Version 1.11.0 (step changes without the freeze, rule 9 in `CLAUDE.md`) was checked this way. How fast a real tablet feels can only be judged on a tablet.
- Message Center on your own computer: without the `KV_REST_API_*` settings the local site keeps its data in memory (gone when the site restarts), so it can be tried without any account. Fill it by calling `/api/center/heartbeat` and `/api/center/send` while signed in. E-mail stays off without the `SMTP_*` settings.
- On this Windows PC, `vercel env add` never finishes when it is run from Git Bash (the setting is saved, the command just hangs). Run it from PowerShell with `--value`, for example `vercel env add SMTP_PORT production --value 587 --no-sensitive`.
- All tablets and the website share one staff login, so anyone who has it can open the website's admin, including the Message Center. A separate owner login would have to be built if that matters.
- Expo's free plan allows 30 builds per calendar month (Android and iPhone together), and the count starts again on the 1st at 00:00 UTC. `npx eas-cli account:usage pakogsend --non-interactive` shows how many are used and when the period ends. All 30 were used on 19 Nov 2026 (version 1.11.0). The free plan can't buy single extra builds; the only way past the limit at Expo is the Starter plan ($19 a month). That is why the app is built on GitHub since version 1.11.1 (26 Nov 2026), which uses none of Expo's builds. The limit only matters for builds started on Expo's servers: don't start ones that aren't needed, and cancel a queued build that is replaced by a newer one (`npx eas-cli build:cancel <id>`). A second Expo account doesn't help: its builds get another signing key.
- A fix on the server (`src/`) reaches every tablet as soon as Vercel has deployed it, also tablets with an old app version. Put a fix there first when it can be made there.
- When a shop says the app refused something: `vercel logs --environment production --status-code 400 --since 7d --json` lists the refused requests, and each one's log line names the field, the location and the app version (see rule 10 in `CLAUDE.md`). Before 26 Nov 2026 the server answered "Please check the shipment details." for every such case and logged nothing, which is why the step-5 problem of November 2026 took log timing to trace: 8 incidents in 6 days, all parcels inside Denmark, each with 4 to 10 refused tries in a row.
- Own agreement or Shipmondo's agreement (rule 1a in `CLAUDE.md`): Shipmondo books each shipment on one of the two, chosen by `own_agreement` in `POST /shipments`. The app sends the location's choice for the chosen carrier as `ownAgreement`; the rules for requests without it are in `src/lib/agreements.ts`. Facts checked against Shipmondo's specification (https://app.shipmondo.com/api/public/v3/specification.json) and the sandbox on 2 Dec 2026:
  - On a booked shipment, `customer_number` is empty when it went on Shipmondo's agreement. That is how to see afterwards which agreement a parcel used.
  - `POST /shipments/quote` prices a complete booking request and checks the agreement like a booking, without booking anything. `/api/agreements` uses it. Asking for an own agreement the account does not have answers "Own agreement Customer number has not been found…", the same words a booking gets.
  - `POST /quotes/list` only knows Shipmondo's agreement. In `GET /products`, `available` means bookable on either agreement and `own_agreement_available` on an own one. Whether a product is on Shipmondo's agreement is only in the carrier setup file (`GET /setups/carriers`), which is about 50 MB per account, so the server never reads it.
  - dao: the drop-off products `DAO_STH` and `DAO_STS` (handed in at a dao shop) can be booked on both agreements. The pickup products `DAO_H` and `DAO_P` exist only on an own agreement and are not used.
  - The sandbox account has its own agreement with all four carriers, so "no own agreement" cannot be tried there. That case is covered by `src/lib/agreementRoutes.test.ts`, with Shipmondo's real answer from Borups Allé.
  - In the server log, `no own agreement, booked on Shipmondo's agreement instead` marks a parcel that was moved, with carrier, location and app version (`vercel logs --environment production --since 7d --json`).
- The shared price list (rules 1b and 1c in `CLAUDE.md`), facts behind version 1.14.0 (22 Dec 2026):
  - The owner's workbook "Pak og Send prislister PostNord 2027" has five sheets. Only "Pak & Send Prisliste" is used (the owner's words). It is the "x2" list: PostNord's base price × 2, plus 25 % VAT for Denmark and the EU, or plus a fixed customs fee of 125 kr per parcel outside the EU. The sheet says energy, handling and import costs are not included.
  - What the owner decided on 22 Dec 2026, in this order: this sheet is the price list for every shop and carrier, from the moment the version is installed; then, after seeing the first pictures: no øre; no pickup point outside Denmark; business at the home price; Denmark first in the country list; and each location must still be able to change every price on its tablet, with this list as the standard. Two of these undid earlier answers of the same day (prices fixed for all shops, a price of its own for business), so read rule 1b, not the commit history, for what holds.
  - A location's own prices are kept as changes to the standard list (`priceChanges`: cell → whole kroner), not as a copy of the list. So a new standard list on the server still reaches every price a location has not changed, and a location's own prices survive it. The location screen reads the standard list from `GET /api/price-list` each time it opens (it needs the internet for that; without it the card says so and the own prices stay in use). A cell that a later sheet no longer has is simply ignored by the server.
  - `scripts/price-list-from-sheet.py` reads a workbook and writes the price groups for `src/lib/priceList.ts`. Use it for the next sheet instead of typing prices, then update the sample rows in `src/lib/priceList.test.ts` from the sheet and run the tests. A new sheet only needs a push of the server (`src/`): no new app version, as long as the weight classes stay the same.
  - No øre: of the 446 prices in the rows the app uses, 125 end in 50 øre on the sheet (82,50, 202,50…). The owner wants whole kroner, with 50 øre going up (22 Dec 2026). `src/lib/priceList.ts` keeps the sheet's figures and `sharedPriceFor` rounds them, so the price check, the review step and the booking all get the whole number. The app can still write a price with øre (`formatPrice`), but no price-list price has any.
  - How the sheet's rows are used: "Service Point" is the pickup point (Denmark only), "Home" is home and business. The "Business" rows and the pickup point rows of other countries are in the file but not used (two switches at the top of the lookup turn them on). The "Parcel Locker" rows cost the same as the Service Point rows and never go to a higher weight, and the return rows are not sold in the app, so both are left out.
  - Faroe Islands and Greenland: the sheet has "Fly" rows (by air) and "Economy" rows (by ship). The app books PostNord's Home and Parcel products, which go by air; Shipmondo lists "Home Economy" and "Parcel Economy" as other products. So the Fly rows are used (Greenland 1 kg home 695, not the ship price 445). Selling ship parcels would be a new delivery choice with its own products. The owner has been told (22 Dec 2026).
  - Northern Ireland is priced with Ireland on the sheet. The app only knows the country, United Kingdom, so Northern Ireland pays the United Kingdom price. Telling them apart would take the postal code (it starts with BT).
  - Every country not named on the sheet is "Øvrig verden". That includes Guernsey and Jersey, which were "Europe 2" on the 2026 list.
  - The heaviest parcel with a price differs by country: 35 kg in Denmark and the Nordic countries (pickup point in Denmark 20 kg), 31,5 kg in most of Europe, 20 kg to Cyprus, Malta and the "other Europe" countries, 20 kg to the rest of the world. Heavier parcels fall back to the carrier's price plus 30 % and the review step says "not on the price list".
  - The price check asks Shipmondo for the products of the destination country (`GET /products?country_code=`) and lists a carrier and delivery choice only when `pickProductForCarrier` finds a product for it. That is one call to Shipmondo per tap on Calculate. With `SHIPMONDO_MOCK_MODE=true` every carrier is listed.
  - A tablet on a version before 1.14.0 is untouched by all of this: it sends its own lists and is priced from them. So is the website's own wizard (`/send`), which still charges the old default lists: move it to the shared list (`priceList: 'shared'` in its requests, and the weight classes of the shared list on its parcel step) if the website is to charge the same prices.
  - "DKK" missing on a tablet (version 1.14.0, reported by the owner on 22 Dec 2026 with a screenshot of a 1600 × 2560 tablet that uses its maker's own font, not Roboto): the prices of the price check showed "83" and "113" with an empty space where "DKK" belongs, and "DKK" on some prices only. The price was one text ("83 DKK", bold, text-xl) at the right end of a row, exactly as wide as its words. Measured in the screenshot, the text's box was as wide as the whole text and one line high, so Android had measured it as one line and then drew it with a line break before the last word; the second line is outside the box. Why that tablet breaks the line is not known (not reproduced: no such tablet at hand, and the browser stand-in cannot show it). Likely causes are a bold font that is drawn a little wider than it is measured, or a box that loses part of a pixel when it is placed after a flexible neighbour. Version 1.14.1 does not depend on the cause: `PriceText` gives the text a box about 45 % wider than its words (0.8 of the text size per character, more with a larger text size on the device), right-aligned, joins number and currency with a space that cannot break, and is one line, so text that did not fit would end in "…" and not vanish. Centred texts on the same tablet (the weight tiles, the buttons) were complete in the owner's screenshots; the texts that failed stood at the right end of a row. If words go missing elsewhere on a tablet, look for a text that is exactly as wide as its words at the right end of a row, and give it room.
  - The price check has been two pages since version 1.14.1 (question `mobile/app/send/price.tsx`, answer `mobile/app/send/prices.tsx`), because the owner wanted the prices on the next step, the way back to another parcel size, and a Calculate button nobody mistakes for Continue. The answer page gets the question as page parameters (`country`, `weight`) and asks the server itself, so the tap on Calculate price changes the page at once. The question page stays open behind it, which is why its choices are still there after Back.
  - Percent per carrier and delivery choices per carrier (version 1.15.0, the owner's request of 22 Dec 2026, afternoon). His words: PostNord's price is the base price; DAO, GLS and Bring are to cost 10 percent more, with a field per carrier where the percent can be changed, and 0 meaning the same price as PostNord; and under each carrier switches for service point, home and business, starting as they are now. This replaced his answer of the same morning that every carrier costs the same.
    - Decided while building, and told to the owner: the percent is per location, like everything on that screen; it starts at 10 when a tablet gets version 1.15.0, not before (a tablet on 1.14 sends no percents and keeps charging every carrier the same); it is added to a location's own price too; whole percents from 0 to 500, so a carrier cannot be made cheaper than PostNord; the rounding is to whole kroner from the whole-krone PostNord price (83 + 10 % = 91,30 → 91), so the shop can check a price with a calculator.
    - The standard 10 % is in the app, not on the server, unlike the standard prices: the percent field then simply holds a number, and the screen needs no answer from the server to show it. Changing the standard for every shop therefore takes a new app version, or each shop types the new number.
    - Bring and DAO have no business delivery, so "three switches for each carrier" shows their Business switch greyed out.
    - A quote says which percent was added (`metadata.priceList.percent`), for looking at a price afterwards.
  - The character on the first page is drawn with `react-native-svg` and moved with React Native's own `Animated` (one looping value, native driver). `react-native-reanimated` is not used for it. It could only be looked at in a browser stand-in here, with the clock stopped at chosen moments. On a tablet, check checklist item 22 before telling the shops to install.
- Prices abroad (rule 1a in `CLAUDE.md` until 22 Dec 2026, now only for tablets on a version before 1.14.0), facts behind version 1.13.0 (15 Dec 2026):
  - The owner's sheet "POSTPAKKER UDLAND - 2026 - Lyngby" is the start for every location. The list in the code before that was titled "FRB" and differed in three prices, all in the 5 kg class: Europe 1 311, Europe 2 356 and Norway/Switzerland/Liechtenstein 556, where the new sheet has 389, 425 and 625. A location that should have other prices changes them on its own tablet (Admin → Settings → Location → Prices → Abroad).
  - A tablet with an app version before 1.13.0 sends no abroad list. The server then uses its default list (`src/lib/carrierRates.ts`), so those tablets also charge the sheet's prices as soon as the server is live.
  - The Europe 1 countries are the ones named under the sheet of 15 Dec 2026 (it added Monaco). That sheet names no Europe 2 countries, so the Europe 2 list is the one that was already in the code. Every country not named in a zone is "rest of world".
  - The weight class follows the chargeable weight: the larger of the weight and length × width × height / 5000. Several parcels in one shipment are priced as one parcel of their total weight. Both were so before 1.13.0 and were not changed. The price sheets are per parcel, so ask the owner before relying on the second one.
  - A parcel abroad over 20 kg is not on the sheet. It is still priced from Shipmondo's price plus 30 % (or, without a Shipmondo price, from the rough per-kilo figure in `src/lib/shipmondo/quotes.ts`), and the review step says "not on the price list".
  - Guernsey and Jersey have no phone code of their own in the app (they use the United Kingdom's +44, and a second country with +44 would be read back in place of the United Kingdom).
- Running the tests without the project's packages (for example in a cloud workspace that cannot install them): `bun test` runs the vitest files one file at a time, with small stand-ins for `zod` (its v4 build), `server-only`, `next/server`, `next/headers` and `nodemailer` in a `node_modules` folder above the repo, and `vi.stubEnv`/`vi.stubGlobal` added in a preload file. It is a stand-in for `npm test`, not a replacement: `npm run lint`, `npm run build`, `npx tsc --noEmit` and `npx expo lint` still have to run on a computer with the packages before a release.
- City from postal code: since 5 Oct 2026 each tablet sends its own Danadresse key (Admin → Settings), and a postal code list bundled with the server is the backup. The server doesn't use a `DANADRESSE_API_KEY` any more, although rule 2 in `CLAUDE.md` still mentions it.
