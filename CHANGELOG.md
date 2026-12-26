# Changelog

## 0.30.1
- Fixed: meeting notes and scrolls were still mailed to accounts that an administrator had switched off
- Fixed: opening a conversation while the line was down ended in an empty page; now it stays and tries again by itself
- Fixed: text was lost when a conversation was left or the app closed while a message, a file or a recording was on its way; drafts now survive closing the app
- Fixed: a recorded meeting could not be saved, and was deleted after a week, when the room had a very long name in letters such as Cyrillic or Chinese; long file names no longer lose their ending
- Fixed: closing the door while the camera was still starting put you into the call all the same
- Fixed: a topic everybody agreed on stayed open when the last person without an answer had left the room, and one remark could bring a settled topic back
- Fixed: a video message for a topic was lost when that topic began while you were recording it
- Fixed: two quick clicks could invite twice, send a mail twice or open two rooms
- Fixed: Escape in the list of names threw a whole plan away; now the app asks first
- Fixed: a meeting that had begun could still be called off, and one could be planned in the past
- Fixed: editing and deleting a message in the same moment kept the deleted text on the server
- Fixed: “In a call” went away when one of two devices left the call
- Fixed: a well inside a thread lost its thread when messages disappear after a time
- Fixed: on the two days a year when the clocks change, the start page showed the wrong hours
- Fixed: joining on one tab stops the ringing on the others, and a quiet livestream no longer lowers the next meeting
- Fixed: scrolling up in a long conversation showed the wrong place for a moment when older messages came in
- The number on the icon of the installed app follows what you have read, also while the app is closed
- On a phone, back leads from a conversation to the list and closes what lies on top
- Faster: the start page searches all calendars once a minute instead of every twelve seconds
- Faster: the constellation of a call draws only when something moves, and sound is switched off when nobody uses it

## 0.30.0
- New: a list for everybody in the chat. Tick things off together, see who did what, add what is missing
- New: twelve seals of wax that say what one often says with one touch
- New: take a message back right after sending it, without a trace, and the text is back in the field
- New: send without a sound, for messages that can wait until morning
- New: your own phrases; type / to find them
- New: three suggested answers from the AI, only when you ask for them
- New: folders for conversations, each person their own
- New: a click on “edited” shows what a message said before; deleting the message deletes that too
- New: select text while writing and a small bar makes it bold, slanted, struck out, code, a list or a quotation
- The app on your phone begins with the chat, and goes on in the conversation you had open a moment ago
- On a phone Enter makes a new line, the arrow sends
- Fixed: whoever locked the phone or changed the tab right after writing was not told of the answer
- Fixed: messages of more than 8000 characters were cut without a word; now the app says so and keeps the text
- Fixed: a voice message or a file from Nextcloud sent as a reply lost what it replied to
- Fixed: a scheduled message went on waiting above the field after it had been sent, and could be sent twice
- Fixed: old search results and links in long conversations were said to be gone
- Fixed: deleting a message took everybody’s notification of that conversation away
- Fixed: results, mentions, stars and pins inside a thread now open the thread; an open thread stays where you read
- Fixed: “@Max Miller” also called Max, and so did a mail address
- Fixed: reminders for messages that will have disappeared by then are refused instead of forgotten
- Fixed: windows put the cursor on the cross instead of the first field, where Enter closed them
- Faster: a reaction far up in a conversation no longer loads its whole past again

## 0.29.3
- Fixed: a damaged or hostile Excel file could freeze the chat of everybody who saw it
- Fixed: calling off a meeting that is in no calendar told people invited by mail nothing; now they get a mail. Members hear of it even when the room is deleted with it
- Fixed: a renamed meeting got its old name back from the calendar; the new name now goes to everybody’s calendar
- Fixed: notifications and links about an answer in a thread said that the message was gone; now they open the thread
- Fixed: whoever joined a chat group later heard only what concerned them and found the whole past unread
- Fixed: with disappearing messages, the first message of a thread could vanish before its answers, and a message that ended took the notification of a newer one with it
- Fixed: “Your topic is up” and tasks stayed in the notifications when they led nowhere any more
- Fixed: the search for a time when everybody is free gave up after two full days; it looks two weeks ahead, in half the time
- Fixed: “Shorten the meeting” works at once when switched on late, and time that was given back stays given back when switched off
- Fixed: recordings of more than half an hour can be watched with their transcript and no longer fill the memory
- Fixed: a STUN or TURN address written as a web address stopped every call; it is understood now, or refused when saving
- Fixed: tables show postcodes, millions, years and joined cells as they are; CSV files with commas inside the text keep their columns; numbered lists of LibreOffice go on counting
- Fixed: drawing on a transparent picture made its ground black; calendar events without a time zone were an hour or two off
- Fixed: long entries of the chat menu were cut off on phones
- Clearer words when something can not be done, reactions with names for screen readers, less memory for long PDF files

