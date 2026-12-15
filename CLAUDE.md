@AGENTS.md

Accounts, secrets, setup on a new computer, deploying and publishing app versions: @docs/DEVELOPMENT.md

# Permanent App Development Rules

These are standing project rules. Read them before any change, and treat them as unchanged unless the user explicitly changes them. Do not remove working functionality unless a rule below requires it.

## 1. Download page keeps only the 5 latest versions

- Always keep exactly the 5 most recent versions downloadable. Older versions are deleted.
- The newest version is labelled **Latest Version**.
- After publishing a new version, delete GitHub releases beyond the 5 latest (`gh release delete`) so the count never exceeds 5.
- Releases are published as separate GitHub releases (`mobile-vX.Y.Z`), each with its own APK asset. The download page lists whichever of them still exist.

## 1a. Locations, prices and agreements

- The Admin > Settings screen has a "Location" section at the top, listing every shop location (Courier Copenhagen, Pak og Send Lyngby, Pak og Send Borups Allé, Location 4–10).
- Choosing a location makes it the active location for that tablet and opens its carriers, agreements and prices for editing.
- Customers on a tablet only ever see that tablet's active location's prices and enabled carriers.
- Carriers can be turned on/off per location; an off carrier never appears in carrier selection.
- Prices: a location has one standard price list, used by every carrier. Any carrier can be given a price list of its own; the standard list then no longer applies to that carrier. The customer pays the price from the list of the carrier they chose. (Owner's rule of 2 Dec 2026. Before that all carriers shared one list.)
- Prices abroad (owner's rule of 15 Dec 2026): every location also has a price list for parcels to other countries, with one price per zone and weight class. The zones are the columns of "POSTPAKKER UDLAND 2026": Europe 1, Europe 2, Norway/Switzerland/Liechtenstein, rest of world, Faroe Islands and Greenland. The weight classes are up to 1, 2, 5, 10, 15 and 20 kg. Every location starts with the prices of that sheet and can change each of them. It works like the Denmark list: one standard abroad list for every carrier, and any carrier can be given an abroad list of its own. Denmark and abroad are separate: a carrier can have its own prices for one, for both or for neither.
- The price follows the recipient's country. It is worked out after the country is chosen on the recipient step, and the customer first sees it on the review step, with the zone and the weight class under it for a parcel abroad ("Europa 1 · op til 5 kg").
- The customer pays exactly the price on the price list, in Denmark and abroad. Nothing is added to a price-list price. (Until 15 Dec 2026 the markup was added on top of the abroad price: Germany, 1 kg, cost 279 instead of 214.)
- A parcel the price list has no price for (heavier than the list's heaviest class) is priced from the carrier's own price plus the markup, as before. The review step then says that the price is not on the price list.
- The default abroad prices and the countries of each zone exist twice: `mobile/src/lib/abroadRates.ts` (tablet app) and `src/lib/carrierRates.ts` (server, used when a request carries no list). Change both together; `src/lib/abroadRates.test.ts` fails when they differ.
- The box suggested for a weight class must not weigh more by volume (length × width × height / 5000) than the class, or the parcel is charged in the next class up. (The 2 kg class had the 3 kg box until 15 Dec 2026 and cost the 5 kg price, also inside Denmark at Lyngby.)
- Own agreement: each carrier has a switch per location. On books that carrier's parcels on the shop's own agreement with the carrier, as it is set up in the shop's Shipmondo account. Off books them on Shipmondo's agreement, which is the default. The choice is saved on the tablet and used for every price and booking.
- A location without its own agreement with a carrier must always be able to book that carrier on Shipmondo's agreement. (Pak og Send Borups Allé could not book dao until 2 Dec 2026, because the server asked for an own agreement on every account.)
- The first time a location is opened, the switches nobody has set yet are filled in from what Shipmondo reports for the tablet's account (`/api/agreements`) and saved, so a location with its own agreements keeps booking on them. A switch that was set by hand is never changed by the app.
- A tablet that has made no choice (an app version before 1.12.0, or a location that was never opened) books as before: on the own agreement where Shipmondo lists one, and on Shipmondo's agreement when the account turns out to have none (`src/lib/agreements.ts`).
- Nothing on the location screen is lost without a word: changes wait for Save, the line above Save says what is missing or not saved yet, an empty price cannot be saved, and leaving with unsaved changes asks first.
- Location data lives on-device (`mobile/src/lib/locations.ts`, the rules in `mobile/src/lib/locationRules.ts`, `location-context.tsx`). The chosen carrier's price list and agreement choice are sent to the server with each quote/booking request, so the price and the booking match what the tablet shows. The abroad list is sent only for a parcel that leaves the country.
- Every country the price list has a zone for can be chosen on the address steps. Greenland and the Faroe Islands were missing from the country list until 15 Dec 2026, which is why they could not be booked.

## 2. Denmark → Denmark city from postal code

- When sender and receiver are both in Denmark, the postal code automatically fills in the city (e.g. 2730 → Herlev).
- Shipmondo's API has no postal-code-to-city endpoint (its `/pickup_points` only returns carrier service points), so the city comes from Danadresse (the official Danish address API that replaced DAWA on 1 Oct 2026). The key lives on the server as `DANADRESSE_API_KEY`, never in the app.
- Works for every valid Danish postal code and for every carrier. Do not hard-code example codes.
- While the lookup runs, show "Finding city…". An invalid code shows a plain-language message ("We could not find a Danish city for this postal code…"). Never show raw API errors.
- Must not break existing carriers, existing shipment creation, or international shipments.

## 2a. Address steps: country first, phone code follows the country

- On the sender and recipient steps the country is the first field. Name, address, e-mail and phone come after it.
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
- Button hierarchy: primary (main action, e.g. Continue, Create shipment, Print label), secondary (Back, Edit), neutral (Exit, Refresh), destructive (only for permanently deleting or cancelling something). Every button needs default, pressed, disabled, and loading states, and must be easy to tap on a touchscreen.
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
8. Switching the active location changes the prices and carriers customers see, and prices sent to the server match what was shown. A carrier with prices of its own is charged from its own list, the other carriers from the standard list.
9. Email and Phone fields stay visible above the keyboard with kiosk mode on and off; kiosk exit code works and blocks after 5 wrong tries.
10. On the recipient step, choosing another country (e.g. United Kingdom) changes the phone code to that country (+44), and the code can still be changed by hand afterwards.
11. A message sent from the website's Message Center shows in the app's Messages tab with its button; the unread count clears after it is opened; an answer from the app shows on the website.
12. A booking adds to that location's numbers in the Message Center, and the booking works the same when the Message Center database is unreachable.
13. On every step, tapping Back, Continue or a carrier logo several times quickly shows a spinner at once and moves exactly one step. The country lists are still in alphabetical order, in Danish and in English.
14. A wrong e-mail (for example "ingen" or "anna@gmail") on the sender or recipient step greys out Continue and the line above it says the e-mail is not valid. A space after an e-mail does not matter.
15. Start a parcel to a country outside the EU, open the customs step, go Back, change the country to Denmark and continue: the price comes and the parcel can be booked.
16. On the location screen, "Own agreement" off for a carrier books that carrier on Shipmondo's agreement, and on books it on the shop's own agreement. The switches and the prices are still as saved after the app is closed and opened again.
17. A carrier at a location without its own agreement can be booked: with the switch off, and also from a tablet that has not chosen (the server moves the parcel to Shipmondo's agreement).
18. A parcel abroad shows the price of the active location's abroad list on the review step, with the zone and weight class under it. With the default list: Germany 1 kg 214 and 5 kg 389, Norway 10 kg 758, USA 20 kg 2060, Faroe Islands 15 kg 1000, Greenland 1 kg 487. No price is shown before the recipient's country is chosen. Going back and changing the country changes the price.
19. On the location screen, Prices → Abroad: changing a price and saving changes that price on the review step, for that location only. A carrier given abroad prices of its own is charged from its own list, the other carriers from the standard abroad list, and its Denmark prices stay as they were. An empty abroad price cannot be saved. The prices are still as saved after the app is closed and opened again.
20. Greenland and the Faroe Islands can be chosen as the recipient's country (search "Grønland", "Greenland", "Færøerne"), the phone code follows (+299, +298), the customs step opens, and the parcel can be booked with a carrier that delivers there.
21. A 1–2 kg parcel with the suggested box is charged the 2 kg price, in Denmark (Lyngby) and abroad.
