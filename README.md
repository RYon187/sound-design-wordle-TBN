# Project Overview

Sound Designdle is a daily wordle-like game where players have to match a specific audio sample (through human sound design) to the best of their abilities. The user can use any sound-editing software, DAW, synth, and/or plugins, yet the goal is the same. When a user submits audio, it is matched to the reference sample on a variety of metrics, which results in a cumulative score and related 'medals' (or badges). User's can show their badges, scores, and other stats in their profile page, and can view total and daily leaderboards. It's fairly simple to 'cheat' (just download and resubmit the target audio!), yet the goal of this game is to have fun and test your sound designing skills. 

# Technical Overview

Frontend: HTML with Typescript/Javascript, React, and CSS. Website is hosted on Vercel (free plan)

Backend:  Node.js and Express for frameworks and running a localhost server, javascript for queries and backend logic. The server is hosted for free on Render, and thus has a boot-up time of ~20 seconds after periods of inactivity

Database: PostgreSQL database hosted for free with Neon (limited storage, but enough for what this game asks for)


Audio is compared in only a few of the desired ways (plan to add more), but all of the planned steps in the pipeline are as such:

Stages (in order):

1 --- Extraction ---

- Pitch measurements
- RMS amplitude measurements
- Duration
- MFCC coefficients
- Waveform samples

2 --- Adjustments/Alignments ---

- Normalization
- Calculate offset for maximal overlap 

3 --- Similarity Calculations ---

- Pitch similarity
- Duration similarity
- Spectral similarity
- Waveform similarity

4 --- Weighted Average ---

- Compute weighted average with predetermined coefficients

5 --- Return Value ---


Currently implemented is sample normalization, trailing/starting silence removal, and pitch, length, and waveform comparison. The returned value is a weighted average of those three factors.

# Getting Started

There's no download needed as it's being hosted online. Just visit [www.sound-designdle.vercel](https://sound-designdle.vercel.app/)

# Database Visualization

![alt text](image.png)

(note that there is one difference that is not shown in this visualization, which is the fact that I'm using Neon's BetterAuth package that creates separate authentication tables. I'm using the auth.user table, which is connected to public.users, though that link is not shown above)

# Issues and Planned Work

While there aren't any outstanding issues, I definitely want to work on the layout of some things, add more statistics, and make the front-end more lively/stylized. I also plan on adding more audio-comparison metrics to the audio-similarity and scoring pipeline, as right now it feels a little too basic/unrewarding. Perhaps one issue is storing the audio files in BLOBS rather than through links to other storage locations. After a while, this would exceed the 1GB limit I have in Neon (unless I delete past audio files), which would mean I have to pay or migrate.

I also want to add more medals (and more varieties, not just on scoring), and improve the dev panel to include more sophisticated and useful stats. Other than that, I'm pretty happy with where it sits.