## 0.29.2
- Fixed: closing a room to visitors now also takes them out of the running call; before, they could stay in it without being seen
- Fixed: whoever had left a room or was taken out could come back through the calendar event
- Fixed: visitors could open old messages, files and transcripts by their number; they get the latest, as intended
- Fixed: letting go of the space bar in another window or field left the microphone open
- Fixed: after a change of network others could stop hearing somebody without anybody noticing; the audience of a livestream finds back by itself
- Fixed: a headset pulled out while another tab was in front, or after changing the background, went unnoticed; the last words before it are no longer lost
- Fixed: old messages that were deleted or changed stayed as they were for everybody who had scrolled up
- Fixed: looking at “Livestream” in the planner and going back left the meeting open for everybody with the link
- Fixed: the browser’s back button seemed dead during a call; now the call becomes small
- Fixed: a room could stay connected in the background after a call; several clicks at the door made several visitors
- Fixed: the transcript follows the talk during a call, and a correction is not lost when saving fails
- Fixed: cancelling twice, or changing an agenda with nothing left to discuss, told everybody several times
- Fixed: the round table and the backgrounds come back when a phone has thrown away their pictures
- The screen stays on during a call
- Less work: what came with the page is read once instead of for every request, and three shorter ways in the database

## 0.29.1
- Fixed: a call that was made small showed a picture that did not fit and buttons at the edge
- Fixed: during a call, closed questions lay on top of the other messages in the chat
- Fixed: the keys of the call also worked behind an open window; the space bar could switch the microphone on while reading the guide
- Fixed: the herald could leave before the AI had written the notes, and tasks written later did not reach those who had already sealed their scroll
- Fixed: a transcript whose file could not be finished stayed unfinished for good
- Fixed: two raven messages in the same second stopped all later ones; buttons for the questions of a livestream could swallow a click
- Fixed: old open promises were counted but not shown when many newer ones were settled
- Fixed: opening groups twice at once, or changing group while they close, could leave somebody alone
- Fixed: a hand taken back at the last moment could still become a seal
- Fixed: people without a time zone of their own get that of the server
- The joust and the seal can be put aside, only for oneself; Escape closes more windows
- Who only watches a livestream can no longer stop the transcript or move the agenda
- The guide has its table of contents on phones, too
- Less work for the browser while the map, the banners, the tapestry and “What was that?” are open, and less for the server with a large audience

## 0.29.0 – 2026-12-26

The guide
- Every function explained step by step, with pictures, in German and English. Inside the app: the question mark on the start page, or “What does all of this do?” in the menu “More” of a call. With a search
- The same guide on GitHub, and as PDF beside the release

Fixed
- The wax seal and the people around it were invisible when you sealed a decision
- The frame around whoever speaks was only a small ring in a corner
- A note that was just written down no longer covers the tools of the board
- “Just for you” now says that captions switch the transcript on for everybody

## 0.28.4 – 2026-12-25

“What was that?”
- It begins with the last thing that was said, instead of playing silence
- Your own voice belongs to it, so it also works when you try it alone
- With the transcript on you read the words while you hear them
- At the end it waits a moment and offers “Once more”. When nobody has spoken, it says so

## 0.28.3 – 2026-12-25

Fixed
- The map of the realm stayed an empty sea after a short talk. One sentence about something is enough for the first island now, and opening an empty map looks again, also after the call
- When too little was understood for a map, it says so
- Noises were written down as words, such as “*music*”, sometimes in another language. They are left out now
- The name of the room no longer turns up in the transcript when nobody speaks

## 0.28.2 – 2026-12-25

Fixed
- Removing the video link from a saved calendar event could call off the meeting and delete its room. Now only the link goes
- Error messages were hidden behind an open window, for example while planning a meeting. They lie on top now
- Typing a name quickly and pressing Enter could invite somebody else with a similar name
- Word files: moved sentences were missing when changes were tracked, and white headings on a coloured bar could not be seen
- A Markdown file with an endless row of backticks no longer stops the page
- A joust can go on when the one who called for it has left
- Tasks of somebody who has left a room are free again, and their video messages that were not shown yet go with them
- Scrolls of the herald no longer get stuck on the way, and two people can not renew the same decision twice
- The end of a conversation also reaches the realm map and the grail
- Administrators: a media server address without “https://” no longer erases the setting, and saving no longer forgets the speech recognition that was chosen
- Screen readers: clocks no longer talk every second, chosen names are announced, and a sticky note can be placed with the keyboard

