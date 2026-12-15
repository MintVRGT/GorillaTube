# GorillaTube OBS livestream setup

The OBS livestream feature uses LiveKit Ingress for RTMP input and LiveKit rooms for browser playback. The website code is in `index.html`; the server-side functions keep LiveKit credentials and stream keys out of public browser code.

## 1. Create the LiveKit project

Create a LiveKit Cloud project with the help of the adult who manages the GorillaTube/Supabase project. Copy its server URL, API key, and API secret. Do not put the API secret in `index.html`, GitHub, or a public repository.

Set the server URL in the format `https://your-project.livekit.cloud`.

## 2. Create the database table

Open the Supabase SQL Editor for the GorillaTube project and run the complete contents of `supabase/live-streams.sql`.

The table intentionally has no client-facing read/write policies. Only the Edge Functions use the service-role key.

## 3. Set Edge Function secrets

In Supabase project settings / Edge Function secrets, add:

- `LIVEKIT_URL` = the LiveKit server URL (https)
- `LIVEKIT_API_KEY` = the LiveKit API key
- `LIVEKIT_API_SECRET` = the LiveKit API secret

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions automatically. Never add the service-role key to the website.

## 4. Deploy the functions

From the repository root with the Supabase CLI linked to the GorillaTube project:

```sh
supabase functions deploy live-stream
supabase functions deploy livekit-webhook
```

The `supabase/config.toml` file disables JWT verification only for the webhook endpoint. The webhook verifies LiveKit's signed Authorization header itself. The `live-stream` endpoint continues to require a signed-in Supabase user.

## 5. Configure the LiveKit webhook

In the LiveKit project dashboard, add a webhook destination:

`https://fyfnqxvozqljwqinfcpi.supabase.co/functions/v1/livekit-webhook`

Subscribe to `ingress_started` and `ingress_ended` so GorillaTube can update each stream's LIVE/offline state when OBS connects or disconnects. The webhook uses the LiveKit API key/secret already configured as Supabase secrets.

## 6. Test OBS

1. Sign in to GorillaTube and open Creator Studio → Live.
2. Create a stream and copy the OBS Server and Stream Key shown there.
3. In OBS, open Settings → Stream, choose **Custom**, paste the server and key, and save.
4. Start Streaming in OBS. The stream should become LIVE after LiveKit reports the ingress start.
5. Open the stream's watch page in GorillaTube to test playback.

## Notes

- Only one waiting/live stream per GorillaTube account is allowed in this first version.
- Stream keys are returned only to the signed-in owner through the private Edge Function. Treat them like passwords; regenerate/end a stream if one is exposed.
- This first version does not include chat, recording, stream thumbnails, or the future native broadcasting app.
- LiveKit Cloud usage and limits may change. Review the provider's current pricing and quotas before enabling public use.
