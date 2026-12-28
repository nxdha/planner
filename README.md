# Nadha's 2027 planner

Plain HTML, no build step.

## 1. Supabase (sync and login)

1. Create a project at supabase.com.
2. SQL Editor: paste `schema.sql` and run it.
3. Authentication > Users > Add user: your email and a strong password, with auto-confirm on.
4. Authentication sign-in settings: turn off new sign-ups, so only you have an account.
5. Project Settings > API: copy the project URL and the publishable (anon) key into `config.js`. Never use the secret or service_role key.

## 2. Vercel

In this folder, run:

    npx vercel login
    npx vercel --prod

Accept the defaults. If it asks for a framework, choose Other. Or push the folder to a personal GitHub repo and import it in Vercel.

## 3. Install it

- iPhone: open the link in Safari, Share, Add to Home Screen.
- Android: open it in Chrome, menu, Install app or Add to Home screen.
- Mac: Chrome, install icon in the address bar. Safari, File, Add to Dock.

Sign in once on each device.

## Good to know

- Changes save on the device first and sync when online. If the same day is edited on two devices while one is offline, the last one to sync wins for that day.
- With `config.js` left empty the planner still works, but only on that one device.
- After editing files, run `npx vercel --prod` again.
