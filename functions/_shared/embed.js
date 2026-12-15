const SB = "https://fyfnqxvozqljwqinfcpi.supabase.co";
const KEY = "sb_publishable_LjaSzBI4x3Qs8tulhSrFlw_nT_XOfRt";

function esc(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const id = String(params.id || "").replace(/[^a-zA-Z0-9_-]/g, "");
  const url = new URL(request.url);
  const isShort = url.pathname.startsWith("/short/");
  let title = "GorillaTube";
  let description = "Watch Gorilla Tag videos, clips, and fan-made content on GorillaTube.";
  let image = new URL("/favicon.svg", url.origin).href;
  let channel = "GorillaTube";

  try {
    const api = new URL(SB + "/rest/v1/videos");
    api.searchParams.set("select", "id,title,description,thumbnail_path,channel,content_type");
    api.searchParams.set("id", "eq." + id);
    api.searchParams.set("limit", "1");
    const response = await fetch(api, { headers: { apikey: KEY, Authorization: "Bearer " + KEY } });
    if (response.ok) {
      const rows = await response.json();
      const video = rows && rows[0];
      if (video) {
        title = video.title || "Untitled video";
        description = video.description || "Watch this video on GorillaTube.";
        channel = video.channel || "GorillaTube";
        if (video.thumbnail_path) {
          image = SB + "/storage/v1/object/public/videos/" +
            video.thumbnail_path.split("/").map(encodeURIComponent).join("/");
        }
      }
    }
  } catch (_) {}

  const page = await env.ASSETS.fetch(new Request(new URL("/", url), request));
  let html = await page.text();
  const pageTitle = esc(title + " - " + channel + " | GorillaTube");
  const pageDescription = esc(description.slice(0, 300));
  const pageUrl = esc(url.href);
  const pageImage = esc(image);
  const tags = [
    '<meta property="og:type" content="video.other">',
    '<meta property="og:site_name" content="GorillaTube">',
    '<meta property="og:title" content="' + pageTitle + '">',
    '<meta property="og:description" content="' + pageDescription + '">',
    '<meta property="og:url" content="' + pageUrl + '">',
    '<meta property="og:image" content="' + pageImage + '">',
    '<meta property="og:image:secure_url" content="' + pageImage + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + pageTitle + '">',
    '<meta name="twitter:description" content="' + pageDescription + '">',
    '<meta name="twitter:image" content="' + pageImage + '">'
  ].join("\n");
  html = html.replace("</head>", tags + "\n</head>");
  html = html.replace(/<title>[^<]*<\/title>/i, "<title>" + pageTitle + "</title>");
  return new Response(html, { status: 200, headers: {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "public, max-age=60, s-maxage=300"
  }});
}
