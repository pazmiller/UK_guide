# Restaurant reviews

The restaurant detail modal uses Supabase Auth, Postgres and Realtime. Reviews
are public text, separate from editorial submissions, GitHub and admin login.
The feature is hidden when either public setting is absent.

1. Create a Supabase project. In SQL Editor run
   `supabase/migrations/001_restaurant_reviews.sql` once against a new project,
   then run `supabase/migrations/002_restaurant_review_ratings.sql` once before
   deploying the star-rating UI. If the first migration was already applied,
   only run the second. Existing text-only reviews keep their content and
   remain unrated until their authors update them.
2. Enable Google in Authentication providers. Create a Google Cloud OAuth
   **Web application** client, registering the callback URL displayed by
   Supabase in Google. Store the Google client ID and secret in Supabase only.
3. In Supabase Authentication URL Configuration set the production Site URL.
   Allow the exact URLs `https://YOUR-SITE/member/callback` and, for development,
   `http://localhost:3000/member/callback`. Use a separate project for public previews.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   in local and Vercel environments. Restart local development or redeploy.
   Never substitute a service-role or secret key.
5. Open the same restaurant in two browser profiles. Sign in with Google in
   one, reopen the restaurant, post a review, and edit it. Verify the other
   profile updates without refreshing, another restaurant remains unchanged,
   signing out removes the editor, and the original admin login still works.
   Only public review text is requested for display; no profile or email is shown.

## Member workspace (`/member`)

Signed-in members open `/member` from the account button in the navbar. It shows
their contributions (with the review stage read from the GitHub issue), their
restaurant reviews, and a private profile (handle, gender, seeking, contact).

Before deploying the member artwork UI, run `supabase/migrations/004_member_art.sql`
once in Supabase SQL Editor after migration 003. It expands the handle constraint
without changing the unique index and creates two private WebP buckets. Keep them
private and check for any other broad policies on storage.objects. No service key is needed.
Then run `supabase/migrations/005_member_cover_frame.sql` to read the authenticated
member's cover framing from Storage object metadata. Old covers default to centered.
Before deploying the gallery run `supabase/migrations/006_member_gallery.sql` once.
It preserves `<user-id>/image.webp` for the avatar and first artwork, adds only
`image-2.webp` and `image-3.webp` under that user's member-art folder and one
`<user-id>/image.webp` in private member-backgrounds. The member_image_frames
RPC returns the signed-in user's slots and framing, not the images themselves.
With all five slots occupied the maximum upload footprint is 4 MB per member.
Verify with two accounts: A can replace its images and see them after reload;
B must not be able to read, replace or delete A's objects. Remove stored images
before deleting a member's Auth account.

1. Run `supabase/migrations/003_member_workspace.sql` once after 001 and 002.
2. Profile rows are readable only by the owner. The optional directory below
   exposes selected fields through authenticated RPCs only.
3. Only contributions sent while signed in are listed. The contribution form
   forwards the member's Supabase access token, and the API records the new
   issue number as that member, so no service-role key is needed. Recording is
   best-effort: a failure is logged and never blocks the submission.

## Member directory

After 006 run `007_member_profile_choices.sql` and `008_member_directory.sql` in order.
No new environment variables or public buckets are needed. The directory is
visible by default for new profiles after running `009_member_visibility_default.sql`.
Run `010_member_visibility_groups.sql` before deploying grouped visibility.
New profiles default to discoverable with background and artwork enabled, reviews off.
Existing visibility stays unchanged until the owner saves via 设置 / 编辑资料 → 资料可见范围.
Discoverable cards show handle, avatar, city, gender, seeking and like count.
The app synchronizes reduced WebP copies of enabled image groups on visibility
save and image changes. Hiding preserves preferences and likes; re-enabling
refreshes the images. Private storage paths and voter lists are never shared.

Check with two accounts: before publishing neither sees the other; after A
publishes, B can open the card and like/unlike it, and A can refresh to see
the total. After A hides it, a new search, detail lookup or like must not
return the card. Already viewed images cannot be recalled from another device.
