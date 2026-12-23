# Changelog

## 0.3.1 – 2026-12-23

- Fixed: for people without an account the bar with the buttons lay over the pictures and the captions

## 0.3.0 – 2026-12-23

- Leaving or ending a call closes it at once, for you and for everybody else. Camera and microphone go off in the same moment; a recording and the last words are finished in the background
- New: “Add a Ritrovo video call” in the editor of the Calendar app, next to the button for Talk. The room takes its name, time and people from the event and follows when the event is moved, renamed or deleted
- New: every invitation also goes out by mail with the link to the video call: to colleagues and people without an account, when planning, for rooms without an event, and for everybody added later
- Events use the time zone of the host instead of UTC
- New: point at a shared screen. Hold the mouse button and a light in your colour runs across it for all
- New: barometer. Everybody puts their own face between two poles, and the room sees live how far it agrees; the result goes into the minutes with one click
- New: backgrounds for the camera. Slightly or strongly blurred, nine places that move by themselves (studio, library, sunny loft, winter night, northern lights and more) or a picture of your own. The outline of the person is found on your own computer, and until it is known the real room is not shown
- New: filters (warm, cool, black and white, film, dream, comic, neon), better light in dark rooms, and a glow around you while you speak
- New: invite everybody to the same place. Each one sits in another part of the same northern lights
- New: whoever leaves the chair is shown as “Back in a moment” by themselves (with a background)
- New: ten templates for meetings, and keep your own
- New: AI services. Administrators can connect IONOS AI Model Hub, Claude, OpenAI, Mistral, OpenRouter, Ollama or any service that speaks the same language, and choose which one listens and which one writes
- New: captions appear while somebody is still speaking, the language is recognised by itself, and translation also works in browsers without a translator of their own
- New: ask about the meeting (“What did I miss?”), and copy the transcript to take it to Claude with your own account
- Joining a call and changing between groups connects faster
- Surroundings need less of the graphics card

## 0.2.0 – 2026-12-23

- New: groups. Split a call at random or let people choose, with a task and a timer. Groups can ask for help, moderators visit and move people, results are shown to everybody afterwards and go into the minutes
- New: recordings one can read, with a ribbon for every voice, decisions as pins, the words beside them, “play only this person” and “skip the silence”
- New: captions and transcript in your own language, translated inside the browser
- New: a poster of the meeting, with a ring for every voice and a lamp for every decision
- New: surroundings (northern lights, under the sea, among the stars, rain on the window), a panorama view and confetti
- New: say which language you speak, put a wrong line right, and see that you are being heard
- Spoken sentences such as “Decision: …” or “Task: …” become entries in the minutes
- “Points” are now called topics and explain themselves
- Fixed: shared files, minutes and recordings could not be opened (“This file can not be shared here”)
- Fixed: captions did not show when speech recognition was slow, and quiet microphones were missed
- Fixed: a connection that got lost while somebody joined now starts over by itself

## 0.1.1 – 2026-12-23

- Fixed: calls could not start with current versions of Nextcloud Talk, which store the STUN servers as a list

## 0.1.0 – 2026-12-23

First release.

- Rooms with chat, files, reactions and replies; meetings with points and minutes
- Points settled beforehand evaporate, and the calendar entry gets shorter for everyone
- “Call me when this starts”: get rung only for your own topic
- Video calls with grid, speaker and round table view, screen sharing, guests with a lobby
- Fair queue of hands, silent round, catch-up for latecomers
- Recording into Files; transcript with names; summary on request
- Minutes as Markdown, by mail, and tasks for the Tasks app
- Uses the high-performance backend, STUN and TURN servers set up for Talk, with a test button for administrators
- English, German and Italian
