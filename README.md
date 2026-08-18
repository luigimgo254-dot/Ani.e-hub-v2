# AnimeHub — Fully Functional Front-End

This version is a static front-end and requires no build step.

## Run it

Open `index.html` in a modern browser, or serve this folder with any static server.

## Features

- Live anime data from Jikan API v4
- Real anime posters and banners
- Remote title search with pagination
- Sorting and category filters
- Current airing / TV / movie filters
- Local-device favorites using `localStorage`
- Theme toggle with persistent preference
- Anime detail modal
- Promotional / official trailer embed when available
- Anime-specific streaming/provider links when returned by the API
- JustWatch fallback search for regional availability
- MyAnimeList source link
- Loading, error and empty states
- Responsive layout

## Data and availability

Jikan provides anime metadata derived from MyAnimeList. Streaming availability can vary by country and change over time, so provider links are treated as availability hints and JustWatch is provided as a fallback.
