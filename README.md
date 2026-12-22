# Gravity Garden

A motion-controlled marble garden for Android phones. Static files only: no build step.
Three.js 0.170.0 loads from the jsDelivr CDN and is cached for offline play after the first visit.

## Play on your phone

Motion sensors only work on an `https://` address, so the folder needs to be hosted.
Any static host works. One no-code option is Netlify Drop (https://app.netlify.com/drop):
drag this whole folder onto the page and open the address it gives you. The result is public
to anyone who has the link.

Then, in Chrome on the phone:

1. Open the address, tap **Continue** and allow full screen.
2. Hold the phone comfortably and tap **Set neutral position**.
3. Try a few flicks on the meter, adjust sensitivity, then tap **Play**.
4. Chrome menu > **Add to Home screen / Install app**.

Progress is saved in that browser for that address. Changing address starts a fresh save.

## Play on this computer

    powershell -ExecutionPolicy Bypass -File serve.ps1

Open http://localhost:8123. WASD or arrows roll, Space jumps, Q/E turn the camera, Esc pauses.

## Tests

With the game open, run in the browser console:

    (await import('./tests.js')).run()

## Where to tune things

| What | File |
| --- | --- |
| Offline cap, crystal value, respawn time, upgrade and generator prices | `js/economy.js` |
| World layouts, themes, island and world prices | `js/worlds.js` |
| Flick threshold, tilt range and dead zone | `js/input.js` |
| Gravity, bounce, surface grip | `js/physics.js` |
| Music and sound effects (all synthesised) | `js/audio.js` |
