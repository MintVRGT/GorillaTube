import { createClient } from "npm:@supabase/supabase-js@2";
import { WebhookReceiver } from "npm:livekit-server-sdk";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, authorization" };
const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const receiver = new WebhookReceiver(
  Deno.env.get("LIVEKIT_API_KEY")!,
  Deno.env.get("LIVEKIT_API_SECRET")!,
);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });
  try {
    const rawBody = await req.text();
    const authorization = req.headers.get("Authorization") || "";
    const event = await receiver.receive(rawBody, authorization);
    const roomName = event.ingressInfo?.roomName || event.room?.name;
    if (!roomName) return new Response("ok", { status: 200, headers: cors });

    if (event.event === "ingress_started") {
      await admin.from("live_streams").update({
        status: "live",
        started_at: new Date().toISOString(),
      }).eq("room_name", roomName).eq("status", "waiting");
    } else if (event.event === "ingress_ended") {
      // A dropped OBS connection should leave the stream setup reusable.
      // The creator's explicit End stream action permanently marks it ended.
      await admin.from("live_streams").update({
        status: "waiting",
        started_at: null,
      }).eq("room_name", roomName).in("status", ["waiting", "live"]);
    }
    return new Response("ok", { status: 200, headers: cors });
  } catch (error) {
    console.error("LiveKit webhook verification failed:", error);
    return new Response("Unauthorized", { status: 401, headers: cors });
  }
});