Faster
- The list of conversations no longer reads the whole history of every room
- Phones with a background start with a picture they can keep up with, and a graphics card that falls behind is noticed
- Less work for screen, battery and server during a call: colours behind the pictures, rings around speakers, statistics
- When everybody's window asks Merlin at the same time, the AI service is asked once

## 0.28.1 – 2026-12-25

Calls
- Fixed: somebody who changed from Wi-Fi to mobile could take the whole meeting off the media server. Now that person finds the way back alone
- Fixed: after a long sleep of the computer the call stayed at “Connecting …”. It comes back by itself
- Fixed: two people could stay unconnected when one message was lost on the way
- Fixed: whoever came later did not always see a screen that was already being shared
- Fixed: a headset or camera that is unplugged in the call is replaced by another one, or the call says so
- Fixed on the iPhone: a picture with background that stood still after changing apps, sound that stayed away after a phone call, and a translation that spoke against voices at full volume
- Fixed: people who are taken out of a room are out of its call at once, also on the media server

Chat
- Fixed: messages counted as read although only the topics of a room were open
- Fixed: after a long absence messages could be missing in the middle, or show twice
- Fixed: a voice message is no longer lost when the line breaks, and a message is no longer sent twice
- Fixed: when the sign-in ran out, the chat looked alive but was not. Now it says so and keeps what you wrote
- Fixed: quick double clicks added topics, decisions and planned messages twice

Meeting notes
- Fixed: notes were lost when their folder was in use at that moment. The app waits, and tries again later if it has to
- Fixed: one lost piece of speech held back the automatic notes for good
- Fixed: every later call in a room listed the topics of earlier ones again
- Fixed: due dates such as “tomorrow” follow the time zone of the people

Faster
- What lies under a call is not drawn any more
- The server reads much less for every question of an open window, above all in rooms with many transcripts

## 0.28.0 – 2026-12-25

- New: voice messages can be read. One touch writes down what was said, for everybody in the conversation
- New: search in a conversation, also far up and in threads, from place to place. Ctrl+F or the magnifying glass
- New: select several messages to copy, forward, star or delete them together
- New: links show where they lead, with title and picture. Nextcloud looks them up, so no foreign site learns who reads
- New: on a phone, swipe a message to the right to answer it, or hold it to see everything else
- New: a background for each conversation, from the castle hall to the wall of books
- New: mark everything as read
- Better: one’s own messages are calmer, with the time at their end

## 0.27.0 – 2026-12-25

- Faster: a long conversation opens about twice as quickly, in the chat and beside a call. Only its end is drawn at first; the rest is there before you have scrolled up
- Faster: the chat loads less when it opens. New groups, details and pictures of a group come when they are needed

## 0.26.0 – 2026-12-25

- New: **the well.** Will it work? Everybody throws a coin in secret: how sure they are, and why. Until the day you choose, only who has thrown one is known. Then the coins rise, and the table sees who felt it best
- New: a well begins with a decision, in the chat or in the middle of a call. On its day everybody is reminded, and the next call asks how it went. "It is too early to say" lets the coins lie a while longer
- New: "Whenever you were sure in this room, you were right 4 out of 5 times." Only you see your own record
- Faster: joining a call loads about a quarter less. The board, recording, livestreams and the bridge of languages come when somebody uses them
- Faster: during a call the page is redrawn half as often, which spares battery and fan

## 0.25.1 – 2026-12-25

- Faster: when the server takes long to draw the first page of a document, the browser draws it after three seconds instead of fifteen

## 0.25.0 – 2026-12-25

- New in the chat: **documents show what is in them.** PDF, Word, Excel, PowerPoint, OpenDocument, CSV, Markdown and plain text appear with their first page instead of a bare name
- New: **a reader for documents,** as large as the screen, on the computer and on the phone, for guests, too. Turn pages, jump to one, zoom with two fingers, select text, switch between the sheets of a table. Nothing leaves your server and no office app is needed
- New: **talk about this page.** One touch, and your answer in the conversation begins with the page you are looking at
- Faster: the chat loads about a quarter less when it opens. The rooms, the table and planning come when somebody goes there
- Faster: with many photos, the ones on the screen arrive first and the others wait

## 0.24.0 – 2026-12-25

