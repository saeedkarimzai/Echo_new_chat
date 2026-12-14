# Echo Legal & Safety Launch Checklist

**Status: NOT READY FOR PUBLIC LAUNCH.** This checklist is a working engineering and operations document, not legal advice or a compliance certification.

## Owner and legal setup
- [ ] Identify the operator's full legal name and legal capacity.
- [ ] Confirm whether a parent/guardian, business entity, or other responsible adult must be involved before operating the service.
- [ ] Choose the regions where Echo will be offered and obtain legal advice for those regions.
- [ ] Have a qualified Canadian privacy lawyer review the service and draft policies.
- [ ] Confirm a clear minimum-age rule and age/parental-consent process before accepting public signups.
- [ ] Add a monitored privacy, safety-reporting, and general contact address.
- [ ] Review the name and logo for trademark conflicts in Canada and any intended launch markets. A basic database search is not legal clearance.

## Privacy and data map
- [ ] Confirm Supabase project region, data subprocessors, backup behaviour, logs, and retention settings.
- [ ] Confirm GitHub Pages, jsDelivr, and GIPHY data handling and applicable terms.
- [ ] Verify exactly what network/diagnostic logs are collected by each provider.
- [ ] Set and document retention periods for accounts, messages, avatars, presence, logs, backups, and abuse reports.
- [ ] Implement verified access, correction, export, withdrawal, and deletion request workflows.
- [ ] Publish a final privacy notice that matches the actual implementation and provider settings.
- [ ] Obtain and record any required consent before optional or sensitive processing.

## Safety and moderation
- [ ] Implement user blocking and ensure blocked users cannot continue unwanted contact through supported flows.
- [ ] Implement report flows for profiles, messages, servers, and invites.
- [ ] Define staffed response procedures, escalation, evidence preservation, appeals, and urgent safety handling.
- [ ] Create clear rules for harassment, threats, spam, impersonation, scams, illegal content, and intellectual-property violations.
- [ ] Establish a process for copyright complaints and repeat infringers.
- [ ] Decide whether public server discovery is appropriate at launch and provide owner/user controls.
- [ ] Make sure moderation tools do not expose private data to unauthorized staff.

## Security verification
- [ ] Test database Row Level Security with at least two unrelated accounts.
- [ ] Verify users cannot read, edit, or delete other users' DMs.
- [ ] Verify server members cannot access data from servers they have not joined.
- [ ] Test storage bucket policies, avatar access, and upload limits.
- [ ] Audit every Supabase Edge Function for authentication, authorization, input validation, rate limits, and secret handling.
- [ ] Verify no service-role keys, provider secrets, or private credentials are committed or sent to the browser.
- [ ] Add rate limits and abuse controls for signup, friend requests, messages, invites, and GIF search.
- [ ] Add dependency update and vulnerability review procedures.
- [ ] Prepare a security incident and privacy breach response plan, including applicable notification obligations.

## Intellectual property and third parties
- [ ] Inventory all code, fonts, icons, logos, images, and other assets with their sources and licences.
- [ ] Obtain permission or replace any asset whose licence/ownership is unclear.
- [ ] Keep attribution and licence notices where required.
- [ ] Review Supabase, GIPHY, GitHub Pages, jsDelivr, and other provider terms.
- [ ] Do not use Discord logos, brand assets, proprietary artwork, or copy that implies affiliation or endorsement.
- [ ] Do not add a repository licence until the owner has decided what rights to grant to others.

## Release gates
- [ ] Replace every placeholder in the draft terms and privacy notice.
- [ ] Obtain legal review and approve final policy versions.
- [ ] Add in-app links and meaningful notice/consent where required.
- [ ] Complete security, moderation, and data-rights testing.
- [ ] Record who is responsible for ongoing privacy, moderation, security, and support.
- [ ] Only then consider a public launch.

## Known current product data flows
Based on the repository inspected for this draft: Supabase Authentication is used for accounts; Supabase database tables hold profiles, servers, memberships, friendships, channel messages, direct messages, and reactions; Supabase Storage is used for avatars; Supabase Realtime is used for messaging/presence; GitHub Pages hosts the static site; jsDelivr delivers the Supabase JavaScript library; and a Supabase Edge Function proxies GIPHY search. Confirm this against the live deployment and provider dashboards before relying on it.
