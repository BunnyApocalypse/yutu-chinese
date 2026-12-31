# Recordings made for Yutu Chinese

Spoken Mandarin recorded for this app by 查荣, a native speaker from Inner Mongolia, in standard Putonghua, with simplified characters as the text.

- `syllables/<pinyin><tone>.mp3` (`v` stands for ü; tone 5 is the neutral tone): 148 syllables common words need, and the 43 whose audio-cmn recording was faulty, cut and joined in the middle of the vowel so that the pitch jumps (`docs/word-page.md`). The app says a word with these, and with her one-character words as syllables, where she has read every syllable of it; only the faulty ones stand in for audio-cmn's in other words too (`scripts/copy-audio.js`). Also `shuo1.mp3`, a copy of her recording of 说: audio-cmn's shuo1 sounded glitchy to the app's author (2026-12-14).
- `words/<simplified>_<pinyin>.mp3` (named by the word's ID in the app, `|` written `_`): words of HSK levels 1 to 3, which are being recorded in full so that the app has one voice. Played for exactly that reading, so a character with several readings (干 gān, gàn) gets the right one.
- `sentences/<sentence>.mp3`: example sentences of the app's learning notes, named by the sentence she read in simplified characters, punctuation and spaces left out (`孩子们都在说话.mp3`). The app plays one wherever that sentence is shown: a word's example, or a sentence card with the same characters.

## Source

Recorded in 2026 for this project with a Blue Yeti microphone in Audacity, in batches of 25 following the project's recording guide. Each batch was cut into one file per syllable, word or sentence by `scripts/cut-recordings.js` (filtered below 80 Hz, leveled to the loudness of the audio-cmn recordings, faded at the ends) and turned into MP3 at 64 kbit/s, 48 kHz, mono by `scripts/encode-recordings.js`. The original batch recordings are kept by the app's author, not in the repository.

## License

Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), <https://creativecommons.org/licenses/by-sa/4.0/>, as the speaker agreed (2026-12-12). Credit: recorded for Yutu Chinese (玉兔中文) by 查荣, a native speaker from Inner Mongolia (credited by this name at her wish, 2026-12-14). The recordings are not covered by the GPL that applies to the app's code; they are kept as separate files that the app plays.