- New: **the herald.** After a meeting everybody gets a scroll of their own, by mail and with or without an account: what was decided, what they themselves promised, what the others do and what stays open. "I will do it" or "I cannot" for each promise, then a hand on the wax, and it is sealed
- New: whoever looks after the room sees who has read it, who has sealed it and who cannot keep a promise. "Something is different" goes straight into the conversation
- New: tasks can belong to people without an account, too, also when the AI writes the meeting notes
- Changed: the herald takes the place of "Mail the meeting notes to everyone". The meeting notes the AI writes after a call are still mailed by themselves
- Faster: with a long transcript, one new sentence is a load of about 2 kB instead of 50. Each update asks the database less

## 0.23.1 – 2026-12-25

- Fixed: **somebody without an account who accepts an invitation now belongs to the people of the room,** with a place at the table, and counts like everybody else. Answers given earlier are picked up by the update
- New: the people list says who has accepted, declined or may come. This also works for people invited in the calendar itself

## 0.23.0 – 2026-12-25

- New: **invite anybody by mail, with or without an account.** Write the address wherever people are chosen: when planning a meeting, in a new group, in the people list and at the horn. Several pasted at once work, and so do the contacts from your address book
- New: everybody invited gets a link of their own. It lets them straight in, without a password and without knocking. Whoever only has the plain link of the room still has to knock
- New: the people list shows who was invited, whether the mail left, and who has been here. Copy the link to send it by any other way, send the mail again, or take the invitation back
- Better: when the mail server refuses a mail, Round Table says so instead of keeping silent
- Fixed: a stray 0 above the button on the page where guests come in
- Fixed: Enter in a half-written name no longer sends the form

## 0.22.0 – 2026-12-25

- New: **the mirror**. Everybody nods, and everybody means something else. Hold up the mirror: each person writes in a minute what they think was agreed, unseen by the others. Then the mirror breaks into as many pieces as there are people, each with a face, and shows where your versions really differ: another day, another person, another amount. Choose what is right and the pieces grow together again. The decision is completed with what you cleared up, and what you leave open is kept as an open question. An AI finds the differences and does not learn who wrote what; without one you compare the versions yourselves. Guests at the table write too
- New in the chat: **ask everybody**. Put a question with ready answers into a conversation. Everybody answers with one touch, you see who is still missing, and whoever has not answered is reminded by itself at the time you choose. All open questions from all conversations stand together under *To answer*
- New in the chat: **remind me of this** brings a message back when you need it, and **keep it as a decision** puts a message or the result of a question with the decisions, where Merlin finds it
- New in the chat: the list shows where you left something unfinished
- Better: **pages open much faster**. The first content no longer waits for the rest of Nextcloud and travels inside the page. On a computer slowed down four times it was there after 0.2 to 0.5 instead of 1.5 seconds
- Better: the list of conversations is only sent again when something in it changed
- Better: when something changes in a room, only what changed is sent: about 3 instead of 19 kB in a room with a longer conversation
- Better: other pages of Nextcloud no longer load the texts of Round Table (about 100 kB)

## 0.21.1 – 2026-12-25

- Fixed: right after somebody joined, or when the layout changed, a call could fall back to the large pictures for 45 seconds although small ones were enough. It now returns to the size that fits within a few seconds

## 0.21.0 – 2026-12-25

- New: **the raven**. You cannot be at a meeting, or only for a part of it? Leave your raven at the table. It listens for your name, for words you choose, for your topics and for decisions, and flies to you with the exact sentence, on whichever page of Nextcloud you are. Answer in a few words and it carries them back to the table, or come in yourself: "While you were away" shows what it heard. Everybody at the table sees the raven, so nobody listens in secret. Names and words need the transcript to be on
- Better: **calls with many people need far less of your connection**. Through the media server of Talk every camera now sends three sizes, and you receive only the one that fits the size you see. With eight people that was 0.3 instead of 2.6 Mbit/s in our measurement. Nothing is sent for people you cannot see, and only the voices while the page is in the background
- Better: a picture that stops coming is noticed after a few seconds and fetched again

## 0.20.0 – 2026-12-25

- New: **a round table you sit at**. The table view of a call is now a real hall: carved chairs in buttoned leather around a table of inlaid wood, candles, and evening in the windows. The others sit in the backs of their chairs, your own picture stands before you in a small frame, empty chairs stay empty. The topic with its time lies on the wood, and the sword points at whoever has the word. There are chairs for up to ten people, and upright phones have a hall of their own for up to three; larger rounds show as a grid
- New: **the whole meeting on film**. "Record every meeting" in the settings of a room, or for a single meeting while you plan it (off by default). The film has a layout of its own: faces, shared screen with its sound, board, polls, topics, decisions and captions. It is uploaded while the meeting runs, so a closed laptop does not lose it, and somebody else goes on when the one who records leaves. Everybody is told before they come in and sees it during the call. Phones do not record automatically
- New: **sounds that say what happens**. Raise your hand and everybody hears two knocks on the table and a small bell, and reads your name. Softer bells tell you that somebody comes or goes, writes a message, or that the time of a topic is over. Everybody can switch them off for themselves: More → Just for you
- Better: **the horn calls with one touch**. It is always at the top of a call and shows how many are missing. Touch a name and they are called, the reason is optional, and you can invite somebody new in the same place. At the round table the empty chairs carry the names of those who are missing: touch a chair to call
- Better: **you stand out clearly from your background**. Cleaner edges at hair and shoulders, fewer holes, less flicker, and the picture no longer lags behind you when you move quickly

