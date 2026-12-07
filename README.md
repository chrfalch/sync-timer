# sync-timer

A 30-second countdown timer for the SDK weekly sync. Planned as an Expo web app.

## Presenter script

In a long Notion page, the timer embed scrolls out of view. Shared in Google Meet, the room then cannot see the timer.

The presenter script keeps the timer in a corner of the window while the page scrolls. It needs the [Tampermonkey](https://www.tampermonkey.net/) browser extension. Open https://sync-timer-app.expo.app/sticky-sync-timer.user.js and Tampermonkey offers to install it.

The timer appears by itself on any Notion page whose title contains "Sync Meeting", so the page needs no timer embed. On other pages, choose **Show sync timer** in the Tampermonkey menu.

The bar on top of the timer has two buttons:

- **Move** (↻) puts the timer in the next corner, clockwise.
- **Hide** (−) shrinks the timer to a small "Show timer" button. The timer keeps running and still rings.

Drag the inner corner of the timer to change its size. The script remembers the corner, the size and whether the timer is hidden.
