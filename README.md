# Echo

**Live site:** https://saeedkarimzai.github.io/Echo_new_chat/


A Discord-inspired browser chat app built with HTML, CSS, JavaScript, and Supabase. No Node.js or build step is required.

## Features in this repository

- Email/password sign-up and login
- Profiles, usernames, avatar uploads, and online presence
- Servers, text channels, and real-time messages
- Friend requests and accepted-friend lists
- Private direct messages between accepted friends
- Message search, emoji, reactions, and searchable GIPHY GIFs in server chat and private DMs

## One-time Supabase setup

1. Open the Supabase project configured in `app.js`.
2. If the project is paused, restore it in the Supabase dashboard first. Database setup and live chat cannot work while it is inactive.
3. Open **SQL Editor**.
4. Run the complete `COMPLETE-SETUP.sql` file from top to bottom. It creates the tables, indexes, profile trigger, storage bucket, Realtime publication entries, and row-level security policies required by the current client. Its security-definer helper functions live in the non-exposed `private` schema. Keep `private` out of Supabase's exposed Data API schemas. The older partial SQL files are deprecated; do not run them.
5. In **Authentication → URL Configuration**, add your GitHub Pages URL to the allowed redirect URLs.
6. Enable email/password authentication. Email confirmation can remain enabled.
7. In **Storage**, confirm the `yapper-avatars` bucket exists. The setup script creates it.
8. In **Database → Replication**, confirm the app's Realtime tables are enabled if your project does not apply publication changes automatically.

The browser uses a Supabase publishable key. That key is designed to be public; never put a `service_role` key or any secret in `app.js`. The database is protected by RLS, not by hiding the publishable key.

## Deploy with GitHub Pages

