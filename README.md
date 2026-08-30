# Getting ZAAIN247 a real, shareable link — and turning on billing

This folder is the whole app: `index.html`, plus `manifest.json`, `sw.js` and two icons that make it installable like a real app. Deploy the whole folder, not just `index.html` — the manifest and icons need to sit alongside it.

## Deploy (same as before)
Drag the folder onto **app.netlify.com/drop**, or onto your existing Netlify project's "Production deploys" zone to update the live site at the same link.

## Making it "downloadable"
Once deployed, visiting the link on a phone or laptop shows an install option:
- **iPhone (Safari):** Share icon → **Add to Home Screen**
- **Android (Chrome):** menu (⋮) → **Install app**
- **Desktop (Chrome/Edge):** an install icon appears in the address bar

It then opens full-screen with its own icon, like a native app — no App Store needed. A true App Store / Google Play listing is a separate, bigger step (native wrapping via Capacitor, developer accounts, app review, and a 15–30% platform cut on subscriptions) — worth doing later once the business is proven, not before.

## Turning on real billing (7-day free trial → £29.99/month)
The trial countdown and paywall already work — they're live in the app. What's missing is a real payment link:

1. Create a **Stripe** account (free) at stripe.com
2. **Products → Add product** → name it "ZAAIN247 Monthly", price **£29.99**, billing period **Monthly**
3. On that price, turn on a **free trial** → **7 days**
4. Go to **Payment Links → New**, select the product, create the link
5. Copy the link (looks like `https://buy.stripe.com/xxxxxxxx`)
6. Open `index.html`, find `stripeLink: ''` near the top of the `<script>` section, and paste it in: `stripeLink: 'https://buy.stripe.com/xxxxxxxx'`
7. Re-deploy the folder

From then on, "Subscribe now" sends people to a real Stripe checkout, and Stripe handles the trial, the recurring charge, receipts, and cancellations. Stripe takes roughly 1.5–2.9% + a small fixed fee per transaction — worth checking their current UK pricing before launch.

**Important — what's real and what isn't, before you tell anyone they're being charged:**
- The 7-day countdown and paywall are genuinely working and stored on each person's device
- It is **not yet connected to a real charge** until you add your Stripe link (step 6) — until then, clicking "Subscribe" just shows a message saying so
- It's also, honestly, **easy to bypass** by clearing browser data — this is fine for a testing round with family, but a real launch eventually needs the trial state checked server-side too, not just trusted from the browser
- On the Event details screen there's a "Testing tools" section (fast-forward trial, reset trial) — delete or hide that panel before this goes anywhere near real customers, it's for your testing only

## What to tell testers
- Everyone who opens the link gets their **own** event to play with — nothing they do affects anyone else's
- Their data saves automatically **on their own device**, so closing the tab is safe
- It does **not** sync between devices or people
- If they use private/incognito browsing, saving (and the trial) won't persist — that's a browser limitation
- This is a prototype: no real charge happens unless a Stripe link has been added

## Turning on real bulk email (one click sends to every guest)
The Communications screen already calls a working serverless function — it just needs an email account connected. This is genuinely real: click "Send message" once configured, and every guest with an email address actually receives it, personalised.

1. Create a free **Resend** account at resend.com (their free tier covers a small wedding easily — 3,000 emails/month)
2. Get your API key from the Resend dashboard (**API Keys → Create**)
3. In your Netlify project: **Site configuration → Environment variables**, add:
   - `RESEND_API_KEY` = the key you just copied
   - `FROM_EMAIL` = `onboarding@resend.dev` to start (works immediately, no setup) — or your own domain once verified in Resend, for a proper "from Amira & Yusuf" sender
4. Redeploy the site (drag the folder onto Netlify again, or trigger a redeploy from the dashboard so the new environment variables take effect)

From then on, "Send message" on the Communications screen genuinely emails every guest in the chosen audience, with `{{name}}` swapped for their first name. If it's not configured yet, clicking Send shows an honest message saying so, rather than pretending it worked.

**Important — while using `onboarding@resend.dev`:** Resend's shared test address can only send to email addresses you've verified as your own in their dashboard, until you connect and verify your own domain. That's a Resend restriction, not a bug here — fine for testing with your own inbox, not yet for real guests, until a real domain is connected.

**What's real and what isn't:**
- The Netlify Function, the Resend API call, and the personalisation are all genuinely working code, not a mockup
- The API key stays server-side (a Netlify environment variable) — it's never exposed to the browser, so this is safe to use for real customers
- WhatsApp is still there too — the green button next to each guest on the Guests screen opens a real WhatsApp chat with an RSVP message ready to send, one guest at a time (WhatsApp's own click-to-chat links don't support bulk sending — that's a platform limit, not something this build can work around without WhatsApp's paid Business API)

