# Coffee POS

- `/` guests order and watch the board
- `/barista` you mark orders done (PIN)
- Android app: the barista screen, plus alerts for new orders. [Download the APK](https://github.com/bhavz95/Coffee-POS/releases/latest/download/coffee-pos.apk)

## Vercel setup

1. Import this repo.
2. Storage → add **Upstash for Redis** and connect it to the project.
3. Settings → Environment Variables → add `BARISTA_PIN` (6+ digits).
4. Redeploy.

Change the drinks in `public/menu.js`. Try it locally with `npm run dev`. Picked-up orders are kept in the `history` list in Redis.
