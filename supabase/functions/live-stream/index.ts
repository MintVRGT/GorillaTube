import { createClient } from "npm:@supabase/supabase-js@2";
import { AccessToken, IngressInput, LiveKitAPI } from "npm:livekit-server-sdk";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const livekitUrl = Deno.env.get("LIVEKIT_URL")!;
const livekitKey = Deno.env.get("LIVEKIT_API_KEY")!;
const livekitSecret = Deno.env.get("LIVEKIT_API_SECRET")!;

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const livekit = new LiveKitAPI({ host: livekitUrl, apiKey: livekitKey, secret: livekitSecret });
const ingress = livekit.ingress;

async function getUser(req: Request) {
  const header = req.headers.get("Authorization") || "";
  const token = header.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  return error ? null : data.user;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "public") {
      const { data, error } = await admin.from("live_streams")
        .select("id,channel_name,title,description,category,status,created_at,started_at")
        .eq("status", "live").order("started_at", { ascending: false }).limit(30);
      if (error) throw error;
      return json({ streams: data || [] });
    }

    if (action === "token") {
      const id = String(body.id || "");
      const { data: stream, error } = await admin.from("live_streams")
        .select("id,room_name,status").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!stream || stream.status !== "live") return json({ error: "This stream is not live." }, 404);
      const at = new AccessToken(livekitKey, livekitSecret, {
        identity: `viewer-${crypto.randomUUID()}`,
        ttl: "1h",
      });
      at.addGrant({
        roomJoin: true,
        room: stream.room_name,
        canSubscribe: true,
        canPublish: false,
        canPublishData: false,
      });
      const browserUrl = livekitUrl.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
      return json({ url: browserUrl, token: await at.toJwt() });
    }

    const user = await getUser(req);
    if (!user) return json({ error: "Please log in again." }, 401);

    if (action === "mine") {
      const { data, error } = await admin.from("live_streams")
        .select("id,channel_name,title,description,category,status,created_at,started_at,ingress_url,stream_key")
        .eq("user_id", user.id).in("status", ["waiting", "live"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      return json({ streams: data || [] });
    }

    if (action === "create") {
      const title = String(body.title || "").trim().slice(0, 100);
      const description = String(body.description || "").slice(0, 2000);
      const channelName = String(body.channelName || "").trim().slice(0, 60);
      const allowed = ["Gorilla Tag", "Gorilla Tag Clones", "Gorilla Tag Horror", "Gorilla Tag Fangames", "Other"];
      const category = allowed.includes(body.category) ? body.category : "Other";
      if (!title || !channelName) return json({ error: "A stream title and channel are required." }, 400);

      const { data: channel, error: channelError } = await admin.from("channels")
        .select("id,name").eq("user_id", user.id).maybeSingle();
      if (channelError) throw channelError;
      if (!channel || channel.name !== channelName) return json({ error: "Your channel could not be verified." }, 403);

      const { count, error: countError } = await admin.from("live_streams")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id).in("status", ["waiting", "live"]);
      if (countError) throw countError;
      if ((count || 0) >= 1) return json({ error: "You already have a stream waiting or live. End it before creating another." }, 409);

      const id = crypto.randomUUID();
      const roomName = `gorillatube-${id}`;
      const info = await ingress.createIngress(IngressInput.RTMP_INPUT, {
        name: `GorillaTube: ${title}`,
        roomName,
        participantIdentity: "obs-publisher",
        participantName: `${channelName} OBS`,
        enableTranscoding: true,
      });

      const { error } = await admin.from("live_streams").insert({
        id,
        user_id: user.id,
        channel_name: channelName,
        title,
        description,
        category,
        room_name: roomName,
        ingress_id: info.ingressId,
        ingress_url: info.url,
        stream_key: info.streamKey,
        status: "waiting",
      });
      if (error) {
        await ingress.deleteIngress(info.ingressId).catch(() => {});
        throw error;
      }
      return json({
        stream: { id, title, description, category, channel_name: channelName, status: "waiting" },
        server: info.url,
        streamKey: info.streamKey,
      }, 201);
    }

    if (action === "stop") {
      const id = String(body.id || "");
      const { data: stream, error } = await admin.from("live_streams")
        .select("id,ingress_id").eq("id", id).eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      if (!stream) return json({ error: "Stream not found." }, 404);
      const { error: updateError } = await admin.from("live_streams")
        .update({ status: "ended", ended_at: new Date().toISOString() })
        .eq("id", id).eq("user_id", user.id);
      if (updateError) throw updateError;
      await ingress.deleteIngress(stream.ingress_id).catch(() => {});
      return json({ ok: true });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (error) {
    console.error("live-stream error:", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