## 0.19.0 – 2026-12-24

- Better: **translations are read by a real voice**. An administrator can connect a natural voice (any service that speaks the language of OpenAI, also one of your own such as LocalAI), with one model for each language. Without one, or when it is too slow, the best voice of the device reads. Until now it could be one of the joke voices that Apple mixes in with the real ones
- New: choose who reads aloud, next to the language. The voice says a sentence at once, so you hear what it is like
- Fixed: **the black knight on an iPhone**. He held up the whole page while he was being drawn, and the keyboard covered the field and the button. He is now prepared beside the page, needs far less of the telephone, and stays as a picture if the graphics card gives up
- Fixed: **the picture of a group can be changed on an iPhone**, also with an older Safari that opens photos in another way. The same goes for photos sent in the chat
- Fixed: when the app is updated while a page is open, the page renews itself instead of missing parts, and a call has everything it can need from its beginning
- New: "Change the picture" is in the menu of every group you look after (hold it down), and touching the head of a conversation opens its details

## 0.18.0 – 2026-12-24

- New: **photos from your phone**. Take a picture or pick up to 30 photos and videos from your library, right in the chat. You see them before they leave, can take one out, add more, write a few words with them, or draw on a photo to show what you mean
- New: pictures that belong together arrive as **one wall** instead of a long row of files, and open as large as the screen: swipe to the next one, pinch to come closer, save or pass on
- New: on Android, the installed chat shows up in "Share" of every other app. Pick a photo there, say for whom it is, and send it
- New: "File from Nextcloud" starts with the files you used last, shows small pictures and takes several at once
- New: all photos and videos of a conversation in its details
- New: **leave a group** from the chat, also when it is yours. You choose who looks after it from then on, and it goes on without you. Until now an owner could only delete it for everybody
- New: a button of its own for a **new group**, with its name first, and "New group with …" in a private conversation
- New: a menu on every conversation in the list: favourite, mute, hide, leave. Point at it, press the right mouse button, or keep a finger on it
- Better: a photo is shown at once and fills up while it travels. If the connection breaks, it stays there with "Again" instead of vanishing
- Better: photos are made lighter before they are sent, and the place where they were taken is removed. "Original size" sends them untouched
- Better: a list of names closes after you have picked one, instead of covering the buttons below
- Better: files that are too big for the server are named before you wait for them
- New: a picture for every group and every meeting. Choose a photo or take one, move it into place, and it is seen in the chat, at the tables and in the room. Whoever looks after the room can change it, only its members see it
- Faster: the look of a video call, more than half of all styles, is fetched only when you are about to make one. Chat, rooms and start page have less to load and to work through
- Faster: photos you have already seen are kept by your browser. Going back to a conversation full of them takes a tenth of a second and loads nothing again
- Faster: photos are fetched a little before they scroll into view, so that you do not run into empty frames

## 0.17.0 – 2026-12-24

- New: **the bridge of languages**. Two people, two languages, one phone on the table between them. Each speaks into their half, the letters fly across, and the other one reads and hears it in their own language. The upper half can be turned round for whoever sits opposite. It works alone in a call and together with others
- New: **runes**. Touch a word in the captions that you do not know, an abbreviation for example, and it is explained in your language. Only you see it (needs an AI service)
- Better: the interpreter reads others aloud **while they are still speaking**, clause by clause, instead of waiting for the end of the sentence
- Better: alone in a call you hear your own words translated, to try it out. Before, nothing at all was read and nobody said why
- Fixed: on an iPhone the voice could stay silent. It now introduces itself with the name of the language as soon as you choose it, and you are told when it can not be heard
- Fixed: on an iPhone held upright, faces were squeezed. The picture is now drawn upright and in its real proportions
- Fixed: the plan at the top of a call was unreadable on a phone. The current topic now has its whole name
- Fixed: "Accept" and "Decline" in an invitation mail ended in an error when two accounts share the organiser's mail address
- Fixed: invented lines that recognition writes into silence, such as the names of subtitle authors, no longer appear
- Faster: a sentence that is shown and read aloud is translated once instead of twice
- Faster: during a call every window asked the server two to three times a second; now it is once in two to three seconds

