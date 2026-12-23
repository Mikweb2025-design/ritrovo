# Ritrovo

Rooms, chat and video calls for Nextcloud, built around one idea: **the best meeting is the shorter one.**

[![Five people at the round table](docs/screenshots/hero.jpg)](https://github.com/Mikweb2025-design/ritrovo/releases/download/v0.2.0/ritrovo.mp4)

**[Watch the film (1:45)](https://github.com/Mikweb2025-design/ritrovo/releases/download/v0.2.0/ritrovo.mp4)**, recorded in the running app.

- **Groups.** Split the call, let each group work apart, and see what they all found when they come back.
- **Recordings one can read, and a poster of every meeting.** A ribbon per voice, decisions as pins, translation inside the browser.
- **Topics are drops.** Agree on one beforehand and it evaporates. The calendar entry gets shorter for everybody.
- **Call me when this starts.** Stay out until your topic comes up; Ritrovo rings you on any Nextcloud page.
- **Round table** with voices placed where people sit, light taken from the faces, and a sky that turns from night to dawn as time runs out.
- **Fair hands, silent round, catch-up for latecomers,** “nothing left needs you”.
- **Recording and a transcript with the right names,** because every microphone is written down on its own.
- **Minutes write themselves** and land in Files, in the mail and in Tasks.

## Install

Nextcloud 32 to 35, PHP 8.2 or newer. Unpack the release into `custom_apps` (or `apps`) and run:

```bash
occ app:enable ritrovo
```

Camera and microphone need https.

## Connections

If Nextcloud Talk is set up, Ritrovo reads its high-performance backend, STUN and TURN servers and uses the same ones. There is nothing to enter twice and nothing is changed for Talk. *Administration settings → Ritrovo → Test the media server* checks the whole way there and back. Own servers can be entered there instead.

Without a media server browsers connect directly (encrypted end to end), good for up to about six people. With one, everybody sends only once; media is then decrypted on that server.

If one person can not reach the media server, the whole call changes to direct connections so that nobody sits alone.

## Transcript and summary

Uses the speech recognition set up on your Nextcloud (task type `core:audio2text`), for example *Local Whisper*. Where the sound goes depends on that provider. It is deleted as soon as it has been written down. Everybody sees that the transcript is on and can leave out their own voice. A summary is only made when somebody presses the button.

## Keys in a call

`M` microphone, `V` camera, `H` hand, `C` chat, `D` decision, `T` task, `Q` question, `N` note, hold `Space` to talk.

## Development

```bash
npm ci
npm run build
npm test
bin/pack.sh
```

`tests/api_test.py` and `tests/e2e/*.mjs` run against a throwaway Nextcloud; `tests/speech` holds a speech recognition stand-in.

## Licence

AGPL-3.0-or-later. See [THIRD_PARTY.md](THIRD_PARTY.md).

This app was written with the help of AI (Claude) and tested against real Nextcloud servers.
