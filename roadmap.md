# Admin panel first
- [x] Add secure admin roles for both requested accounts and shared admin read access; the second email receives admin on signup.
- [x] Build the `/admin` shell, overview, provider management and service pricing/visibility controls.
- [x] Add order monitoring, customer directory and admin pacing/pricing settings.
- [x] Verify admin and non-admin access, core mutations, tests and preview.
- [ ] Later: complete customer checkout, wallet/payments, Pro connections and AI Copilot (outside this request).

# Current request
- [x] Create professional logo concepts and apply matching name styling and favicon.
- [x] Explain paid order testing and verify current scheduler availability.
- [x] Verify logo on the signed-in dashboard.

# Premium first-page preview
- [x] Redesign the public first page with Get started and Login.
- [x] Restyle the existing Google and email account screen without changing authentication logic.
- [x] Apply premium visual tokens and motion to existing dashboard controls.
- [x] Check desktop/mobile navigation and existing tests.

# Glass and live touch feedback
- [x] Add glass button surfaces and visible live background motion.
- [x] Add location-based touch/click and keyboard feedback without changing actions.
- [x] Verify mobile/desktop clicks, cleanup, and reduced-motion behavior.

# Optical homepage and authentication
- [x] Apply monochrome optical glass and continuous particles to homepage and auth only.
- [x] Add interactive Organic/Viral curve preview and floating badges.
- [x] Verify homepage navigation, auth screen states, motion, and mobile layout without changing auth logic.
- [x] Continue the in-progress optical upgrade and finish verification as requested.

# First-look slogan and smooth buttons
- [x] Put a memorable site slogan on the public first look beside Get started.
- [x] Make buttons smooth and oval (pill) across the public pages and auth screen.
- [x] Verify desktop/mobile first look, auth screen, and the curve toggle without touching auth logic.

# Subtle prism color and live branding
- [x] Keep color washes at 10–15% and ordinary text readable and neutral.
- [x] Add continuously flowing prism color to the shared logo and first-look brand name.
- [x] Verify mobile/desktop visuals, navigation, and reduced motion.

# AI campaign plan review
- [x] Review every generated, regenerated, and edited draft through AI Gateway.
- [x] Show short quantity and timing warnings before approval and reject stale reviews.
- [x] Test the approval rule, AI response, and signed-in draft flow.

# Admin access management
- [x] Add confirmed admin promotion and removal for existing accounts, with server authorization and self-removal protection.
- [x] Verify real signed-in access changes, security checks, and mobile layout.
- [ ] Later: connect the two providers and configure their service catalog; provider details and keys are needed.

# Customer workspace and curated platforms
- [x] Give customer pages a distinct light premium workspace and dashboard.
- [x] Remove customer API connections; keep multiple providers admin-only.
- [x] Add admin platform assignments and a retail-only customer catalog for the requested platforms.
- [x] Verify admin assignments read back in customer platform pages, permissions, and mobile layout.

# Remix preview and encryption secret
- [x] Check homepage preview rendering and browser errors; local homepage loads successfully.
- [ ] Update PANEL_KEY_SECRET — secure form was declined; waiting for the user to reopen it or update in Project Settings → Secrets.

# Rich customer workspace refinement
- [x] Mix richer light/mid-tone surfaces, frame the logo, and enhance existing click feedback.
- [x] Give dashboard metrics and empty states substance using only real account data.
- [x] Verify signed-in desktop/mobile appearance and dashboard controls (temporary test account, 1440px/724px/390px; no overflow or runtime errors).

# Admin 360, wallet and campaign studio
- [x] Wallets with history, safe balance changes and once-only refunds.
- [x] Admin Customers 360: balance, spending, orders, adjust funds with a reason, suspend, Pro, detail drawer.
- [x] Customer campaign studio on New Order: services per engagement type, delivery hours, 8 audience patterns, AI plan, editable runs, bot pattern score, wallet payment.
- [x] Restore the sign-up step that makes the first account the admin.
- [ ] Razorpay wallet top-ups — waiting on the owner connecting Razorpay (card was declined).
- [ ] Reconnect SMM Raja and set selling rates in ₹ — waiting on the owner signing in as admin.
- [ ] Later: Pro own-panel connections and reseller API.

# Staggerly AI Copilot
- [ ] Copilot page with a list of chats saved to the account, live typing replies and plan cards (Light / Recommended / Best) with a graph.
- [ ] "Apply to order" fills the New Order page (platform, link, quantities, hours, pattern).
- [ ] Menu entry with live prism animation; check the signed-in flow end to end.
- [ ] Update PANEL_KEY_SECRET — the secure form was declined; waiting for the owner to reopen it.

# Automatic UPI wallet recharge
- [ ] Connect a verified automatic payment provider and implement confirmed, once-only wallet credits — blocked on the owner supplying a provider account that supports their personal PhonePe/PNB setup; no such connection is currently available. UTR submission alone must not credit wallets, and two-second confirmation is not guaranteed.

# Interim Telegram funding and support
- [x] Send customer Add funds actions to @louis_forme and add a Support page. Test-account browser checks passed for sidebar/wallet links, Support links, mobile layout and the order-page sidebar; insufficient-balance checkout was not exercised because no retail services were available. All 55 existing tests passed.

# Copilot matching presentation
- [x] Match Copilot to customer frosted glass, show full name and visible live welcome branding.
- [x] Check desktop/mobile, typing and reduced-motion behavior without changing AI or ordering.

# Restore on the new project
- [x] Import the code from the zip and install its packages; 55 tests pass and the type check is clean.
- [x] Recreate the backend: tables, wallet_apply, refund_task_unsent, refund_run_remains, claim_due_runs, has_role, admin_set_access, access rules, first-signup admin; wallet/refund/claim rules checked with throw-away data.
- [x] Every-minute schedule calling /api/public/scheduler/tick; new PANEL_KEY_SECRET; Google and email sign-in; AI Gateway.
- [ ] Owner signs up first (becomes admin), then adds SMM Raja (https://www.smmraja.com/api/v2 + API key) in Admin → Providers and syncs services.
- [ ] Old customers, orders and wallet balances — waiting on the owner's export from the previous project, or "skip".
- [ ] Signed-in pages (admin, order, wallet, Copilot) not yet exercised on the new backend — do it once the owner's admin account exists.
- [x] Cleared every Oxlint finding in the imported code; the chat input file now holds only the parts the app uses.
- [ ] Original aurora background image was not in the zip; the home/auth background runs without it until the owner uploads it.
- [x] Advanced Multi-Service Pool and Apify BYOK implementation — see current request below.

# Advanced build — current request
- [x] Multi-service pools, round-robin dispatch, collision failover and safe customer responses.
- [x] Encrypted per-customer Apify connection, verification, disconnection and bounded cached pre-flight.
- [x] Reel preview, verified initial count lock and reviewed AI custom comments.
- [x] Delivery cockpit with planned/reported curves, countdown and recorded refunds.
- [x] 82 tests and clean lint; public/mobile navigation and signed-out Integrations guard checked in the running app.
- [ ] Live signed-in pool dispatch, Apify verification, AI comments and paid delivery — waiting on owner first signup, provider services and personal Apify token. No test account was created because it would take the first-admin role.
- [x] Final typecheck/build entry clean; changes prepared for the final commit.
