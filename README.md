# Coffee POS

- `/` guests order and watch the board
- `/barista` you mark orders done
- Android app: the barista screen, plus alerts for new orders. [Download the APK](https://github.com/bhavz95/Coffee-POS/releases/latest/download/coffee-pos.apk)

## Speaker

In the Android app, tap the speaker icon and pick a Google Home speaker or group on the same Wi-Fi. It says "Order for Maya ready" when an order is marked done, as long as the app is running. Music that was playing restarts afterwards if its app allows it.

## Vercel setup

Import this repo. Nothing else to add: orders are kept in Vercel's built-in cache.
If the site asks guests to log in, turn off Settings → Deployment Protection.

Change the drinks and sweeteners in `public/menu.js`. Try it locally with `npm run dev`. Orders clear, and numbers restart at 1, after a day without changes.
