# Restaurant reviews

The restaurant detail modal uses Supabase Auth, Postgres and Realtime. Reviews
are public text, separate from editorial submissions, GitHub and admin login.
The feature is hidden when either public setting is absent.

1. Create a Supabase project. In SQL Editor run
   `supabase/migrations/001_restaurant_reviews.sql` once against that project.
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
