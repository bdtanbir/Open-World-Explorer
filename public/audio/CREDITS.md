# Juniper Isle field recordings

These [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) Freesound recordings came from the [Meditation Sounds collection](https://github.com/graphoflife/meditation-sounds/blob/main/CREDITS.md). The game uses shortened stereo excerpts with three-second equal-power seam crossfades, encoded at 32 kHz and 112 kbps.

| File | Recordist and original |
| --- | --- |
| birds-forest.mp3 | [bajko, Forest spring afternoon](https://freesound.org/s/385280/) |
| crickets-night.mp3 | [sengjinn, Night field cricket](https://freesound.org/s/175020/) |
| wind-trees.mp3 | [Deleted user 229898, Wind in the trees](https://freesound.org/s/150174/) |
| wind-howling.mp3 | [DBlover, Howling wind ambience](https://freesound.org/s/405601/) |
| ocean-waves.mp3 | [straget, Big waves hit land](https://freesound.org/s/412308/) |
| river-babbling.mp3 | [borralbi, Murmuring stream](https://freesound.org/s/337614/) |
| waterfall.mp3 | [dikolson, Þingvellir waterfall](https://freesound.org/s/130231/) |
| cave-echo.mp3 | [Sclolex, Water dripping in cave](https://freesound.org/s/177958/) |

## Ground animal calls (11.20-B)

The four mono WAV clips in `wildlife/` are original sound effects generated
with OpenAI Sound for this project. The edits trim silence, filter rumble,
adjust gain and fade the edges. These are synthetic approximations of a roe
deer snort, fox bark, rabbit grunt and squirrel chatter. The CC0 field
recording credits above apply only to the ambient tracks.

Foot and claw impacts are synthesized in `src/audio/ground.ts`.

## Bird calls (11.20-C)

The mono WAVs in `wildlife/robin.wav`, `wildlife/gull.wav` and
`wildlife/duck.wav` are synthetic sound effects made with OpenAI Sound.
They were trimmed, filtered and faded for individual playback. Wing strokes
and gliding air noise are synthesized in `src/audio/birds.ts`.