## 0.16.0 – 2026-12-24

- New: **the tapestry of the meeting**. After a call, what you decided is embroidered stitch by stitch before your eyes: who raised the sword for a decision, who rode off with a task, which question stayed open, with your names and a small tune that is written anew for every meeting. While it plays it becomes a film of less than a minute, to download or to share in the room. Everything happens in your own browser
- Faster: with Nextcloud's push service, a new topic, a raised hand, somebody writing, joining or leaving reaches everybody in the room at once instead of after one to three seconds, and the server is asked far less often
- Fixed: on an iPhone the camera picture could sit in a corner of its frame or be cut off. It now fills the frame with your face in the middle, one or two people get the whole height of the screen, and the camera is started again when you come back from another app
- Lighter: a call asks less of your computer, because the light around whoever speaks is now turned by the graphics card alone

## 0.15.0 – 2026-12-24

Everything reacts faster, above all the chat:

- A conversation you have already opened is there at once when you come back to it; what is new follows a moment later
- What you write and every reaction appear immediately. If the line fails, the text returns to the field
- Opening a room or a conversation asks the server once instead of three times, and the page asks while it is still loading
- An open conversation hardly uses the computer any more: only what has changed is drawn again. Long conversations stay smooth while you type
- Fixed: a message could disappear from view when somebody reacted at the same moment
- Fixed: a slow answer from the conversation before could show its error in the one you are reading

## 0.14.1 – 2026-12-24

- The black knight speaks in whole sentences: what can go wrong, and the question you have to answer
- Guests see how many promises are still waiting instead of “everything is settled”

## 0.14.0 – 2026-12-24

- New: **the black knight**. Call him before a decision counts. He rides out of the fog and names its three weakest points; the table answers. A good answer cracks his armour, and when all three are parried he burns away: your decision holds. What nobody can answer is kept as an open question. An AI speaks for him, and the last word is always yours (needs an AI service)
- New: **what became of it?** The next meeting begins with the promises of earlier ones, each on a banner in the hall. Done, later, needs help, no longer needed: one click, and the banner turns to gold. If the task is in your own Nextcloud task list, it is ticked off or moved there too; nobody touches the list of somebody else
- Writing the meeting notes again no longer touches a task somebody has already settled, moved or taken
- Both are in the meeting notes: the objections with their answers, and what became of every promise

## 0.13.0 – 2026-12-24

- New: **the map of the realm**. What you talk about rises out of the sea as a landscape in three dimensions: castles for what is settled, villages for ideas, tents for open questions, a volcano for every danger, and roads between what belongs together. Click on a place to read the very words it came from. Turn it, come closer, show it to everybody, and look at it again after the meeting. It grows while you speak (needs the transcript and an AI service); without them it is drawn from your topics and decisions
- New: **the joust**. Two proposals ride against each other. Everybody takes a side in secret and may say why, all read the reasons without names and choose once more. Then the lances meet, the losing shield bursts, and you also see how many were convinced. Write the winner down as a decision with one click; the result is in the meeting notes
- New: **six more professional places behind you**: dark slate, an art gallery, a news studio, a panelled office, a bright practice and an office in the mountains

## 0.12.0 – 2026-12-24

- New: **seven more professional places behind you**: an office at dusk above the city, a plain wall in the morning light, a wall of books, a brick loft, a recording studio, a green wall and a reception
- **The reception shows your own logo.** It takes the one your administrator set for this Nextcloud; without one the sign stays empty
- The bright office was built anew and looks out over a real city
- Jump straight to work, round table, living places, filters or snow; the list no longer moves by itself under the pointer
- **You fit into the picture:** a little of the room's light and colour falls on you, from the left and from the right

## 0.11.0 – 2026-12-24

- New: **the chat**. Private conversations between two people, groups, notes to yourself, and every room and meeting in one list, with who is there right now. Open it with the speech bubble on the start page or at `/apps/roundtable/chat`
- **On your phone and computer as an app.** Open the chat and press “Install as an app”, or point the phone's camera at the code. iPhone, Android, Windows, Mac and Linux, without an app store. It shows how many messages wait and tells you about new ones even when it is closed
- Threads, mentions, reactions, pinned and starred messages, forwarding, editing, search across everything, files, voice messages, everything ever shared at a glance, favourites, mute per conversation, mark as unread
- **Send later**, messages that disappear after a day, a week or a month, a summary of what you missed and the translation of a single message (the last two need an AI service)
- **From writing to talking with one click:** call from any conversation, or put a link to the video call into it
- New: **six rooms behind you**, built and lit for this app: a bright office, a conference room, a quiet study and a conference stage, the hall of the round table and a knight's chamber with a flickering fire
- Notifications are encrypted for your device and end when you sign out there or change your password
- Whoever may only share inside their groups can only write to and invite people from there
- Fixed: people behind one address shared the limits meant for a single visitor

