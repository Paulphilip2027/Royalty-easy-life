# Easy Life — GitHub upload package

This is the customer-facing Progressive Web App (PWA) source package for Easy Life by Royalty Tech Limited.

## Included
- Easy Life branded responsive customer interface with translucent emerald styling and persistent light/dark mode
- Customer mobile number stored as the internal NGN wallet account identifier
- Supabase email/password sign-in, registration, session restore and password-reset request
- Dashboard shell and V1 service catalogue presentation, including a prepared inactive Gift Cards section
- PWA manifest, service worker and app icon
- Public Supabase project URL and publishable browser key in `config.js`

## Important status and safety notes
This package does **not** contain a Supabase service-role key, VTUGATE API key, Airtime-to-Cash token, Paystack secret, SIM PIN, or other provider secret.

Authentication is wired to the Easy Life Supabase project. The wallet balance and live purchase flows are intentionally not represented as completed: they must be connected to verified backend functions and provider catalogue mappings before live money or airtime transactions are enabled. Service tiles currently display a not-yet-enabled notice.

V1 exclusions retained:
- Education PIN remains prepared but inactive until verified provider product mappings are available.
- Gift Card catalogue and order-record structures are prepared; gift-card buying/selling remain inactive until VTUGATE access, rates and settlement are verified.
- VoIP/internet voice calling is deferred; call-credit/voice bundles remain in scope.

## Run locally
Serve this folder from a local web server or deploy it to a static hosting provider. Opening `index.html` directly as a `file://` URL may prevent browser auth redirects and service-worker features from working.

## GitHub upload
1. Create a **private** repository named `royalty-easy-life`.
2. Extract this ZIP.
3. Open the extracted `Royalty_Easy_Life_App` folder.
4. Upload the files and `assets` folder from inside it to the repository root.
5. Do not upload any `.env` file, API secret, service-role key, or private credential.

## Before publishing
- Set the correct production Site URL and redirect URLs in Supabase Authentication settings.
- Verify email delivery and password-reset redirect behavior on the final domain.
- Implement and test server-side VTUGATE purchase functions, idempotency, provider status reconciliation and ledger posting.
- Verify Airtime-to-Cash provider settlement and payout arrangements before enabling customer transfers.
- Complete Paystack integration only after confirming whether the intended flow is wallet funding or recurring subscription billing.
- Test with provider sandbox credentials before any real transaction.
- Add monitoring, backups, rate limits, load testing and operational support procedures before scaling.
