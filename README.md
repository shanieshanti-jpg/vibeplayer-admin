# VibePlayer Game Manager

Private admin website for managing the games catalogue used by VibePlayer. It uses your existing Supabase project, `games` table, `game_admins` membership table, and private `game-files` Storage bucket.

## 1. Configure Supabase in Vercel

In Vercel → your project → Settings → Environment Variables, add:

- `VITE_SUPABASE_URL` = your Supabase project URL
- `VITE_SUPABASE_ANON_KEY` = your Supabase publishable key

Use the `sb_publishable_...` key. Never put a `sb_secret_...` or service-role key in this website.

After saving the variables, redeploy the project.

## 2. Deploy with GitHub and Vercel

1. Create a new GitHub repository named `vibeplayer-admin`.
2. Upload the contents of this ZIP (not the ZIP file itself) to the repository root.
3. In Vercel, choose **Add New → Project**, import `vibeplayer-admin`.
4. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.
5. Add the two environment variables above, then deploy.
6. In Vercel Project Settings → Domains, use `vibeplayer-admin.vercel.app` if available.

## 3. Sign in

Use the administrator email and password already created in Supabase Authentication → Users. The `game_admins` row and the RLS policies you created authorize this account.

## 4. Upload and publish

Choose **Add a game**, enter the details, select the APK, icon and screenshots, and save. New games are saved as drafts. Use the eye icon to publish. Publishing changes the database record; logging out does not remove published games.

## Important storage note

Your `game-files` bucket is private. This portal uploads using the signed-in administrator's Supabase session and your existing Storage RLS policy. For APK images, the dashboard currently uses public image URLs only as a convenience preview; private buckets do not serve those URLs publicly. The app should use authenticated signed URLs or a secure Edge Function for images and downloads.

The VibePlayer Android app must not use the Supabase service-role key. For public game downloads, deploy a Supabase Edge Function that verifies the game is published and returns a short-lived signed URL. Do not add an anonymous read policy to the private bucket.

## Existing Supabase schema expected

`public.games`: `id`, `title`, `description`, `category`, `version`, `package_name`, `icon_path`, `apk_path`, `file_size`, `screenshots`, `changelog`, `is_published`, `created_at`, `updated_at`.

`public.game_admins`: `user_id` referencing `auth.users(id)`.

Bucket: `game-files` (private).

If an upload fails because the file exceeds the bucket limit, increase the bucket's maximum file size in Supabase Storage settings within your plan's limits. Do not make the bucket public.

## Build locally

```bash
npm install
npm run build
```
