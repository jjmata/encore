# Encore

[Play Encore](https://encorekaraoke.club/) on desktop or in the Quest browser. Sing in **Bloom**, a flower-covered arena, or take the runway at **[Sunset](https://encorekaraoke.club/?stage=sunset)**, an open-air desert festival. Nod to set the crowd’s tempo. Encore runs in a WebGL 2 browser with optional WebXR support.

![Encore’s lyric monitor and microphone overlooking the crowd on the Bloom stage](docs/monitor.png)

## Try it

1. Open [encorekaraoke.club](https://encorekaraoke.club/) for phone pairing and VR, or download [index.html](https://github.com/jjmata/encore/raw/refs/heads/main/index.html) to play offline.
2. Start at low volume. Press **2** to stand at the mic and allow microphone access if asked. Use **[** and **]** to step through the sample lines on the monitor.
3. Open **Desk → Stage monitor** to paste your own lyrics or import a text file. The white line is the current cue. The pink line comes next.
4. Open **Mic** to adjust **PA level**, **Arena echo** and **Echo delay**. Your voice plays locally. Encore never records or uploads it.
5. Open **Desk → Videowall** to show a live camera or share a screen with optional audio. You can use it with or without a separate lyrics phone.

**Desk → Listen** loads an official Spotify or Apple Music player from a shared song, album or playlist link. Loading a player stops the mic and audience sound. Leaving Listen closes the player. For a performance, play music separately and use your own cues or mirror your phone. The player requires an internet connection and may offer only a preview.

## Stage microphone

In [the VR mixer experiment](https://encorekaraoke.club/?test=mixer) or [dev mode](https://encorekaraoke.club/?dev), **click the right thumbstick**. The mixer appears just to your right. Move the stick up or down to select PA level, Arena echo or Echo delay. Nudge it left or right for one percentage point or one millisecond, or hold to keep adjusting. Changes apply immediately and carry back to the desktop mixer. Click again and center the stick to resume turning and paging lyrics. Both grips still work while you mix.

Try **Echo delay** while singing. Start at **0 ms** for direct voice only, then try **6 ms** for a smaller room. The public game starts at **22 ms** with the original arena compressor. The slider sets the first reflection and scales the later echoes and decay with it. **Arena echo** controls how loud the reflections are.

The [PA experiment](https://encorekaraoke.club/?test=pa) and dev mode start at **6 ms** and adjust the direct voice level without compressor look-ahead. The headset, browser and audio devices can still add latency. Changing the slider leaves the mic running and keeps the selected height and mute state.

In [dev mode](https://encorekaraoke.club/?dev), select **Tab mirror** on the stage or in the mixing desk and choose your Spotify tab with the lyrics open. The browser needs a fresh selection each time sharing begins. Changing songs in the same tab keeps the mirror connected. The stage shows the video locally while the music stays in Spotify. Stop sharing to return to your previous lyric line. Protected content may appear blank.

Enter VR or choose **On stage**, **Runway** or **Desk → Go to mic** to start singing. The mic starts automatically. Allow browser access if prompted. If access is blocked, you can still explore the stage. Check site permissions and select **On stage** to retry. Opening **Mic** only shows the mixer.

The **left grip** cycles through five heights. The stand starts at full height and drops 6 inches (15.24 cm) per squeeze, down to 24 inches below the top. The fifth squeeze returns it to full height. The phone, LED ring and voice pickup move together.

Squeeze the **right grip** to mute or unmute. On desktop use **Mute** beside the mic settings or press **Shift + V**. The LED ring glows green when live and red when muted. Changing the mix, adjusting the stand and entering VR with a desktop mic preserve your mute choice. Encore silences the mic when the page or headset is hidden or tracking is lost. It resumes when you return unless you muted it. Exiting VR releases the mic.

Tab sharing pauses for up to 15 seconds and resumes if you return in time. Exiting VR ends sharing. Open **?** after VR to see mute toggles and a local report of shared video frames. If Quest stops sending the picture when you hide a window, try **Mirror phone** instead.

## Lead the crowd

Nod steadily three or four times. The pit bounces to your tempo and the stands sway, including the center section behind the front rows. Stop nodding and the crowd keeps time for two beats, then settles over three more.

When Encore detects a hop, some fans jump while others keep swaying. Nearby sections tend to respond first. A few people jump twice. Repeated jumps draw fewer responses until the crowd recovers. Only try a hop if you have clear space.

Both reactions run together, even with the mic off. Encore uses headset pitch and height locally. After leaving VR, open **?** to see the last detected tempo and jump count. Similar head movements can register as hops.

On desktop choose **On stage** or **Runway**, drag up and down to set the beat and press **J** to cue a jump. If the lights are paused, resume them to enable crowd movement.

## Soundcheck

The [public game](https://encorekaraoke.club/) includes both stages, phone pairing, Videowall, the regular mic and the crowd reactions. Both modes load the same assets. Bookmark [dev mode](https://encorekaraoke.club/?dev) to try every experiment, or [start at Sunset in dev mode](https://encorekaraoke.club/?stage=sunset&dev).

Select the flask to try one experiment in isolation. Switching reloads the game, stops the mic and clears unsaved lyrics. **Leave Soundcheck** returns to the public game. Each URL stands on its own, so opening a test never changes a later public visit.

| Link | What changes |
| --- | --- |
| [All experiments](https://encorekaraoke.club/?dev) | Enable YouTube, the VR mixer, the experimental PA and tab sharing. Desk opens on Phone after three seconds of inactivity. |
| [Original](https://encorekaraoke.club/?test=original) | Compare with the public settings while keeping the flask available. |
| [VR mixer](https://encorekaraoke.club/?test=mixer) | Click the right stick to adjust your microphone in VR. |
| [PA](https://encorekaraoke.club/?test=pa) | Try the alternate vocal processing and shorter echo. |
| [Mirror phone](https://encorekaraoke.club/?test=phone) | Start at the mic and open Desk on Phone immediately. |
| [YouTube](https://encorekaraoke.club/?test=youtube) | Share a local tab or window on the wide stage monitor, preview a playlist or pair a device. |
| [Tab mirror](https://encorekaraoke.club/?test=share) | Start at the mic with a dedicated monitor for Spotify or another tab. |

**Reading the report.** Focus losses count transitions to visible but blurred XR. Tracking gaps count interruptions to pose data while visible. Encore mic pauses count times the app suspended a live mic. Device mutes count mute events reported by the media track. Zero counts cannot rule out processing or hardware dropouts. The counters reset each session and stay on the page.

### Share YouTube from the headset

1. Play a video in YouTube on Quest. Open [the YouTube experiment](https://encorekaraoke.club/?test=youtube) or select **Desk → YouTube** in [dev mode](https://encorekaraoke.club/?dev). No phone or playlist link is needed.
2. Before entering VR, select **Share tab or window**. Choose the YouTube window if the picker offers it, or select a separate browser tab playing YouTube. Encore declines whole-screen capture.
3. Check for movement on the floor monitor, then enter VR. Audio and playback controls stay in YouTube. A paired Videowall camera can keep filming independently.

Quest may stop sending a picture when YouTube goes into the background. Some videos can also appear blank. Exit VR to end sharing and open **?** to compare the local frame counts in VR and in the switcher. If the picker or picture is unavailable, try the paired playlist option below.

### Play a YouTube playlist on the stage monitor

1. Open [the YouTube experiment](https://encorekaraoke.club/?test=youtube). Paste a YouTube playlist link with `list=PL…`. A watch link that includes the playlist also works. Single videos and automatic mixes are unsupported.
2. Choose **Preview here** to try the official YouTube player in Desk. This optional step stops the mic and audience. Leaving the tab closes the preview.
3. Choose **Pair for stage**. Open [the stage-code pairing page](https://encorekaraoke.club/phone/?direction=stage) on your phone, enter the code from Desk and check the four matching digits. On desktop you can open the pairing link in a second tab and share just that tab.
4. Select **Share screen** on the paired device. If you share your entire screen, notifications can appear on stage. Tap **Play** in YouTube, turn the phone sideways and keep the player visible. Check the picture in Desk before selecting **Go to mic** or entering VR.

The player starts the playlist fresh on the paired device. Music and playback controls stay there. Encore sends the playlist ID over the paired connection after you agree to share. The stage receives screen video only. Some videos restrict embedding or screen sharing. **Stop mirroring** or exit VR to disconnect. Regular phone pairing still uses the mic stand.

### Mirror an iPhone to the stage

1. Put both devices on the same Wi-Fi. Open [Encore](https://encorekaraoke.club/) and select **Desk → Phone** before entering VR.
2. On iPhone (Safari on iOS 27 or later), open [the pairing page](https://encorekaraoke.club/phone/) and tap **Show my QR code**. On Quest, tap **Scan phone QR**, allow the outward-facing camera, and hold the phone in front of it. The camera closes when the QR is recognized. The phone QR is valid for three minutes; camera frames are decoded locally, never recorded, sent or stored.
3. Check that both devices show the same four digits. If they differ, cancel. Turn on Focus to hide notifications. The headset can see everything on the shared screen.
4. Tap **Share screen**, choose **Share Entire Screen** and wait for the countdown. Check that the clock moves in the Desk preview. Select **Go to mic** to see your phone mounted on the stand. Leave Safari open, switch to your music app and open the lyrics. Keep the phone unlocked.
5. Play the music through the phone or its speakers. Enter VR on Quest. The virtual phone rotates with yours. The right grip still mutes the stage mic. Exit VR, select **Stop mirroring** or stop sharing on the phone to disconnect.

**Alternate direction (phone scans stage):** If a friend is controlling the phone while you cast to a TV, or your browser cannot access the outward-facing camera, select **Show stage QR instead** on the stage. Scan the stage QR with the phone (it opens the stage-code entry automatically), or open [the stage-code pairing page](https://encorekaraoke.club/phone/?direction=stage) directly. Select **Get pairing code**, enter the six digits on the phone, and confirm the four-digit match before sharing. This remains the direction for Videowall and the dedicated YouTube playlist link.

The [Mirror phone shortcut](https://encorekaraoke.club/?test=phone) opens Desk directly on **Phone**. Mirroring hides the floor monitor. Stop sharing to return to the previous line of your pasted or imported lyrics.

Once the four digits match, **Go to mic** keeps the phone connected even if Safari is still starting the video. Encore retries interrupted video frames during VR entry. Stopping the share, exiting VR or leaving VR fully hidden for 15 seconds ends the connection.

If the phone disappears, exit VR and open **? → Phone mirror** before starting a new pairing. The local report shows video uploads, preview errors, visibility changes and why the feed ended. It contains no pairing codes, images or lyrics.

Some apps may hide content or pause playback during sharing. Check the moving timer on the phone page or a nonprivate screen such as Clock to distinguish an app restriction from a connection problem. If pairing fails after an update, reload Encore on the stage and the phone, then request a fresh code. Check that the Wi-Fi allows direct connections between devices.

The phone requests screen video only. Encore does not request the phone mic, record the screen or access music accounts. Pairing needs an internet connection. PeerJS Cloud brokers the initial data connection, and Google STUN helps the browsers find each other. After pairing, Encore disconnects from PeerJS Cloud and negotiates the video over the paired channel. Encore uses direct WebRTC with no TURN relay. It can fail on isolated networks. Neither the pairing code nor the video is sent to Analytics.

### Use a phone as a stage camera

1. Open [Encore](https://encorekaraoke.club/) and select **Desk → Videowall**. If you also want lyrics on the mic stand, pair a different phone through **Desk → Phone** in either order.
2. On the camera phone, join the same Wi-Fi and open [Stage camera](https://encorekaraoke.club/camera/) or scan the Videowall tab’s QR code from a desktop. Select **Get Videowall code** on the stage and enter those six digits on the camera phone. The Phone and Videowall codes are separate.
3. Check the four digits match. Choose **Front** or **Rear**, tap **Start camera** and allow camera access. Aim the phone sideways at the performer and keep its page visible and unlocked. Check the framing in the Desk preview.
4. Select **Go to mic**, enter VR and look behind you. On desktop, use **Balcony** to see the video wall. Encore skips wall drawing and texture uploads when the wall is out of view. The camera connection keeps receiving video so the screen is ready when you turn around.

The camera sends video only. Music playback and the Quest microphone work as before. **Stop Videowall** ends just that feed. Stopping the lyric mirror leaves the camera running. Leaving VR stops both. Open **?** after a session for separate local video reports.

### Share a screen with optional audio

1. On the stage, choose **Desk → Videowall → Get Videowall code**. Open [Videowall](https://encorekaraoke.club/camera/) on the same Wi-Fi in the Chrome profile playing YouTube. Enter the six digits and check the four-digit match.
2. For music, check **Include audio** before selecting **Share screen**. Under **Chrome Tab**, choose the video title and enable **Share tab audio**. If an installed YouTube app is missing from the list, open the video in a regular Chrome tab. A shared window can include sound from other tabs or apps. Check what the picker offers.
3. Check the preview and **Video + audio** status on stage. If prompted, select **Play audio**. Set **Videowall volume** before entering VR. Leave the sender open and control playback on the computer. Encore asks Chrome to silence local tab playback, but some sources still play on the computer.

When you share with audio, the wide stage monitor beside the mic also shows the video. Both screens use the same feed and the music plays once. In **Desk → Videowall**, turn off **Show on stage monitor** to return to your lyrics, or turn it on for a video-only feed. A separate phone or tab mirror takes priority until you stop it.

The sender never requests a microphone. The shared sound travels alongside the picture over the paired WebRTC connection. Music keeps playing when you turn away from the wall or mute the stage mic. **Stop Videowall** or exit VR to end both tracks.

Screen sharing defaults to video only. If you select **Include audio** and the browser returns no audio track, Encore releases that capture and keeps the pairing open. Select **Share screen with audio** again to retry, or uncheck **Include audio** to send just the picture. If the checkbox is missing, reload both pages and pair again. Protected media may appear blank and full-screen shares can show notifications.

## Hosting Encore

Serve the root `index.html`, [phone/](phone/) and [camera/](camera/) from the same directory on any HTTPS host. The default build works at a domain root or in a subdirectory. Pairing links and QR codes use the directory of the current page and omit query parameters and fragments. No external QR service is used.

For link previews, serve [encore-stage.jpg](encore-stage.jpg) alongside the game. The build uses `CNAME` for absolute preview URLs on all three pages. To host elsewhere, set `ENCORE_PUBLIC_URL` to your public HTTPS directory (for example, `https://example.org/live/`) when building and checking. Edit each page’s title and description above the generated preview block. These settings leave pairing links unchanged.

To point the phone and camera at another public installation, edit `window.EncoreConfig` in [src/config.js](src/config.js) and rebuild. For a standalone deployment, the same block is near the top of the built HTML. For example, set `baseUrl` to `'https://example.org/live/'` to pair at `/live/phone/` and `/live/camera/`. Leave it empty for automatic detection. An invalid or insecure override falls back to the current directory. A localhost preview needs a public HTTPS override for scannable codes.

The `soundcheck` setting allows explicit test links on hosted builds. Set it to `false` to ignore all experiments. Unknown tests use the public settings. Anyone with the link can try these features. Opening the single file offline keeps the regular stage available without pairing or tests.

## Traffic measurement

Analytics is off by default in both public and dev mode. To enable it on your deployment, set `analyticsSite` to your exact HTTPS directory with a trailing slash and `analyticsId` to your GA4 web stream’s measurement ID in [src/config.js](src/config.js). Rebuild the game. Leaving either setting empty disables measurement.

Only the configured directory and its `index.html` can show the consent prompt. Encore loads Google Analytics after you opt in. You can decline or keep playing without choosing. **? → Reset cookie choice** turns off measurement and clears Encore’s analytics cookies.

Each event includes an `encore_device` category inferred from the browser. Quest includes the headset’s regular browser window. Desktop includes PCs that may drive a headset. Mobile includes tablets. Unrecognized browsers fall under Other.

| GA4 event | When it counts |
| --- | --- |
| `page_view` | The hosted page loads with consent or the visitor opts in. |
| `vr_entered` | The first visible immersive frame renders successfully. |
| `mic_enabled` | Mic capture and live monitoring start successfully. |
| `vr_with_mic` | A visible immersive frame renders with a live, enabled, unmuted mic. |

Each event fires at most once per page load. For a device breakdown in GA4, register `encore_device` as an event-scoped custom dimension called **Encore device**. In Explore, compare **Total users** by **Encore device** and **Event name**. One person on multiple browsers can count more than once. Mic use indicates an enabled microphone, not whether anyone sang.

Encore sends no audio, mic levels, song selections or lyrics to Analytics. It strips page query parameters and limits referrers to their origin. Keep enhanced measurement off in the web stream to avoid collecting link clicks and form interactions. [How Google uses data](https://policies.google.com/technologies/partner-sites).

## Sunset

[Start at golden hour](https://encorekaraoke.club/?stage=sunset) or [preview the final blue dusk](https://encorekaraoke.club/?stage=sunset&time=dusk). These query parameters also work on other hosts and in the standalone file.

Push the right stick **up for Sunset** or **down for Bloom**. Center the stick between gestures. In the mic mixer the stick adjusts the mix. If you display lyrics you supplied, it pages the lines instead. Hide those lyrics to resume switching. Phone mirroring leaves the switch available. On desktop, press **T** or select the current venue name.

Sunset fades into blue dusk over three minutes of active stage time and holds there. Pausing the lights, opening the desk on desktop or visiting Bloom pauses the transition. Returning to Sunset resumes it. Reload the golden-hour link to start over. Switching preserves your microphone, height setting and paired displays. If the other stage has no floor under you, you return to the mic.

## Controls

| Action | Desktop | VR |
| --- | --- | --- |
| Walk | W A S D | Left stick |
| Look or turn | Drag or arrow keys | Head tracking or right stick sideways |
| Change position | 1 balcony, 2 mic, 3 runway, 4 overhead | Left trigger switches between mic and runway |
| Change venue | T | Right stick up for Sunset, down for Bloom |
| Change lighting | L | Right trigger |
| Previous or next line | [ or ] | Right stick up or down while your own lyrics are displayed |
| Cycle mic height | G | Left middle-finger grip |
| Open or close mic mixer | V | Click right thumbstick in the VR mixer experiment |
| Adjust mix | Drag the sliders | In the VR mixer experiment, up/down selects and left/right adjusts |
| Mute or unmute | Shift + V | Right middle-finger grip |

For a headset, open the page over HTTPS in a WebXR browser. Prepare your lyrics and select **Enter VR + mic**. If the button is missing, open **?** for the browser’s VR status.

## Revisions

The [Encore rebrand](https://github.com/jjmata/encore/commit/6edf9818bdbdb68c4cebd0469d2d1baa690a54af) preserved the original project's history. Bloom remains the name of the flower-covered stage. The first four playable commits preserve the original stage, Quest support, live microphone and mixing desk builds in order. Each includes the matching source and a standalone game at the same path.

## Development

The root [index.html](index.html) is the playable single-file build. Its scripts, styles and eight WebP textures are embedded. Edit [src/](src/) and rebuild with Node.js 18 or newer. No packages are required.

```sh
node scripts/build.mjs
node scripts/check.mjs
```

GitHub Pages publishes the root of `main` at [encorekaraoke.club](https://encorekaraoke.club/). Develop on that branch and gate new experiments in [src/lab.js](src/lab.js). Keep the public URL working without a flag. To release an experiment, make the behavior standard, retire its shortcut and update both modes’ tests.

The check command parses the game, the companion pages and their JavaScript, verifies the build matches the source and runs every `scripts/test-*.mjs` suite. It boots the bundled HTML for both stages in public and dev modes with simulated browser and WebGL APIs. Check changes to headset interaction on Quest as well.

Enable the local Git hook once per clone with `git config --local core.hooksPath .githooks`. It checks a temporary copy of the exact commit being pushed to `main` and blocks the push on failure. If Git cannot find Node on its path, set `git config --local encore.node /absolute/path/to/node`. The hook only runs in configured clones. GitHub Pages uses its built-in branch deployment.

Phone mirroring needs [phone/](phone/). Videowall uses [camera/](camera/) and the shared code in [phone/](phone/). The [PeerJS 1.5.5 browser build](phone/peerjs-1.5.5.min.js) comes from the peerjs npm package, distributed under the [MIT license](phone/peerjs-LICENSE.txt). The main stage loads this library only when pairing is requested. Local tab and window sharing work without PeerJS. Reverse phone pairing uses the local [jsQR 1.4.0 decoder](src/vendor/jsQR.js) ([Apache 2.0 license](src/vendor/jsQR-LICENSE.txt)), loaded only while scanning.

Commit the source and rebuilt HTML together. To try an older version, select a commit in the [game file history](https://github.com/jjmata/encore/commits/main/index.html) and download its raw `index.html`.

The standalone build includes [qrcode-generator 2.0.4](src/vendor/qrcode.js) by Kazuhiko Arase. Its MIT license is included with the code.

## License

Encore is available under the [MIT License](LICENSE). Third-party players, music and any lyrics you supply remain subject to their respective terms and rights.