## 0.10.0 – 2026-12-24

- New: **the hall**. Every room opens in a hall in real three dimensions: tall coloured windows, candle light, a polished stone floor and in the middle the round table with your topics in enamel and gold. Everybody who belongs to the room has a throne. Its velvet turns gold for whoever has answered every topic and red for whoever is in the call, and a free throne invites somebody
- The hall is worked out by your graphics card in a moment and then rests, so an open room costs no power. Without a graphics card a simpler table is drawn
- **One name everywhere**: the app is `roundtable` in its address, its folder, its commands and on GitHub. Whoever ran an earlier version under the old technical name: rooms and settings stay in the database, enable `roundtable` and remove the old app
- A look of its own instead of the usual three columns: one thing at a time, chosen at the top (topics, conversation, meeting notes, people). The name of the room opens the list of your rooms
- The start page shows your rooms as small round tables with their topics and minutes
- **Fewer buttons in a call**: 8 instead of 13 at the bottom. Everything else is in one menu with three pages: together, just for you, this meeting. Layouts and surroundings are little pictures behind one button
- Chat, meeting notes, people and transcript share one side panel
- Messages are bubbles, and lines about a changed length no longer fill the conversation
- The table in the call has an edge and legs too
- Faster: the page loads less than half the code at first, the call itself comes in the background, and a running call keeps the computer less busy
- Fixed: the bar of a running call on the start page stood out of line

## 0.9.0 – 2026-12-24

- New: **the grail**. Say what a meeting is for, and a golden cup stands in the call for everybody to see. While the meeting is written down it fills as you get closer, and tells you the one thing that is still missing
- The last part is always up to the people: the grail is only full when more than half of those at the table say “For me we are there”. Then it lights up the whole screen, shows how many minutes of today are yours again, and offers to end the call
- Without an AI service, or without a transcript, it fills by the hands of the people alone
- New: **the seal**. Put a decision on the table and everybody holds their hand on the wax. It only sets when nobody present is missing and nobody has said no. Who can not agree yet says what is missing, and the others see it at once
- Sealed decisions carry their seal and all the names in the meeting notes, in the saved document and in Merlin's memory. Only moderators can delete them
- Visitors at the table have a hand too. An audience in a livestream sees neither grail nor seal
- The meeting notes say what the meeting was for and whether it was reached
- New: **lanterns**. End a meeting together: everybody writes one thought on a paper lantern, nobody sees any of them, and when the last one is lit they all rise over a lake at night. The words stay in the meeting notes
- New: **your topics at a real round table**. Every topic has its place, as wide as its minutes. Agreement runs in as gold, and when everybody agrees the place closes
- **You set the minutes of every topic**, with − and + or by typing the number: while planning, in the room and during the call. Before, a topic without a number silently got 5 minutes and could not be changed
- The length of the meeting and the calendar entry now follow when topics get more time, not only when they get less
- The new icon also appears in the Nextcloud menu for people whose browser had kept the old one
- New: **the horn**. Somebody is missing? Choose who and say why. Wherever they are in Nextcloud, they hear a horn and read your reason, and answer with one click: join, in 2 minutes, in 5 minutes, or not now. The call shows a countdown until they are there

## 0.8.0 – 2026-12-24

- New: **Merlin remembers**. While a meeting is written down, a crystal ball listens along. When the talk comes to something that was decided in an earlier meeting, it rises and shows the decision, the day, who was there and what was said back then in the original words
- New: if what is being said contradicts the old decision, the ball turns stormy and names the difference. “It still stands” closes it, “Decide anew” writes down the new decision and marks the old one as replaced, “Show everybody” puts it on the table for visitors as well
- New: ask the ball. “What did we decide about …?” searches every decision that still stands in all rooms you belong to: in the call under More or with the key O, and in the meeting notes
- Everybody is only reminded of rooms they belong to themselves; visitors see nothing until a member shows it. Every person can switch the reminders off
- Recognising contradictions needs the AI service that also writes the meeting notes. Without one, Merlin only speaks up when the words clearly match
- Fixed: when speech recognition got stuck, the same word could fill the captions dozens of times

## 0.7.0 – 2026-12-24

