# Changelog

## [Unreleased] — Messages inbox

### Added
- Home workouts and exercise search: 27 new exercises with animated demo figures: resistance bands with a door anchor (row, chest press, chest fly, triceps pushdown, lat pulldown, face pull), bands you stand on (curl, overhead press, squat, Romanian deadlift, lateral raise, pull-apart), dumbbells (floor press, Romanian deadlift, bent-over row, standing shoulder press, thruster, skull crusher, renegade row) and abs (crunch, bicycle crunch, Russian twist, lying leg raise, side plank, flutter kicks, reverse crunch, hollow hold). Figures now draw the band and door. Eight new ready-made workouts: Dumbbell Full Body, Upper and Lower, Band Upper Body (door anchor), Band Full Body, Dumbbell & Band Total Body, Abs & Core, 10-Minute Abs (migration 46, data only). Picking an exercise is now a search: type or tap a chip (chest, back, shoulders, arms, legs, abs, dumbbells, bands, bodyweight, at home, cardio); words combine ("chest dumbbell"), and a muscle word matches the muscle, not the name ("back" doesn't return Back squat). The library page has the same search. Custom exercises are tagged from their name. Fixed a hydration warning on the workouts page (figure coordinates are rounded).
- Intake editing: on a client's profile, each intake section (Daily schedule, About, Fitness readiness, Training schedule) has an Edit (or Add) button, so mentors can fill in or correct what the client missed, such as equipment or training days. A section a mentor changed shows "Updated by <name> <date>". New Daily schedule answers (wake-up, bedtime, work start and end) are asked, optionally, in the client's About you onboarding step, and mentors can add them. AI routine drafts now use them and build the day around those times. No schema change (stored in the intake answers); RLS test covers coach edits after onboarding is complete.
- AI-assisted planning is now part of the required onboarding agreement (shown with the privacy notice, version 2027-01-v2), not a separate opt-in. Accepting it turns AI drafts on for the client. The onboarding AI toggle is removed. Clients who joined earlier see an "Updated agreement" card on their Today screen and tap Accept; AI stays off for them until they do. The privacy policy now names Anthropic as the AI provider, in place of the old OpenAI example, and says a client can ask for it to be stopped. Draft wording, pending attorney review.
- Personal to-dos: clients can tap Add to my day on their Today screen to add their own to-dos ("Pick up kids", "Call Mom"), with an optional time, for today only or repeating on chosen days. To-dos show on the timeline in time order, or under Anytime; clients tick, edit or delete them. They're marked My to-do and never count toward Daily Execution. Mentors see them on the client's day timeline as "Their own to-do · not counted", and one tap (pick a pillar) turns one into a real commitment. Migration 45, with RLS tests.
- Fix: Assign workout and Add cardio opened from a day on the mentor timeline now apply to that day only ("Workout for Friday, Jan 1"), with a Repeat every Friday switch. There's no day picker to get wrong. The confirmation now names the days ("… assigned to Fri, every week.").
- Mentor day timeline: the workout row now shows the plan's workout for that day. It has Show exercises, with demo figures, sets and reps, plus Change workout and Add cardio (both open with that day picked) and Edit exercises. A day whose routine has a workout but whose plan doesn't shows a No workout assigned warning with an Assign workout button. A plan workout on a day the routine skips still shows on the timeline. The plan card's gap warning has a Match routine to plan button, which moves the workout commitment to the plan's weekdays from today on.
- Mentor client profile: a new day timeline at the top shows the client's whole day in one line, in their time zone. It combines routine commitments, plan meals and the day's workout, each marked Done, Missed, Not done yet, Up next or Later, with done/missed counts. Step back 6 days or forward 6 days. You can edit from the timeline: the pencil edits a commitment, the ⋯ menu excuses or reschedules it for that day, the clock moves a meal's time, and + Add creates a commitment. It replaces the old Today/Yesterday commitments card.
- Nutrition: edit any food line in the planner. The pencil opens an amount editor with minus / plus steps and a Remove from plan button. A set amount is locked and the other portions re-balance around it to stay on target. Removed foods can be restored, there's an Undo edits button, and a warning shows if edits take the day off target. Swapping a food clears its edit (migration 44).
- Workouts: **Add cardio** on the client's plan card. Tap an activity (Outdoor walk, Outdoor run, Hike, Bike ride, plus the treadmill and bike options), tap the minutes, pick days. It joins the workout already on that day, or makes a cardio-only day. Clients see "45 min" with no sets to fill in. Migration 43 adds the outdoor activities.
- Finance for mentors: every mentor now has a Finance page showing what their current clients have paid, what's still scheduled, failed payments and refunds, by month and by client. No CSV export and no business-wide numbers. The admin gets a Whole business / My clients switch (migration 42).
- Workouts: plan week by week. Assign workout now has a week picker (this week up to 8 weeks out), shows each day's date, and a "Repeat every week" switch. Turned off, the workout lands on that week's dates only and overrides the weekly repeat; the plan card lists them under "Scheduled by date".
- Fix: a client whose discount code covered the whole first payment paid but got no account (blank screen after setting a password). $0 payments are now allowed (migration 41).
- Remove client (administrator, bottom of the client profile): login off, hidden from every list, reminders and Crew chat, unpaid installments cancelled in Stripe. Records and payment history are kept; restore from Team → Removed clients (migration 40).
- Discount codes can be deleted (Settings). Deleting switches the code off in Stripe, hides it, and deletes its coupon; clients already paying with it keep their discount.
- New paid enrollments now send a push notification and email ("New client enrolled: name") to the assigned coach and every administrator, not just an in-app alert.
- Enroll form: optional "Preferred coach" dropdown. When the payment clears, that coach becomes the client's mentor and gets the welcome task; /enroll?coach=ike preselects (migration 39).
- Coaches page: Ike's background now says "Basketball coach".
- Talk to a coach form: optional "Preferred coach" dropdown (Ike Ohanson, Corey Mason, or no preference). The chosen coach owns the new lead and gets the call task; "Apply to work with …" on the coaches page preselects them (migration 38).
- New public page: Meet the coaches (/coaches), with profiles for Ike Ohanson and Corey Mason, each with photo, background, Instagram link and an "Apply to work with" button. Linked in the top menu and footer.
- Website is now BUILT DAILY the brand, not one person: removed the About page (old /about links redirect home) and every mention of the founder's name on public pages, the apply form and the Terms. Photos stay. "Talk to Corey first" is now "Talk to a coach first".
- Home page headline now reads "Become the best version you're capable of being."
- Workouts: at-home training. 13 no-equipment exercises, each with an animated figure and form cues (bodyweight squat, reverse lunge, glute bridge, jumping jacks, mountain climbers, superman, pike push-up, wall sit, bird dog, calf raise, chair dip, knee push-up, high knees), plus five ready-made templates: Home: Beginner Full Body, Full Body, Lower Body, Upper Body & Core, and 20-Minute HIIT (migration 37).
- Nutrition: English muffin added to the food list (134 kcal, 4.4 g protein, 26.2 g carbs, 1 g fat per muffin; halves allowed), as a carb swap next to bread and tortillas.
- Home page headline now reads "Become the best person you're capable of being."
- Discount codes: Settings → Discount codes (administrator only) creates percent-off or dollars-off codes with optional max uses and end date, lists uses, and turns codes off or on. Codes live in Stripe as promotion codes; the Stripe payment page now shows an "Add promotion code" field and the enroll page mentions it. Percent codes come off every payment on a payment plan; dollar codes come off once.
- Today timeline: "Up next" now includes meals. Whichever open commitment or meal not yet checked off comes next in the client's own time zone gets the gold highlight, so Lunch at 12:00 wins over a 1:15 walk at 10:53 AM.
- Workouts: 17 new library exercises with written steps and animated demos — quad extension, hamstring curl, step-up, chest press / incline chest press / chest fly machines, cable chest fly, biceps curl machine, dips, dumbbell hammer curl, cable biceps curl, overhead triceps extension, single-arm cable triceps extension, shoulder press machine, dumbbell lateral and front raises, rear delt machine. Demos also match common other names (leg extension, pec deck, hammer curl, skull crusher, reverse pec deck…). Migration 36.
- Mentor Clients page: clients still in onboarding now show in an Onboarding card at the top (they were only on the Command Center), and the header counts them.
- Nutrition: clients can move a meal's time on their own timeline (tap the meal, pick a time) and reset it to the plan's time. The mentor's times stay the plan; the client profile and nutrition builder show what the client moved. Mentor re-saves keep the client's times unless the meals change. Migration 35 adds `nutrition_plans.client_meal_times`.
- Nutrition: clients can check off meals on their timeline (optional; never counts toward Daily Execution). The mentor's client profile shows meals checked today and this week, and the client's nutrition check-in pre-fills its rating from meals checked. Migration 34 adds `nutrition_meal_checks`.
- Nutrition: meals from the client's nutrition plan show on their daily timeline (and under Body in Pillars) at set times, with foods, calories and protein; tap for portions. Mentors set meal times in the nutrition builder (blank = default by meal name). Meals aren't commitments and don't count toward Daily Execution. Migration 33 adds `nutrition_plans.meal_times`; until it's applied, defaults are used and custom times aren't saved.
- Workouts: "Assign workout" on the client profile's Workout plan card: pick a workout and the days (today pre-selected), and it goes straight onto their Today list. Creates the plan if there isn't one; other days stay as they were.
- Workouts: workout commitments ("Strength training", "20-minute home workout") now show today's planned workout and link straight to its exercises; days with nothing planned say so. Mentors see a warning on the plan card when the routine has workout days the plan doesn't cover.
- Workouts: animated how-to demo for all 37 starter exercises — a looping figure with a gold arrow for the push/pull direction and 2–3 form cues. Tap the thumbnail on today's workout (clients) in the exercise library or on a client's workout plan card (mentors). Drawn in code: no uploads or storage; still frames for reduced-motion users.
- Enrollment form: dim example answers in every question so applicants see what a good answer looks like.
- **Clients swap foods too.** On their Nutrition page clients tap the swap icon on any food and choose from options that keep the day on the mentor's calories and macros (calories within 4%, each macro within 10% or 8 g); options that wouldn't fit are never shown, and the server re-checks. Each option shows the portion it would get. "Undo my swaps" goes back to the mentor's plan. Mentors see what the client swapped on the nutrition page; saving the plan keeps those swaps. Clients can't change calories, macros, template, water goal or notes: a database trigger blocks it (migration 0032).
- **Food swaps in nutrition plans.** Tap the swap icon on any food in the plan preview to pick another protein, carb, fat or vegetable (now 45 foods, including sirloin, pork tenderloin, cod, tuna, corn tortillas, walnuts, green beans, asparagus and spinach). The whole day re-balances so calories and macros stay on target; swapped foods are tagged, allergens and the vegetarian flag update, and "Undo swaps" resets. Swaps are saved with the plan so the next edit starts from them (migration 0031). Swapping is mentor-only.
- **Nutrition plans** (a client's page → Nutrition). Type a daily calorie target and pick one of six pre-made templates (Balanced Performance, High Protein Lean-Out, Lower Carb, Training Fuel, Plant-Forward, Busy Day Simple). The day of meals is scaled live so calories and protein/carbs/fat land within a few percent of target, with portions rounded to measurable amounts (grams with ounces or cups). Shows allergens, a vegetarian flag and the client's age, height, weight, goals and eating habits for context. Calories are limited to 1,200–5,000 (migration 0030).
- **Client Nutrition page** (Training → Nutrition tab): the meal plan, the mentor's note, macro targets and a 15-second daily check-in (how closely they followed the plan 1–5, protein hit, glasses of water, fruit and vegetables) for today or yesterday, plus a 7-day view. Mentors see 7-day adherence on the client page. Clients can turn nutrition on or off in Settings; the page carries a general-guidance-not-medical disclaimer.
- **Daily Routine Builder** (mentor → Routines, or a client's page → Routine). Edit a client's whole week in one chronological view: drag-and-drop (or arrows) to reorder with times that adjust to fit, inline time edits, titles and instructions, Mind/Body/Purpose, recurring days or one-time dates, reminders and a per-commitment "client can adjust" switch. "Edit only Tue" splits one day off; "Copy day" makes other days match. Everything autosaves to a draft the client can't see; preview the client's dashboard for any day, then publish from the date you pick. Past days and completion records never change — a future-dated change ends the old version the day before. Shows 7-day completion and missed commitments per client (migration 0029).
- **Routine template library**: five starters (Weekday Execution, Weekend Reset, Business Owner, Working Parent, Fitness Focused) plus your own; create, edit, duplicate, delete, save a client's routine as a template, and apply one to many clients at once. Each client gets an independent draft, so customizing one never affects another.
- **AI routine drafts** (Claude): drafts a full week from onboarding answers, goals and training availability plus your instructions. Only for clients who consented to AI processing; sends no name, notes or health details; client text is treated as data; output is labelled "AI draft" and never published without the mentor. Needs `ANTHROPIC_API_KEY`.
- Daily execution timeline: the client home now opens on a Timeline of the day (Morning Routine, Work & Execution, Family & Personal Time, Evening Reset, plus Anytime) with a daily execution % and progress bar and a gold "Up next" highlight based on the client's local time. Pillars view kept as the second tab. Commitments gain an optional time, section, reminder and "client can adjust" permission (migration 0028); mentors get a day-by-day routine preview. Commitment reminders are pushes sent every 5 minutes by a new job, gated by Preview/Live like other reminders. Completion history, progress, program weeks and sessions are unchanged.
- Renamed the group chat from "BUILT DAILY Crew" to "Built Daily Chat" everywhere (client tab is now "Chat"; mentor menu item is "Built Daily Chat").
- Profile photos: clients and mentors add, change or remove a photo in Settings (cropped square and stripped of location data in the browser, sanitized again on the server). Shown on client lists, priorities, the Messages inbox and threads, the client Mentor tab, the Team page and the Crew chat; initials when there's no photo. Photos stay in a private bucket and are served only to people allowed to see them (migration 0027). Mentor menu item "My schedule" is now "Settings".
- **Messages** in the mentor menu: an iMessage-style inbox of every client conversation (unread dot, last message, time), with a red unread count on the menu. Tap a client for the thread: your messages in blue on the right, theirs in grey, Delivered/Read under your last message, and an iMessage-style reply box. Opening a thread marks it read.
- Client **Mentor** tab uses the same iMessage-style conversation (shared `ChatView`), at the top of the tab.

## [Unreleased] — Team

### Added
- **Team** page (administrator only): invite a mentor by name and email (they get a set-password email), assign each client to a mentor, and turn a mentor's access off or back on. Turning access off signs them out of all data and moves their clients back to the administrator; notes stay.
- Only the administrator needs an authenticator code. Mentors and clients sign in with email and password.
- Migration 26: one active mentor per client, plus administrator-only functions for reassigning and turning access off. RLS tests cover both.

## [Unreleased] — Workout designer

### Added
- **Workouts** page for mentors: shared exercise library (37 starters, add your own with a how-to and video link) and reusable workouts built from it (sets × reps, rest, coaching notes, reorder).
- **Workout plan** card on each client's page: pick a workout for each weekday, then customize that client's copy. Shows their recent lifts and personal records. Saving notifies the client.
- Client **Training** tab: today's planned workout as a set-by-set logger (weight and reps), with "last time" for each lift. Logging flags personal records and ticks today's workout commitment.
- Migration 25 seeds the starter exercise library. RLS tests for the library, templates, plans and set logs.

## [Unreleased] — Community unread badge

### Added
- Fix: client detail page no longer overflows the screen on phones.
- Fix: Command Center Priorities card no longer overflows the screen on phones; action buttons wrap.
- Red unread count on **Community** in the mentor menu, and a red dot on the phone menu button, when there are new Crew posts. Clears once you open Community.
- The client Crew tab badge is now red too, so "new" looks the same everywhere.

## [Unreleased] — Home-screen app fit

### Fixed
- Opened from the iPhone home screen, headers and side menus sat under the clock and camera. They now clear the status bar (safe-area padding on the client, mentor, onboarding and public headers and on slide-out menus).
- Demo weigh-ins were dated in UTC, so after 4 PM Pacific they landed on "tomorrow" (demo only).

## [Unreleased] — Push and email notifications

### Added
- **Push notifications** for everyone (clients, mentors, admin): turn on per device under Settings (client gear icon; mentor "My schedule"). Works on Android, desktop, and iPhone once BUILT DAILY is added to the home screen. Includes "Send a test".
- **Instant notifications** (push + short email, never the content): new direct message (both ways; one email per 30 min per conversation, push every time), mentor updated the client's commitments, goals, program week, shared notes or session summary (one per 2 hours), client asked for a check-in, client finished an assessment, new website application or contact message (to the admin).
- On/off switch for each on the Automations page. Client notifications follow the delivery mode (Preview sends client emails to the admin, push held until Live).
- "Update emails" switch for every user. App icons as PNG for the home screen and notifications.

### Changed
- About page: Corey runs the fastest-growing propane distribution company in Washington State.

### Fixed
- Flaky group chat photo test (re-picking the same file fired no change event).

## [Unreleased] — Automated reminders

### Added
- **Automations** (`/mentor/automations`, administrator only): delivery mode (Paused / Preview / Live), on/off and local send time per reminder, recent delivery history, and **Run now**.
- Reminder emails: morning commitments, evening check-in (only if not done), session reminder (~24h ahead), finish onboarding, assessment due, and the mentor's morning briefing (working days only; Saturdays and unavailable days skipped).
- Hourly job `/api/cron/automations` (bearer token from Supabase Vault), called by Supabase pg_cron. Every message is claimed once by idempotency key, so reruns never double-send.
- Client time zone respected; nothing goes out between 9 PM and 7 AM. Messages carry no check-in text, scores or notes.
- Clients can switch reminder emails off at **Settings** (`/client/settings`, gear icon); every reminder links there.
- Safety: all reminders ship off, and Preview mode sends client reminders to the administrator only, labelled with who they're for.

## [Unreleased] — Site header

### Changed
- Public site header stays pinned to the top while scrolling (translucent, blurred background).
- Phone menu closes when you tap outside it, press Escape, choose a link or change page.

## [Unreleased] — Financial dashboard

### Added
- **Finance** (`/mentor/finance`, administrator only; hidden from mentors' menu): collected (net of refunds, dated by payment) vs contracted-but-unpaid installments, failed payments, refunds; collected by month (12 months); revenue by program and by client; monthly recurring (0 until Brotherhood launches); lead → enrolled conversion and average client value; coaching workload from logged session minutes with a client-count calculator.
- Date filters: this month, last month, last 90 days, year to date, all time, or a custom range (business time zone).
- **Export CSV** (`/api/finance/export`): payments paid in the range plus everything still scheduled, pending or failed. Admin only, never cached, spreadsheet-formula safe.

### Fixed
- Flaky group chat photo test: it picked the file before the page hydrated.

## [Unreleased] — Body stats and progress photos

### Added
- Onboarding "Fitness readiness" now asks for date of birth, height and current weight (weight can be skipped with "I'd rather not share my weight").
- Client Progress tab: **Body stats** section with age, height, starting and current weight, weigh-in history, and **before & current photos** side by side. Clients upload photos (location data stripped), mark the before photo, share or unshare each with their mentor, and delete any photo. Photo storage consent is recorded on first upload.
- Mentor client file: **Body & progress photos** card with the same stats and the shared before/current photos.
- Photos are served only through `/api/progress-photos/[id]`, to the owner or, while shared, to their mentor/admin; everyone else gets 404. Weight stays hidden when the client turns weight tracking off.

## [Unreleased] — Apply for mentorship

### Added
- **Apply page** (`/apply`, "Talk to Corey first"): a one-minute form for people not ready to pay. Each application becomes a New lead worth $800 with a follow-up due today and a high-priority "Call {name}" task. Linked from the home page, every Enroll section and the footer.

### Fixed
- Conversion funnel: website contact messages no longer count as "contacted"; only outreach someone on the team logged does.

## [Unreleased] — Sales pipeline (CRM)

### Added
- **Pipeline** (`/mentor/pipeline`): Kanban board of every lead across all 11 stages, with drag-and-drop on desktop and a "Move to" menu on every card (phones, keyboard).
- Header stats: open leads, follow-ups due, open pipeline value, lead → enrolled rate; a conversion funnel (leads → contacted → discovery → enrolled) that counts each lead by the furthest stage it reached, using stage-change history.
- "Follow up today" strip, and a link on the Command Center when lead follow-ups are due.
- Lead page: editable details (all spec fields), stage picker, email/call/text links, activity log (call, email, text, meeting, note) that can set the next follow-up date, full timeline including automatic stage-change entries. Admin-only permanent delete with confirmation.
- Manual "Add lead" for referrals and DMs; website and enrollment leads keep arriving automatically.
- Seven fictional demo leads (demo mode only). Unit tests for funnel/follow-up/ordering, RLS tests (owner mentor and admin only; other mentors and clients see nothing), browser tests for add/log/move/drag and access.

### Changed
- Public site shows what clients walk away with (six outcomes across Mind, Body and Purpose) instead of the week-by-week outline. The detailed eight-week plan is only visible to enrolled clients.

### Fixed
- iPhone forms: date fields line up with the other fields, form text is 16px on phones so Safari no longer zooms in when a field is tapped, and pop-up forms only scroll up and down.
- Login after a password reset: the new-password screen now shows the account email (marked as the username), so iPhone/Safari saves the new password to the right account instead of autofilling an old one. Sign-in email is trimmed and lowercased; rate-limit errors say so.
- Mobile: the program photo on the home page no longer disappears on phones.


## [Unreleased] — Founder photography

### Added
- About page: full-width hero with the waterfront running photo, no frame, text over the image; Mentorship page now uses the training photo.
- Corey's photos on the home page, About and Mentorship pages (metadata and location data stripped, compressed WebP).

## [Unreleased] — Email link fix

### Fixed
- Password-reset, confirmation, sign-in and email-change emails now use one-time token links (`/auth/confirm`), so they work when opened on a different device or browser than the one that requested them.
- Email links open a "Continue" page and only use the one-time token when tapped, so Outlook Safe Links and other email scanners can no longer use up reset and welcome links.
- Admins with two-factor who reset their password are asked for their code, then returned to the new-password form.

## [Unreleased] — Launch pricing

### Changed
- Eight-week mentorship: regular price $1,600 shown crossed out; launch price $800 paid in full, 2 × $420 monthly or 8 × $110 weekly (migration 20, applied live). Shown on the home, Mentorship, FAQ and enrollment pages. Existing enrollments keep their agreed amounts.

## [Unreleased] — Sales tax on top of prices

### Added
- Prices are tax-exclusive. With `STRIPE_TAX_ENABLED=true`, Stripe Tax calculates sales tax from the billing address and adds it at checkout and to each installment; `STRIPE_TAX_CODE` sets the product tax code. Off by default.
- Enrollment form, Mentorship page and Terms say prices are before sales tax.

## [Unreleased] — Stripe review against Stripe's best practices

### Added
- Webhook handles `charge.dispute.created`, `radar.early_fraud_warning.created` and `checkout.session.async_payment_failed`: each raises one high-priority administrator task (migration 19). Failed delayed payments mark the application failed; nothing is provisioned.
- Checkout Sessions are tagged with `integration_identifier` so enrollment flows can be compared in the Stripe Dashboard.
- Setup docs recommend a Stripe sandbox and a restricted (`rk_`) key with only the permissions the app needs.

## [Unreleased] — Public site: legal and About pages

### Added
- Public pages: About Corey Mason, Our Philosophy, The BUILT DAILY Method, Private Mentorship (with pricing), FAQ, Contact.
- Legal pages: Terms of Service (including refund terms and group chat rules), Privacy Policy, and a Consumer Health Data Privacy Policy for Washington's My Health My Data Act. DRAFT wording, pending attorney review.
- Shared site header (with mobile menu) and footer (program, company and legal links, crisis notice) on every public page, including enrollment.
- Contact form: validated, honeypot, rate-limited per IP and throttled in the database; each message becomes a CRM lead and a high-priority task for the administrator. Message text is never logged.
- Enrollment terms checkbox now links to the Terms, refund terms, Privacy Policy and Consumer Health Data Privacy Policy.
- Mentor task list shows task notes (contact messages, enrollment details).
- Migration 18 (see DATABASE.md).

## [Unreleased] — Community group chat

### Added
- BUILT DAILY Crew, an iMessage-style group chat for clients and mentors (client "Crew" tab with unread badge; mentor "Community" page). Blue/gray bubbles with tails, grouped runs, timestamps after 15 quiet minutes, tapbacks (❤️ 👍 😂 ‼️ 🔥 💪), photo posts, copy, report, delete. Updates every few seconds while open.
- Opt-in: clients choose a display name (e.g. "Marcus R.") and accept the Crew guidelines. Other members see only that name, never profiles, goals or check-ins. Crisis numbers (988/911) on the join card and at the top of the chat.
- Photos: resized in the browser, then the server rejects anything that isn't a JPEG and strips EXIF/GPS, IPTC and comments before storing them privately. Served only to chat members through an authorised route.
- Moderation (mentor/admin): remove any message, review reports (each creates a high-priority task), mute 24h, remove/restore members; admin can close the room. Staff removals and moderation are audit-logged; message text is never logged.
- Migration 17 (see DATABASE.md), demo + seed chat history.

## [Unreleased] — Phase 3: Public self-serve enrollment

### Added
- Public enrollment (`/enroll`, "Enroll now" on the home page): applicants choose a payment option ($2,000 in full, 2 × $1,050 monthly, 8 × $275 weekly; prices come from the database), give their details, answer the onboarding "About you" and "Fitness readiness" questions, accept the non-clinical terms, then pay on Stripe Checkout. Hidden honeypot and a 5-per-10-minutes limit stop form spam.
- Automatic provisioning after payment (verified Stripe webhook `/api/stripe/webhook`): account invite email, client role, assignment to the default mentor, active enrollment starting the first Monday at least 3 days out, eight program weeks, payment schedule, CRM lead marked enrolled, and a "Welcome …: new enrollment" task for the mentor. Onboarding opens with step 1 done and the application answers pre-filled.
- Fixed installments: each paid invoice fills the next scheduled payment; at the agreed count the subscription is cancelled, and `cancel_at` is set at checkout as a backstop so it can never bill an extra period. Failed payments mark the installment failed, set the subscription past due and create one mentor task. Refunds are recorded against the payment.
- Webhook safety: signature verified, every event claimed once (duplicates return 200 without reprocessing), failures logged by event id and type only.
- Invite links land on `/auth/confirm` → "Welcome to BUILT DAILY" set-password screen → straight into onboarding.
- Live keys refused unless `BUILT_DAILY_ALLOW_LIVE_PAYMENTS=true`. Without Stripe + the Supabase service key, `/enroll` shows "Online enrollment opens soon".
- Demo mode: simulated checkout (`/enroll/checkout`) runs the same fulfillment code, then signs in as the new client.
- Migration 16 (see DATABASE.md).

### Fixed
- Enrollment email with a stray leading/trailing space (common with phone autofill) was rejected.
- `/enroll` was 2px wider than a phone screen (long pay button label).


## [Unreleased] — Phase 2: Core coaching experience

### Added
- Commitment builder (`/mentor/clients/[id]/commitments`): add/edit recurring or one-time commitments (checkbox, number, duration, written), pillar, targets, workout flag, start/end dates; end with undo; restart without counting the gap; excuse/reschedule any open day in the last 7 days; rest-day picker.
- Schedule history: editing a started commitment's days applies from today; past percentages never change (`habit_schedules` versions).
- Migration 8: clients can delete (undo) their own completions.
- Goals workspace (client `/client/goals`, mentor `/mentor/clients/[id]/goals`): create/edit goals (pillar, type, why, measurable outcome, target date, progress, status, primary), milestones (add/complete/remove), progress updates, mentor feedback (coach-only), weekly Big Three.
- Migration 9: `goal_updates` (append-only; clients post progress only, authors can't be spoofed).
- My schedule (`/mentor/settings`): working / off / unavailable days, workday hours, time zone, morning & afternoon review times, weekly prep day, session length, buffer, away message. Drives the Command Center review mode and snooze times.
- Migration 10: mentor settings writable by mentors/admins only (previously any signed-in user could create their own row).
- Weekly session workspace (`/mentor/clients/[id]/session`, "Session workspace" on the client profile, "Prepare" on the schedule): prep view (since last session, outstanding questions, reflections, goals & upcoming milestones, Big Three, training, commitments, last summary); 45-minute run-through with a 5-part segment timer; notes for the summary or private; assign commitments, update goals and create follow-up tasks mid-call; complete with logged minutes; editable summary draft (template, no AI, private notes never included) that the mentor approves before the client sees it. Meeting links only; nothing is recorded.
- Migration 11: `summary` note visibility so in-call notes stay coach-only until the summary is approved.
- Client onboarding (`/onboarding`, 10 steps): account, coaching agreement, privacy notice, coaching scope + communication boundaries (with 988/911), about you, fitness readiness (self-reported limitations prompt a "check with a qualified professional" acknowledgement), up to three baseline goals, training days + feature preferences (nutrition, weight, faith) + separate optional AI consent, weekly session booking from the mentor's real availability, program review. Clients can't reach the app until it's done; each agreement is recorded with its version; completion creates a "Review onboarding" priority for the mentor.
- Mentor side: Onboarding card on the Command Center (progress, next step; kept out of active-client stats) and an Intake card on every client profile (answers, schedule, consent status).
- Migration 12: onboarding responses, client self-update with completion guard, booking/availability/completion database functions.
- Demo: sixth fictional client, Alex Morgan, mid-onboarding.
- `BUILT_DAILY_DEMO_LOGIN_LIMIT` (default 30 per 10 min) so the e2e suite can sign in more often than the limiter allows.
- Self-assessments (non-clinical, 1–10 in eight areas): scheduled automatically when onboarding completes (baseline at program start, week 4, week 8). Clients get a card on Today when one is open, a 2-minute rating form showing their baseline for reference, and a Progress view comparing baseline / week 4 / week 8 with change since baseline (self-reported numbers only, no scores or interpretation; decreases shown neutrally). Mentors see the comparison, schedule and status on each profile and can complete one with the client on a call. Submitted assessments can't be changed.
- Migration 13: assessment completion rules and automatic scheduling.
- Program builder. **Template** (`/mentor/program`, admin only): edit each of the eight weeks' title, focus areas and items (lesson, assignment, action item, video, document; details and an https link; reorder, up to 20). Template changes apply to new enrollments; current clients keep their own copy. **Per client** (`/mentor/clients/[id]/program`, "Program" on the profile): customise any week, add private mentor notes, reset a week to the template; shows "Customised", done/total and the week's dates. **Client** (`/client/program`, linked from Today): the eight weeks with this week open; check off assignments and action items (no grading). The session workspace prep view shows this week's plan and progress.
- Migration 14: admin-only template writes, bounded week content, `week_item_completions`.

- Live Supabase: hosted project "Built Daily" set up (migrations 1-15, fictional demo data with a generated password, sign-up off, 12-character minimum password, TOTP MFA). `npm run test:live` checks cross-client isolation through the real API (20/20).
- Two-factor setup shows a typed setup key ("Can't scan?") next to the QR code, for setting up on the same phone.

### Fixed
- Live Supabase: signed-in users got "permission denied" on every table (newer projects no longer grant table access automatically). Migration 15 grants it explicitly; RLS still decides which rows. TRUNCATE is revoked from signed-in users. The local test database now mirrors hosted defaults, so this would fail locally.
- Two-factor setup: an abandoned or double-started enrollment left an unverified factor that blocked the next attempt ("Could not start enrollment"). Stale unverified factors are now cleared first.
- Client "Undo" on a commitment was a silent no-op under Supabase RLS (no client delete policy).
- Dev server no longer prints server-action arguments (check-in text, messages) to the terminal.

## [0.1.0] — 2026-12-14 — Phase 1: Application foundation

### Added
- Project: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind v4, Radix, Lucide, Recharts, zod, Supabase SSR.
- Design system: BUILT DAILY dark palette, typography, cards, badges, progress rings, charts, empty/loading/error states.
- Auth: Supabase password sign-in, reset, callback, admin TOTP MFA gate; HMAC-signed demo sessions; proxy gate; rate limits.
- Database: 7 migrations (60 tables, RLS on all, 121 policies, guard triggers, exclusion constraint against double booking, private storage buckets, 15 disabled automation defaults, feature flags all off).
- Mentor Command Center: stats, priority queue with done/undo/snooze/level override/message/profile, morning & afternoon review checklists, weekly prep, 7-day schedule, tasks, client overview (desktop table, mobile cards).
- Client profile (mentor): 14-day completion, pillar breakdown, goals, assessments, check-ins with acknowledge, private/client notes, status, messages.
- Client app: home with today's commitments by pillar, log/undo, evening check-in with mentor request, training, goals, progress, mentor messaging with non-emergency notice and crisis resources.
- Five fictional demo clients; `supabase/seed.sql` generator with date shifting.
- Tests: 23 unit, 16 RLS (real PostgreSQL), 18 e2e (desktop + mobile). Scripts for each.
- Docs: README, CLAUDE, PRODUCT_SPEC, ARCHITECTURE, DATABASE, SECURITY, ROADMAP, .env.example.