In GitHub, open **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/(root)`, then save. The site is static and does not need Node.js.

## Join and discover servers

Open **Join** in Echo to browse the public community directory, search by server name, and filter by category. Server owners control whether their server appears in discovery from **Server Settings → Public server discovery**. Servers are private by default. Owners can also create invite links for private or unlisted servers; people can paste the link or invite code into the Join page.

The `server_discovery_directory` migration adds the discovery fields and permission-checked join/list RPCs. It is included in `COMPLETE-SETUP.sql` for new installs and is also available separately as `SERVER-DISCOVERY-SETUP.sql` for existing installs.

## Troubleshooting

- **Site loads but login/chat fails:** check that the Supabase project is active and that the URL/key in `app.js` match it.
- **Database table or policy errors:** rerun `COMPLETE-SETUP.sql` in SQL Editor.
- **Realtime is not updating:** enable the listed tables in the Supabase Realtime publication.
- **Avatar upload fails:** confirm the `yapper-avatars` bucket and storage policies exist.

GitHub Pages is public. Never commit passwords, service-role keys, private TURN credentials, or other secrets.


## Domain note

The old `yapper.chat` custom-domain mapping was removed because that domain resolves to an unrelated Yapper business. Use the GitHub Pages URL above unless you configure a domain you own with the required DNS records.


**Important:** GitHub commits do not apply SQL to your live Supabase project. Back up an existing database, then review and run `COMPLETE-SETUP.sql` in Supabase SQL Editor. Keep the `private` schema out of the exposed Data API schemas.


Group-chat and voice-call features were removed from the current Echo interface. Existing legacy group/voice tables are not dropped by the setup script, but direct client access is revoked; private one-to-one messages remain available between accepted friends.


## GIF search

The GIF picker uses a Supabase Edge Function named `giphy-proxy`. The GIPHY API key stays on the server and is never stored in browser local storage or committed to this repository.

One-time setup:
1. Create a GIPHY Web API key at https://developers.giphy.com/dashboard/.
2. In the Supabase project, open **Edge Functions → Secrets**.
3. Add a secret named `GIPHY_API_KEY` and set its value to the GIPHY key.
4. Refresh Echo. The GIF buttons in server chat and private DMs use the same server-side key.

The Edge Function requires a signed-in Supabase session and requests PG-13-rated GIFs. If the secret is missing, GIF search returns a setup error. Selected GIF URLs are stored in the existing message content, so no database migration is required.

## Echo Test Bot

The **🤖 Test bot** button adds a dedicated authenticated bot account (`yapper_test_bot`) to the selected server. It is created automatically on first use by the `yapper-test-bot` Edge Function; the browser never receives the service-role key.

Commands in a channel:
- Mention `@yapper_test_bot` for a reply.
- `!testbot help` shows available commands.
- `!testbot ping` checks request/reply delivery.
- `!testbot test` sends three real database messages with short pauses to exercise Realtime delivery.

The function requires a signed-in user who is already a member of the selected server. It uses the Supabase Edge Function's server-side `SUPABASE_SERVICE_ROLE_KEY` environment variable to create and manage the dedicated bot identity. No SQL migration or manually created bot password is required.



## User safety tools (requires a Supabase migration)

The DM header includes **Block/Unblock** and **Report** controls. The SQL migration is not applied automatically by GitHub.

Before enabling it:
1. Use a separate non-production Supabase project.
2. Confirm that the project's schema matches the prerequisites in `COMPLETE-SETUP.sql`.
3. Review the complete `SAFETY-TOOLS-SETUP.sql` migration.
4. Apply it only to that non-production project, then test with two separate accounts.
5. Verify block persistence, both directions of DM denial, message-read denial, realtime behavior, and report submission.

Blocking removes the existing friendship and uses row-level security to prevent either participant from reading or sending direct messages. Unblocking does not automatically restore the friendship; a new friend request is needed.

Reports are stored in `public.user_reports`. The moderation dashboard is introduced separately by the draft moderation PR and requires `CEO-SETUP.sql` and `MODERATION-DASHBOARD-SETUP.sql` in the documented order. A stored report is not proof that a human is monitoring or reviewing it. Do not advertise staffed moderation until an operator, monitored contact channel, and response process are actually in place. Never run these draft migrations against the live project before independent review and authorization.

## Legal and safety review (draft)

The repository includes draft Terms of Service and a draft Privacy Notice under \`legal/\`, plus a launch checklist. **These are working drafts, not final legal documents and not proof of compliance.** They intentionally contain placeholders for the operator's legal name, monitored contact addresses, effective date, provider regions, retention periods, age policy, and jurisdiction. Do not treat them as approved or invite the public based on them.

Before public launch:
1. Complete every item in \`legal/LEGAL-SAFETY-LAUNCH-CHECKLIST.md\`.
2. Verify the drafts against the actual deployed app, Supabase project settings, provider contracts, data retention and support processes.
3. Have a qualified lawyer familiar with Canadian privacy and technology law review the service and policies, including age/parental-consent requirements and any other regions where Echo will be offered.
4. Do not add a repository licence until the owner has deliberately chosen what rights to grant to others. Confirm ownership/licensing of every third-party asset and dependency.
5. Complete two-account authorization testing, moderation/reporting workflows, account/data deletion processes, and a security incident response plan.

The current UI links to these pages with explicit draft labels. They must be replaced with approved final notices before public launch.


## Admin moderation dashboard (draft)

The moderation dashboard is part of the existing CEO control panel and is available only when the signed-in account is present in `public.admin_users`. The browser UI is not the security boundary: Supabase row-level security must be installed before report review works.

Required SQL order (GitHub does not apply these migrations):

1. Run `COMPLETE-SETUP.sql`.
2. Run `CEO-SETUP.sql` to create the admin verification function and admin table.
3. Run `SAFETY-TOOLS-SETUP.sql` to create block and report tables.
4. Run `MODERATION-DASHBOARD-SETUP.sql` to grant the verified CEO role report-review access and create the moderation activity log.

The migration grants admins access to report records and the ability to update only the `status` column. It does not grant access to private direct-message contents. Moderation actions are recorded in `public.moderation_actions`. Test with separate ordinary and admin accounts before production use. Do not run these migrations against production until the schema, policies, and admin identity have been reviewed.

This is an initial review queue, not a complete trust-and-safety operation. It has no automated alerting, appeal workflow, evidence-retention policy, staff roles, or service-level response guarantee. Report status changes and notes are audit logged, but reports still require a human reviewer.


## Account session security (draft)

The Account Settings → Devices page includes a **Sign out all devices** action. It uses Supabase Auth global sign-out to revoke refresh sessions across devices. Access tokens that have already been issued can remain valid until their configured expiry, so this is not an instant cancellation of every in-flight request.

The existing email update, password update, password-reset email, and current-device sign-out controls remain unchanged.

Account deletion is not automated in this version. Do not promise users that deleting an account immediately erases every message, report, backup, or provider record. Before launch, implement a verified deletion-request workflow, define retention exceptions and timelines, and test the full process with Supabase Auth and database records. No account deletion or production database migration is performed by this PR.