- New: **your chair speaks for you**. If you can not come, leave up to 90 seconds of video (or only your voice) for a topic. When the meeting gets to that topic your empty chair is offered to the table; one click and you speak to everybody at once, in a beam of light, with your words underneath and translated for whoever wants that
- New: the answer comes back. Afterwards the others can film a short reply with the camera that is already running, and you get a notification and watch it when you have time
- Whoever joins in the middle of a video comes in at the right place
- What you said goes into the transcript and the meeting notes under your own name, if you allow your words to be written down
- The videos stay in the files of whoever recorded them and can be taken back at any time. An audience in a livestream only ever gets a video that is played to it
- Better: buttons on dark cards keep their colours in every Nextcloud theme

## 0.6.0 – 2026-12-24

- New: **livestream**. A few people speak, everybody else watches. Plan one next to “Meeting with a time”, switch it on in the room settings, or turn a running call into one. The server and the media server refuse picture, sound, chat and screens from the audience, not only the buttons
- New: backstage. Those who speak meet first and try out sound and picture; the audience waits in a foyer with a countdown and is taken in by itself when a moderator goes live
- New: moderated questions. What the audience asks reaches the moderators first, on request without a name. They allow it, decline it or put it on everybody's screen; the audience votes up what it wants to know too
- New: raise a hand in the audience, and a moderator can bring you on stage. Camera and microphone start only after you say yes
- What is said backstage is never written down, and guests in the audience can not read earlier transcripts, chat or notes
- The audience can clap, take part in polls, read captions in its own language and see shared screens and the board

## 0.5.0 – 2026-12-24

- New: the sword goes round. Whoever holds it has the word and passes it on; on the round table it turns towards them. A raised hand comes next, otherwise whoever has talked least. Nobody is muted by it
- New: a given word becomes a task. Say “I'll send the contract tomorrow” while the transcript is on, and only you are asked whether it should go on your list, with the day already filled in (English, German, Italian)
- New: three ways to follow a call in another language, side by side below the faces: original captions, translated captions, or translated and read aloud by the voice of your own computer while the others go on quietly
- New: stand in front of your own shared screen, cut out of your camera, left or right
- New: a board to draw on together, on paper or slate: pen, marker, shapes, sticky notes, a laser. Latecomers see everything, and it can be saved as a picture
- New: polls with one or several answers, with faces or as numbers only, shown at once or when everybody has voted; the result goes into the meeting notes
- New: questions from the room, which the others vote up
- New: a small window above everything, with faces, captions and buttons, while you work in another program (Chrome and Edge)
- “More” is sorted now: together, just for you, this meeting
- Captions no longer lie over the faces
- Fixed: on phones and narrow windows the side panel stayed invisible during a call

## 0.4.0 – 2026-12-23

- The app is now called **Round Table**
- New: whisper to one person during a call. Your voice leaves the room and goes over a line of its own to that person only; the others see that you whisper, not with whom
- New: “What was that?” Press R and hear the last seconds again, a little faster, while the call goes on quietly. Kept for 30 seconds in the memory of your window, never stored or sent
- New: quiet signs such as “Slower, please” or “Hard to hear”. Everybody sees how many, without names
- New: detailed meeting notes by themselves. After a call with a transcript, your AI service writes them: every topic with what was said, all decisions, who has to do what until when, and what stays open. They are saved in Files and mailed to the members. The to-dos can go to the Tasks app
- Better transcript: speech recognition now knows the names and topics of the meeting
- New: the topics at the top of a call explain themselves (the “?”), show their minutes, take new topics during the call and five more minutes with one click. A note says when the time is up, and “Next” lights up when most people are ready to move on
- New: constellation view. Whoever talks more moves to the middle, lines of light show who answers whom
- New: eight more filters (old photo, pencil, painting, screen print, pixels, video tape, hologram, heat) with adjustable strength, and every filter shows your own face before you choose it
- New: four more living places (morning forest, beach at sunset, city at night, in orbit), and snow, gold dust, hearts, blossoms, fireflies or bubbles in the air
- New: the video call button is also in the small window of the Calendar app, and can take the place of a Talk link
- A ring of light around whoever speaks, a bar of glass whose buttons rise towards the pointer
- Clearer: what was called “Minutes” is now “Meeting notes”
- Fixed: two answers to the same topic at the same moment could end in an error

## 0.3.1 – 2026-12-23

- Fixed: for people without an account the bar with the buttons lay over the pictures and the captions

## 0.3.0 – 2026-12-23

- Leaving or ending a call closes it at once, for you and for everybody else. Camera and microphone go off in the same moment; a recording and the last words are finished in the background
- New: “Add a Round Table video call” in the editor of the Calendar app, next to the button for Talk. The room takes its name, time and people from the event and follows when the event is moved, renamed or deleted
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
