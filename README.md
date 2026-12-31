# Coffee POS

- `/` the board, for a TV: what's being made and ready, with a chime and voice (press the sound button once)
- `/order` guests order, on a shared tablet or their phones
- `/setup` edit the menu: drinks, sweeteners, and what's out
- `/barista` you mark orders done
- Android app: the barista screen, plus alerts for new orders. [Download the APK](https://github.com/bhavz95/Coffee-POS/releases/latest/download/coffee-pos.apk)

## Google speaker (optional)

In the Android app, tap the speaker icon and pick a Google Home speaker or group on the same Wi-Fi. It says "Order for Maya ready" when an order is marked done, as long as the app is running. Music that was playing restarts afterwards if its app allows it.

## Vercel setup

Import this repo. Nothing else to add: orders are kept in Vercel's built-in cache.
If the site asks guests to log in, turn off Settings → Deployment Protection.

Change the board's voice at the top of `lib/voice.js`. Try it locally with `npm run dev`. Orders clear, and numbers restart at 1, after a day without changes.
