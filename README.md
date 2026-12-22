# Gibbon Discord Bot

## Open-licensed audio remixes

The bot searches Openverse for WAV clips marked CC0 or public domain, then trims and crossfades a section into a playable WAV remix posted in Discord. It does not synthesize audio or search copyrighted-only results. Openverse is a text-search catalog, not a generative AI model. There is no per-generation API charge, but Openverse requires free API credentials and has usage limits; the bot also uses its existing hosting resources.

1. A server administrator runs `/selectsongcreationchannel` and chooses a text or announcement channel.
2. Members run `/create songs` with a search prompt and optional length from 10 to 30 seconds.
3. Members run `/create sounds` with a search prompt and optional length from 1 to 8 seconds.

Each remix includes its source and license. Audio remixing is limited to one request per member every 30 seconds. Register an Openverse API application and set `OPENVERSE_CLIENT_ID` and `OPENVERSE_CLIENT_SECRET` in Railway.

To retain the selected channel across Railway redeploys, mount a persistent volume and set `DATA_DIR` to its mount path.

## Run

Set `DISCORD_TOKEN` and `CLIENT_ID`, then run `npm start`. Run `npm test` to verify audio catalog searches and remixing.
