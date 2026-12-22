# Gibbon Discord Bot

## Open-licensed audio remixes

The bot searches Wikimedia Commons for WAV clips marked CC0 or public domain, then trims and crossfades a section into a playable WAV remix posted in Discord. It does not synthesize audio or search copyrighted-only results. The search is text-based, not generative AI. No API account or keys are needed; the bot uses the free public Commons API and its existing hosting resources.

1. A server administrator runs `/selectsongcreationchannel` and chooses a text or announcement channel.
2. Members run `/create songs` with a search prompt and optional length from 10 to 30 seconds.
3. Members run `/create sounds` with a search prompt and optional length from 1 to 8 seconds.

Each remix includes its source and license. Audio remixing is limited to one request per member every 30 seconds.

To retain the selected channel across Railway redeploys, mount a persistent volume and set `DATA_DIR` to its mount path.

## Auto-replies and AFK

The bot has four focused English auto-replies for joining the Beta, joining Staff, where to apply, and when applications open. They only trigger on specific question phrases—not whenever someone mentions “beta”. Administrators can edit them with `/auto-reply-edit`.

Administrators can use `/warn user:<member> reason:<reason>` to save a server-specific warning, notify the member by DM when possible, and send a record to the channel configured with `/warns-channel`.

Members can use `/afk reason:<reason>` to add `[AFK]` to their server nickname. The bot removes it when they next speak and shows up to 25 recent messages they missed with jump buttons. The bot needs permission to manage nicknames.

Administrators can run `/member timer announcement target:<count> message:<text>`. While waiting, the only public post is `members until announcement: <remaining members>`, calculated as the target minus the current member count and edited whenever someone joins or leaves. The custom message stays hidden until the target is reached, when the bot edits the counter post into the announcement; mentions in that message only ping then. It keeps only one timer per server; choose a target higher than the current member count.

## Run

Set `DISCORD_TOKEN` and `CLIENT_ID`, then run `npm start`. Run `npm test` to verify audio catalog searches and remixing.
