# Gibbon Discord Bot

## Original audio creation

The bot creates short, original instrumental songs and sound effects locally. Audio is generated as WAV files and posted in Discord, where members can play the attachments. This feature does not use an external audio API or incur per-generation API charges; it does not reproduce existing songs or generate vocals. It uses the bot server's existing resources and hosting plan.

1. A server administrator runs `/selectsongcreationchannel` and chooses a text or announcement channel.
2. Members run `/create songs` with a prompt and optional length from 10 to 30 seconds.
3. Members run `/create sounds` with a prompt and optional length from 1 to 8 seconds.

Audio creation is limited to one request per member every 30 seconds to protect the bot's resources.

To retain the selected channel across Railway redeploys, mount a persistent volume and set `DATA_DIR` to its mount path.

## Run

Set `DISCORD_TOKEN` and `CLIENT_ID`, then run `npm start`. Run `npm test` to verify the local audio generator.
