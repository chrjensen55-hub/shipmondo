@AGENTS.md

Accounts, secrets, setup on a new computer, deploying and publishing app versions: @docs/DEVELOPMENT.md

# Permanent App Development Rules

These are standing project rules. Read them before any change, and treat them as unchanged unless the user explicitly changes them. Do not remove working functionality unless a rule below requires it.

## 1. Download page keeps only the 5 latest versions

- Always keep exactly the 5 most recent versions downloadable. Older versions are deleted.
- The newest version is labelled **Latest Version**.
- After publishing a new version, delete GitHub releases beyond the 5 latest (`gh release delete`) so the count never exceeds 5.
- Releases are published as separate GitHub releases (`mobile-vX.Y.Z`), each with its own APK asset. The download page lists whichever of them still exist.

## 1a. Locations, carriers and agreements

- The Admin > Settings screen has a "Location" section at the top, listing every shop location (Courier Copenhagen, Pak og Send Lyngby, Pak og Send Borups Allé, Location 4–10).
- Choosing a location makes it the active location for that tablet and opens its carriers, agreements and prices for editing.
- Customers on a tablet only ever see that tablet's active location's prices and enabled carriers.
- Carriers can be turned on/off per location; an off carrier never appears in carrier selection or in the price check.
- Own agreement: each carrier has a switch per location. On books that carrier's parcels on the shop's own agreement with the carrier, as it is set up in the shop's Shipmondo account. Off books them on Shipmondo's agreement, which is the default. The choice is saved on the tablet and used for every booking.
- Delivery choices (owner's rule of 22 Dec 2026, from version 1.15.0): under each carrier on the location screen are three switches, pickup point, home delivery and business. A location starts with every choice the carrier has turned on, which is what every location offered before: PostNord and GLS all three, Bring and DAO pickup point and home. Bring and DAO have no business delivery (the server has no Shipmondo product for it), so their Business switch is shown, off, and cannot be turned on. A choice that is off is not on the delivery step and not in the price check. A carrier with every choice off is not shown to customers at all, like a carrier that is turned off, and the location screen says so in red. The rules are in `mobile/src/lib/locationRules.ts` (`deliveries`, `deliveriesFor`, `carrierOffered`); every page that lists carriers or delivery choices asks them, never `location.carriers` or `DELIVERY_OPTIONS` directly.
- A location without its own agreement with a carrier must always be able to book that carrier on Shipmondo's agreement. (Pak og Send Borups Allé could not book dao until 2 Dec 2026, because the server asked for an own agreement on every account.)
- The first time a location is opened, the switches nobody has set yet are filled in from what Shipmondo reports for the tablet's account (`/api/agreements`) and saved, so a location with its own agreements keeps booking on them. A switch that was set by hand is never changed by the app.
- A tablet that has made no choice (an app version before 1.12.0, or a location that was never opened) books as before: on the own agreement where Shipmondo lists one, and on Shipmondo's agreement when the account turns out to have none (`src/lib/agreements.ts`).
- Nothing on the location screen is lost without a word: changes wait for Save, the line above Save says what is not saved yet, and leaving with unsaved changes asks first.
- Location data lives on-device (`mobile/src/lib/locations.ts`, the rules in `mobile/src/lib/locationRules.ts`, `location-context.tsx`). The chosen carrier's agreement choice and the location's own prices are sent to the server with each quote/booking request, so the price and the booking match what the tablet shows.
- Every country can be chosen on the address steps and in the price check. Greenland and the Faroe Islands were missing from the country list until 15 Dec 2026, which is why they could not be booked.

## 1b. Prices: one standard price list, and each location's own prices

Owner's rules of 22 Dec 2026. Until then (app versions up to 1.13.0) each location had complete price lists of its own, typed on the tablet, with one list for all carriers or a list per carrier.

- The standard price list is "Pak & Send Prisliste" (the sheet with that name in the owner's workbook "Pak og Send prislister PostNord 2027", prices from 1 January 2027). Every location starts with it, from the moment app version 1.14.0 is installed on a tablet.
- The standard price list lives on the server only (`src/lib/priceList.ts`). The app holds no standard prices. A new price list from the owner is put into that file; the tablets then show and charge the new standard prices without a new app version. `src/lib/priceList.test.ts` checks the file against figures typed from the sheet.
- Each location can change any price of the list on its tablet: Admin → Settings → Location → Prices. These are PostNord's prices at that location. Denmark has two columns (pickup point, home and business); every country group abroad has one (home and business). A field shows the standard price in grey; a number typed into it is that location's own price; an empty field uses the standard price. "Use the standard prices" takes all own prices away again. Changes wait for Save like everything else on that screen.
- Only the prices a location has changed are kept on the tablet (`priceChanges` in `mobile/src/lib/locationRules.ts`, by cell: country group, column and weight class, for example `denmark|home|2`). They are sent with every price check, price and booking request, and the server uses them instead of the standard price (`sharedPriceFor`). A price the location has not changed follows the standard list, also when that list is changed later.
- The price list is PostNord's price: PostNord is the base. Every other carrier costs the PostNord price plus a percent, which each location sets under the carrier on the location screen (owner's rule of 22 Dec 2026, from version 1.15.0; in 1.14 every carrier cost the same). DAO, Bring and GLS start at 10 %. 0 means the same price as PostNord. PostNord has no percent. The percent is added to a location's own price too, and the result is whole kroner with 50 øre going up: 113 + 10 % = 124,30, so 124; 83 + 10 % = 91.
- The standard percents are in the app (`DEFAULT_CARRIER_PERCENT` in `mobile/src/lib/locationRules.ts`). The tablet sends its percents with every price check, price and booking request (`carrierPercent`), and the server adds them (`withCarrierPercent` in `src/lib/priceList.ts`). A request without `carrierPercent` comes from app version 1.14 and is priced as it was then, the same for every carrier: do not remove that. There are no price lists per carrier (there were in 1.12.0 and 1.13.0).
- Business costs the same as home delivery, "for now" (`BUSINESS_COSTS_AS_HOME` in `src/lib/priceList.ts`). The sheet has business prices of its own; they are kept in the file, unused.
- Outside Denmark no carrier is sold with a pickup point, "for now" (`PICKUP_POINT_ONLY_IN_DENMARK`). The price check shows only home delivery and business for another country. In the ordinary flow, where the delivery is chosen before the country, the recipient step says so and offers "Skift til levering til døren" (or "Skift til Erhverv" when the location does not sell that carrier with home delivery; when it sells it with a pickup point only, the step says to go back and choose another carrier); the server gives no price for a pickup point abroad. The sheet's pickup point prices for other countries are kept in the file, unused.
- No price has øre (owner: "we don't want decimal price"). The customer pays whole kroner, and a sheet price that ends in 50 øre goes up: 202,50 becomes 203, 82,50 becomes 83. A location's own prices are whole kroner too. Nothing else is added to a price-list price. The rounding is done on the server where the price is read; the file itself keeps the sheet's figures, so it can be compared with the sheet.
- The price follows the recipient's country. In the ordinary flow it is worked out after the country is chosen on the recipient step and first shown on the review step, with the delivery choice and the weight class under it ("Levering til døren · op til 5 kg").
- A parcel the price list has no price for (heavier than the list goes for that country, or sent from another country than Denmark) is priced from the carrier's own price plus the markup, as before. The review step then says that the price is not on the price list.
- The app asks for the price list with `priceList: 'shared'` in every price and booking request (`mobile/src/lib/payload.ts`). A request without it comes from an app version before 1.14.0 or from the website's own wizard and is priced as before, from the location lists that request carries or the old defaults in `src/lib/carrierRates.ts`. Do not remove that: tablets that have not been updated yet depend on it. The old default abroad list still exists twice for the same reason (`mobile/src/lib/abroadRates.ts` and `src/lib/carrierRates.ts`, kept equal by `src/lib/abroadRates.test.ts`); leave both as they are. The price lists a location typed in versions before 1.14.0 stay saved on the tablet, untouched, but are not shown or used by 1.14.0.
- The weight classes the customer chooses between are in the app (`mobile/src/lib/carrierRates.ts`): 0,5, 1, 2, 5, 10, 15, 20, 25, 30 kg and then 35 kg (Denmark, the Nordic countries, the Faroe Islands, Greenland, Iceland) or 31,5 kg (every other country). The sheet's 0,25 kg and 3 kg columns cost the same as 0,5 kg and 5 kg in every row, so they are not shown, and a location's own price covers both columns. `src/lib/priceList.test.ts` fails when a new sheet makes that untrue, or changes the heaviest classes.
- The box suggested for a weight class must not weigh more by volume (length × width × height / 5000) than the class, or the parcel is charged in the next class up. (The 2 kg class had the 3 kg box until 15 Dec 2026 and cost the 5 kg price.) The box table exists twice, `mobile/src/lib/carrierRates.ts` and `src/lib/carrierRates.ts`: change both together.

## 1c. Price check on the first page

- Under the carriers on the first page is a card as wide as the carriers and as high as one carrier box, with the calculator character at the left and "Beregn prisen, før du sender" with the button "Beregn pris" at the right. The whole card opens the price check.
- The character waves once and walks a few steps to the right and back every 10 seconds, and only while the first page is on screen. It is driven by one native animation (`mobile/src/components/PriceMascot.tsx`): nothing may run in JavaScript while it moves, so it can never slow down a tap (rule 9). The movement of the Calculate price button is made the same way.
- The price check is two pages (owner's rule of 22 Dec 2026; in version 1.14.0 it was one page with the prices under the button):
  1. The question, `mobile/app/send/price.tsx`: the customer chooses the country and the weight. The weight is chosen on the same tiles as on the parcel step, with the parcel, the weight and the largest box of each weight class (`mobile/src/components/WeightTiles.tsx`, used by both pages: change it once).
  2. The answer, `mobile/app/send/prices.tsx`: the price of every carrier this location offers, for each delivery choice the location sells it with (rule 1a), under a box that says what was asked (country, weight, largest box). PostNord shows the price list's price, the other carriers that price plus their percent (rule 1b).
- The only way forward from the question is **Calculate price**. It stands where Continue stands on other pages, is orange instead of blue (the `accent` button), has a calculator in front of its label, and moves gently once a weight is chosen (`mobile/src/components/Pulse.tsx`), so no customer looks for a Continue. There is no Continue on that page. Tapping it opens the answer page at once; the answer page shows "Calculating…" until the server has answered.
- Back on the answer page, and the Change button in its box, return to the question with the country and the weight still chosen, to try another parcel size.
- Tapping a price and Continue goes straight to the sender step. Carrier, delivery and parcel are then chosen (one parcel of the chosen weight class in its suggested box), so those three steps are skipped, and the recipient step opens with the chosen country and its phone code.
- The prices come from `/api/price-check`, which reads the same price list as `/api/quotes` and gets the location's own prices the same way. The price in the price check is therefore the price on the review step. Never work out a price in the app.
- Outside Denmark the list has no pickup point (rule 1b).
- A carrier and delivery choice is only listed when the carrier has a product for it to that country, by the same product rules as the price request (`getPriceCheck` in `src/lib/shipmondo/quotes.ts`), so a listed choice is not refused two steps later for lack of a product.
- An answer page belongs to one question. Another country or weight opens a new answer page, so a price for an earlier question is never shown.
- When nothing can be offered the answer page says why (rule 10): the price list has no price for that weight to that country, with the heaviest weight it does have a price for, or no carrier here delivers there. When the prices could not be fetched it says whether the connection or the server failed, with a Try again button.
- On a tablet lying on its side (window lower than `ROOMY_MIN_HEIGHT`) the carrier boxes take their lower phone height, so the card is on screen without scrolling.

## 2. Denmark → Denmark city from postal code

- When sender and receiver are both in Denmark, the postal code automatically fills in the city (e.g. 2730 → Herlev).
- Shipmondo's API has no postal-code-to-city endpoint (its `/pickup_points` only returns carrier service points), so the city comes from Danadresse (the official Danish address API that replaced DAWA on 1 Oct 2026). The key lives on the server as `DANADRESSE_API_KEY`, never in the app.
- Works for every valid Danish postal code and for every carrier. Do not hard-code example codes.
- While the lookup runs, show "Finding city…". An invalid code shows a plain-language message ("We could not find a Danish city for this postal code…"). Never show raw API errors.
- Must not break existing carriers, existing shipment creation, or international shipments.

## 2a. Address steps: country first, phone code follows the country

- On the sender and recipient steps the country is the first field. Name, address, e-mail and phone come after it.
- Denmark is the country a parcel starts with. The country list shows, in this order (owner's rule of 22 Dec 2026): Denmark, the Nordic countries (Sweden, Norway, Finland, Iceland, the Faroe Islands, Greenland), the large European countries (Germany, France, Spain, Italy, the Netherlands, Belgium, the United Kingdom, Poland, Austria, Switzerland), the USA and Canada, and after them every country in alphabetical order. The order is `POPULAR_COUNTRIES` in `mobile/src/lib/countryNames.ts` and, for the website, in `src/lib/i18n.ts`.
- Choosing a country sets the phone's country code to that country (United Kingdom → +44). Denmark (+45) is the default.
- The customer can still change the phone's country code by hand. It only changes by itself again when the country is changed again.
- This works the same in the tablet app (`mobile/src/components/AddressForm.tsx`) and in the web wizard (`AddressStep` in `src/components/customer/send-wizard.tsx`).

## 3. Final flow: Create → Print Label → Exit → New shipment

- Do not show **Done** before printing.
- After a shipment is created, show **Print Label** as the main action.
- While printing, show a loading state ("Preparing label…" / "Printing label…") and prevent duplicate taps.
- After printing succeeds, show "Label printed successfully" and replace the Print button with **Exit**.
- **Exit** clears the temporary shipment form, returns to the first page, and prepares for a new shipment. It must never delete the created shipment or the shipment history.

## 4. Refresh

- A **Refresh** action lives in the burger menu (Home, Refresh, Settings).
- Refresh restarts only the current active shipment workflow: clears the form and temporary state, then returns to the first page.
- If the user has entered shipment data, confirm first with "Refresh shipment?" and Cancel / Refresh. If there is no data, Refresh happens immediately.
- Refresh never deletes completed shipments, shipment history, previous app versions, or permanent settings.

## 5. One consistent UI

- All new functionality uses the new Tailwind design system. Do not bring back old components.
- Keep fonts, spacing, buttons, inputs, cards, radii, shadows, colours, loading states, error states, success states, and confirmation dialogs consistent across all screens.
- Button hierarchy: primary (main action, e.g. Continue, Create shipment, Print label), secondary (Back, Edit), neutral (Exit, Refresh), destructive (only for permanently deleting or cancelling something). One more, accent (orange with dark text), is only for Calculate price in the price check (rule 1c): do not use it for anything else. Every button needs default, pressed, disabled, and loading states, and must be easy to tap on a touchscreen.
- A price with its currency ("83 DKK") is always written with `PriceText` (`mobile/src/components/PriceText.tsx`), never as an ordinary text. In version 1.14.0 "DKK" was missing after the prices of the price check on a shop tablet: a text that is exactly as wide as its words can lose its last word on some Android tablets. The same goes for any short value at the right end of a line: give it the rest of the line (`flex-1 text-right`) instead of letting it be exactly as wide as its words.
- The step bar shows the active step clearly and marks completed steps.
- When Continue is disabled, one short line above the buttons says what is still needed (for example which fields are empty).
- Page content stays in one centered column (`CONTENT_MAX_WIDTH` in `mobile/src/lib/layout.ts`), and form fields sit two per row on tablets (`sm:` classes), so the same screens work on phones, tablets and large iPads.
- The web app (`src/app/globals.css`) uses the same colours as the tablet app (`mobile/tailwind.config.js`). Change both together.

## 6. Tailwind styling

- Tailwind is the styling system. The Android app uses NativeWind (Tailwind classes for React Native). The web app uses Tailwind v4.
- Shared components live in `src/components` (Button, TextField, StepProgress, WizardScreen, etc.) and are reused everywhere.
- Keep transitions short and subtle. Never make the app feel slower.
- Errors and success messages are plain language. Technical details go to logs only.

## 7. Kiosk mode and keyboard

- The tablet runs as a public kiosk. Kiosk Mode (Android Lock Task) is provided by the local Expo module `mobile/modules/kiosk`; setup is in `KIOSK_SETUP.md`. The exit code lives in one constant, `KIOSK_EXIT_CODE` in `mobile/src/lib/kiosk.tsx`.
- Every screen with text fields uses `KeyboardAwareScreen` so the focused field and the Back/Continue bar stay above the keyboard (edge-to-edge and immersive mode do not resize the window).
- Design reference: `docs/design-reference.png`. Tokens live in `mobile/tailwind.config.js` / `mobile/src/lib/theme.ts`.

## 8. Message Center

- Head office writes to the locations from the website (Admin → Message Center). Each location reads and answers in the tablet app's admin area (Messages tab). There is one thread per location.
- A message can carry one link. It is shown as a button in the app and in the e-mail, for example to download a new app version.
- "Also send as e-mail" sends the same message to the location's saved e-mail address. Every e-mail explains where to sign in, and an update message also explains how to install. Never put a password, the settings code or the kiosk exit code in a message template or an e-mail.
- Tablets report in every 3 minutes. A location counts as online when one of its tablets reported within the last 8 minutes.
- The statistics are numbers only: shipments, parcels and carrier per location and day. Never store customer names, addresses, e-mail addresses or phone numbers in the Message Center.
- Counting a booking must never be able to fail or slow down the booking itself.
- Without the database or the mailbox the pages say "not set up yet". They must not fail.
- Code: `src/lib/center/` and `src/app/api/center/` (server), `src/app/admin/messages/` (website), `mobile/src/lib/center.ts`, `mobile/src/lib/center-context.tsx` and `mobile/app/admin/messages.tsx` (app).

## 9. Every tap answers at once

- A button that opens another page shows a spinner the moment it is tapped, keeps its label, and ignores further taps until the page has changed. Use `useTapOnce` (`mobile/src/lib/useTapOnce.ts`). `WizardScreen` already does this for Back and Continue; the carrier logos and Exit use it too.
- One tap is one action: several quick taps must never open a page twice, go back two steps, ask for the price twice, create two shipments or print two labels.
- Steps that lie behind the current step are not redrawn while they are out of sight (`WizardScreen`), and only the page on screen makes room for the keyboard (`KeyboardAwareScreen`).
- Nothing slow may run when a page opens. Long lists are sorted once and kept: the country and phone-code lists come from `mobile/src/lib/pickerItems.ts`. Do not sort with `localeCompare` in the app; it is very slow on Android.
- Pictures are saved at about the size they are shown, never wider than about 1000 pixels.

## 10. A refusal always says why

- The app never shows "please check the details" without a reason. When Continue is greyed out, the line above it names the field. When the server cannot go on, the red box says which field is wrong, or that the server failed, or that there is no connection.
- The app checks the sender and recipient the same way the server does (`mobile/src/lib/addressRules.ts` and `src/lib/validation.ts`: e-mail shape, shortest lengths). Change both together; `src/lib/validation.test.ts` fails when they differ.
- Spaces typed before or after a value never count.
- Only what a request needs is sent (`mobile/src/lib/payload.ts`). A price request carries no customs lines, and a booking carries them only when the destination needs a customs declaration. Nothing left over from an earlier try may stop a parcel.
- Every refusal is written to the server log with the reason: field names, location and app version, never what the customer typed (`src/lib/refusals.ts`).
- PostNord's registered letter is no longer sold (removed 26 Nov 2026). The app does not show it, and the server refuses it from older app versions with a clear message.

## Testing checklist before every release

1. Denmark → Denmark postal code auto-fills the city for several valid codes (e.g. 2730, 2000, 2100, 2800, 8000, 9000). An invalid code shows the friendly message.
2. Create Shipment → Print Label → Exit → New shipment works, and Done is not shown before printing.
3. Refresh works from every stage and does not delete completed shipments.
4. Exit prepares the app for another shipment.
5. Layouts work on phone, tablet, and desktop.
6. Existing carriers and international shipments still work.
7. Exactly the 5 most recent app versions are listed on the download page — no more, no fewer.
8. Switching the active location changes the carriers and the prices customers see, on the first page, in the price check and on the review step. A location that has changed no price charges the standard prices.
9. Email and Phone fields stay visible above the keyboard with kiosk mode on and off; kiosk exit code works and blocks after 5 wrong tries.
10. On the recipient step, choosing another country (e.g. United Kingdom) changes the phone code to that country (+44), and the code can still be changed by hand afterwards.
11. A message sent from the website's Message Center shows in the app's Messages tab with its button; the unread count clears after it is opened; an answer from the app shows on the website.
12. A booking adds to that location's numbers in the Message Center, and the booking works the same when the Message Center database is unreachable.
13. On every step, tapping Back, Continue or a carrier logo several times quickly shows a spinner at once and moves exactly one step. The country lists are still in alphabetical order, in Danish and in English.
14. A wrong e-mail (for example "ingen" or "anna@gmail") on the sender or recipient step greys out Continue and the line above it says the e-mail is not valid. A space after an e-mail does not matter.
15. Start a parcel to a country outside the EU, open the customs step, go Back, change the country to Denmark and continue: the price comes and the parcel can be booked.
16. On the location screen, "Own agreement" off for a carrier books that carrier on Shipmondo's agreement, and on books it on the shop's own agreement. The switches are still as saved after the app is closed and opened again.
17. A carrier at a location without its own agreement can be booked: with the switch off, and also from a tablet that has not chosen (the server moves the parcel to Shipmondo's agreement).
18. A parcel shows the price of the price list on the review step, with the delivery choice and the weight class under it. With the price list of 2027, no own prices and PostNord: Denmark 1 kg pickup point 83, home 113, business 113; Denmark 2 kg pickup point 103; Germany 5 kg home 203, business 203; Norway 10 kg home 587; USA 20 kg home 1731; Greenland 1 kg home 695; Faroe Islands 15 kg home 1241. With DAO, Bring or GLS at their standard 10 %: Denmark 1 kg pickup point 91, home 124; Denmark 2 kg pickup point 113; Germany 5 kg home 223. No price has øre. No price is shown before the recipient's country is chosen. Going back and changing the country changes the price.
19. On the location screen, Prices: every field shows the standard price in grey. Type 99 into Denmark, Home & Business, 0.5 – 1 kg and save: a 1 kg home or business parcel inside Denmark costs 99 with PostNord at that location (109 with a carrier at 10 %), in the price check and on the review step; the pickup point price, the other weight classes and the other locations are unchanged. Empty the field and save: 113 again. Abroad: choose the country group with Germany, type a price, save: it applies to every country of that group. "Use the standard prices" removes all own prices after asking. The own prices are still there after the app is closed and opened again.
20. Greenland and the Faroe Islands can be chosen as the recipient's country (search "Grønland", "Greenland", "Færøerne"), the phone code follows (+299, +298), the customs step opens, and the parcel can be booked with a carrier that delivers there.
21. A parcel of each weight class with the suggested box is charged the price of that class, in Denmark and abroad (1 - 2 kg: the 2 kg price).
22. The card with the calculator character is under the carriers on the first page, as wide as the carriers. The character waves and walks every 10 seconds, and the carrier logos answer a tap at once while it moves. On a tablet lying on its side the card is on screen without scrolling.
23. Price check: tap the card. The page has the country and the same weight tiles as the parcel step (parcel, weight, largest box). At the bottom are Back and a grey Calculate price, and no Continue. Choose 2 - 5 kg: Calculate price turns orange and moves. Choose Germany and tap it: the next page opens at once, says what was asked in the box at the top, and lists the carriers that deliver to Germany, PostNord with 203 DKK for home and for business and GLS with 223 DKK (203 + 10 %), and no pickup point. For Denmark it also shows each carrier's pickup point. Every price ends in "DKK". Tap a price and Continue: the sender step opens (step 4), the recipient step has Germany and +49, and the review step shows the same price. Back from the sender step returns to the prices with the chosen one still marked.
24. Price check: Back on the price page, and Change in its box, return to the question with the country and weight still chosen; another weight and Calculate price shows the new prices. Three quick taps on Calculate price open one page and ask once. USA with 20 - 25 kg says that the price list has no price and that the heaviest is 20 kg. Without internet the price page says there is no connection and has a Try again button.
25. A tablet still on version 1.13.0 keeps its own prices and can still book (the server prices it from the lists it sends).
26. Carrier first, a pickup point, then a country outside Denmark on the recipient step: Continue is greyed out, the red box says that a pickup point is only for parcels inside Denmark, and "Skift til levering til døren" lets the customer go on at the home price.
27. The country list starts with Denmark, Sweden, Norway, Finland, Iceland, the Faroe Islands, Greenland, Germany, France, Spain, Italy, the Netherlands, Belgium, the United Kingdom, Poland, Austria, Switzerland, the USA and Canada, and then has every country from A to Z.
28. On each kind of shop tablet: every price of the price check and the price on the review step end in "DKK", in Danish and in English. (On one tablet "DKK" was missing in version 1.14.0.)
29. Location screen, under each carrier: "Customers can ship with" has three switches. On a location nobody has changed: PostNord and GLS all three on; Bring and DAO pickup point and home on, Business off and greyed out. Turn GLS Business off and save: the delivery step for GLS shows two choices, and the price check lists GLS without Business; PostNord still has all three. Turn both DAO choices off and save: the card says in red that customers cannot choose DAO, DAO is gone from the first page and from the price check, and the list of locations counts one carrier less. The switches are still as saved after the app is closed and opened again.
30. Location screen, under DAO, Bring and GLS: "Price" has a percent field with 10 in it, and PostNord says that its price is the price list. With 10: Denmark 0.5 - 1 kg costs 83 / 113 with PostNord and 91 / 124 with DAO, Bring and GLS, in the price check and on the review step. Type 0 for DAO and save: DAO costs 83 / 113. Type 25 for Bring and save: 104 / 141. The percents are still there after the app is closed and opened again, and another location keeps its own.
31. A tablet still on version 1.14 charges every carrier the PostNord price, as before, until it is updated.