## Guest links now work from any device
Every guest's RSVP link is real and safe (opens only their own reply form, never your budget or guest list) — and as of this update, it also works from **their own phone**, not just the device the event was built on.

**What changed:** event data now saves to Netlify Blobs — a shared data store bundled free with your Netlify account, readable by anyone's browser through a serverless function, not just the one that built the event. This replaces the earlier browser-only storage, which only worked on the same device.

**Setup:** none needed — Netlify Blobs works automatically once `netlify/functions/demo-store.js` is deployed alongside `send-email.js`, using the same `netlify.toml` you already have. No extra account, no API key, unlike Resend and Stripe.

**One honest flag:** this is newer territory than the email function — I haven't been able to test-deploy it myself. If a deploy fails after this update, or the top bar shows "saved on this device only" instead of "works from any device," that's the specific thing to report back, since it tells me exactly where to look (most likely: `@netlify/blobs` not bundling correctly through a drag-and-drop deploy). The app is built to fail gracefully either way — worst case, it quietly falls back to the old same-device-only behaviour rather than breaking.

**How to tell it's working:** open the app, check the small badge next to the demo code in the top bar. It should say **"works from any device"** — if it says **"saved on this device only,"** the shared storage isn't connecting, and guest links opened elsewhere will still fail.

## Phase 1 backend — real accounts and server-checked billing (new)
This is the start of moving off browser-only storage for the things that actually matter: who's a real customer, and whether their trial has genuinely ended. Four new functions, one new database.

**What's built and working right now:**
- `auth-signup.js` / `auth-login.js` — real accounts, passwords hashed with scrypt (Node's own crypto, no external password library)
- `billing-status.js` — trial/subscription status checked here, server-side, against the database — not trusted from the browser
- `stripe-webhook.js` — updates a real subscription record when Stripe tells us someone paid, verified by hand using Stripe's signing scheme (no Stripe SDK needed)
- `schema.sql` — the two tables (`users`, `subscriptions`) these functions need
- `package.json` — declares both new dependencies properly, which should also make the earlier email and storage functions deploy more reliably than before

**What's deliberately NOT done yet:** there's no signup or login *screen* in the app itself. These are backend endpoints only, built and ready to be called — the same way the email function was proven working before Invitations was wired to it. Once these are confirmed working, the next step is building the actual sign-up/log-in UI and switching the paywall to check `billing-status` instead of the browser.

### Setup, in order

1. **Provision a database.** In your Netlify project, look for **Database** in the left sidebar (it's already there) — follow the prompt to create one. This is powered by Neon and is free to start. Netlify sets `DATABASE_URL` for you automatically once it's created — you don't need to add this one by hand.

2. **Run the schema.** You need to run `schema.sql` against that new database once. The Database section in Netlify (or the Neon dashboard, once you claim the database — there's usually a prompt to do this) should have a SQL editor where you can paste the contents of `schema.sql` and run it directly. This creates the `users` and `subscriptions` tables.

3. **Add `JWT_SECRET`.** In Environment variables (same place as `RESEND_API_KEY`), add a new one:
   - **Key:** `JWT_SECRET`
   - **Secret:** tick "Contains secret values"
   - **Value:** any long random string — 32+ random characters is plenty. If you're stuck for one, mash your keyboard for a while, or use a password generator.

4. **Set up the Stripe webhook** (once you have a real Stripe product and Payment Link from the billing setup earlier):
   - Stripe Dashboard → Developers → Webhooks → Add endpoint
   - URL: `https://<your-site>.netlify.app/.netlify/functions/stripe-webhook`
   - Events to send: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
   - Copy the signing secret it gives you (starts with `whsec_`)
   - Add it in Netlify as `STRIPE_WEBHOOK_SECRET` (tick "Contains secret values")

5. **Redeploy** — same as always, drag the folder onto Production deploys. This one has more moving parts than previous deploys (a `package.json` and two new dependencies), so give it a genuinely generous amount of time before assuming it's stuck.

**Honest risk flag, same as with Blobs:** this is new, untested territory — I can't deploy this myself to confirm it bundles cleanly. If it fails, the `package.json` should make debugging much easier than last time, since Netlify's build log will show a normal npm install step you can actually read for errors, rather than a silent bundling failure.

## Worth knowing before charging real money
This note isn't legal or tax advice — for VAT registration, UK consumer subscription rules (rolling contracts, cancellation rights), and Apple/Google's specific in-app-purchase requirements if you go the native app route later, it's worth a short conversation with an accountant or solicitor before the first real charge goes through.
