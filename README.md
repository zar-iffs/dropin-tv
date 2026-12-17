# DropIn TV

> **Status: finished, not actively developed.** DropIn TV works (v0.1.5 is the last release), but it is an Electron app, so the installer is about 106 MB and it takes about 300 MB once installed. For installing a single app, the Downloader app on the TV is simpler. DropIn TV is still useful for a checked install from a computer. Issues are welcome, but expect slow replies.

Put an app on your Google TV or Android TV from your computer. Download the app from its maker's official page, drop the file into DropIn TV, and it goes onto the TV. No codes, no file managers, no commands.

![Install screen](docs/screenshots/install.png)

Works on Windows, macOS and Linux. It does one job: installing apps. It does not remove apps, change your home screen or touch anything else on the TV.

## Is this the easiest way?

Not always. If you only want one app and have no computer handy, the Downloader app on the TV with the app's code is simpler, and Tuck-In TV's release page may list a code for it. DropIn TV is for when you have a computer and want a checked install: it compares the file's fingerprint with the official release, needs no extra app left on the TV, and handles apps that have no short code.

## Download

Get the installer for your computer from the [newest release](https://github.com/zar-iffs/dropin-tv/releases). Each release lists a `SHA256SUMS` file so you can check what you downloaded.

| Computer | File |
| --- | --- |
| Windows | `DropIn-TV-<version>-Windows-Setup.exe` |
| Mac (Apple chip) | `DropIn-TV-<version>-Mac-arm64.dmg` |
| Mac (Intel) | `DropIn-TV-<version>-Mac-x64.dmg` |
| Linux | `DropIn-TV-<version>.AppImage` |

### First time you open it

DropIn TV is a free hobby project and the installers are not signed with a paid certificate, so your computer will warn you once.

- **Windows:** SmartScreen says "Windows protected your PC". Choose **More info**, then **Run anyway**.
- **Mac:** if it says the app can't be opened, go to **System Settings > Privacy & Security** and choose **Open Anyway** next to DropIn TV.
- **Linux:** make the file runnable (`chmod +x DropIn-TV-*.AppImage`) and start it. On Ubuntu 24.04 and later, AppImages need `libfuse2t64` (`sudo apt install libfuse2t64`).

## How to use it

1. **Get the TV ready (once).** On the TV open Settings > System > About and press OK on "Android TV OS build" seven times. Then open Developer options and turn on USB debugging (or Wireless debugging). Keep the TV on, on the same network as the computer. The app shows these steps too.
2. **Connect.** DropIn TV lists the TVs it finds. Choose yours. The TV asks "Allow this computer?": choose Always allow. A TV that uses Wireless debugging asks for a one-time 6-digit pairing code.
3. **Install.** Drag the `.apk` file into the box, or press Choose files. Check the card, then press **Install on the TV**.
4. **Finish.** Switch debugging off on the TV. The app has a Check button for this.

Updating an app that is already on the TV keeps its data. If the TV has the same app signed by someone else, Android refuses and DropIn TV tells you to uninstall it on the TV first.

### Only install apps from the maker's official page

An app file can pretend to be anything. DropIn TV shows a green "Matches the official release" only for files whose fingerprint (SHA-256) is listed in an official GitHub release it knows about. Anything else gets an orange warning. Today the only release it knows is **Tuck-In TV** from [zar-iffs/tuckin-tv](https://github.com/zar-iffs/tuckin-tv), which also has a one-tap Install button that downloads it from that release, checks it against the release's `SHA256SUMS`, and refuses if it doesn't match.

## Privacy

No accounts, no analytics, no tracking. The app talks to your TV on your local network. It reaches the internet only to download Google's platform-tools once if you need pairing (`dl.google.com`, checked against a fixed SHA-256) to read the Tuck-In TV release on `github.com`, and to check this project's latest release for the About > Check for updates button (and once quietly at launch). It never installs an update by itself: it only tells you and links to the releases page.

## Why a computer, not a phone

Google plans to require developers to be verified before their apps can be installed on certified Android devices, starting in 2027. Installing from a computer over the developer connection is the route Google's published plans leave open for developers and power users, which is what DropIn TV uses. Rules like this change, so check Google's own announcement if it matters to you.

## Build it yourself

```
npm install
npm run dev        # the app, with hot reload
npm run fake-tv    # a pretend TV on 127.0.0.1:5556 to try it without a real one
npm test
npm run dist:linux # or dist:win, dist:mac, on that system
```

## Credits and licence

MIT licence, see [LICENSE](LICENSE). The TV connection code (an adb client written in TypeScript, TV discovery and pairing) comes from [wingedpanther/cleanmytv](https://github.com/wingedpanther/cleanmytv) by Vivek, also MIT; its licence is in [LICENSES/cleanmytv-LICENSE.txt](LICENSES/cleanmytv-LICENSE.txt). Thank you.
