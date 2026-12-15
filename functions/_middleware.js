const SB = "https://fyfnqxvozqljwqinfcpi.supabase.co";
const KEY = "sb_publishable_LjaSzBI4x3Qs8tulhSrFlw_nT_XOfRt";

function htmlEscape(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);
}

function getVideoId(url) {
  const path = url.pathname.split("/").filter(Boolean);
  if ((path[0] === "video" || path[0] === "short" || path[0] === "portrait") && path[1]) {
    return path[1];
  }
  if (path[0] === "video" || path[0] === "short" || path[0] === "portrait") {
    return url.searchParams.get("v") || "";
  }
  return "";
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const id = getVideoId(url);

  // Leave every non-video request untouched.
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return context.next();

  // Let Pages resolve the normal SPA page first, then add crawler-readable metadata.
  const page = await context.next();
  const contentType = page.headers.get("content-type") || "";
  if (!page.ok || !contentType.includes("text/html")) return page;

  let title = "GorillaTube video";
  let description = "Watch Gorilla Tag videos, clips, and fan-made content on GorillaTube.";
  let channel = "GorillaTube";
  let image = new URL("/favicon.svg", url.origin).href;

  try {
    const apiUrl = new URL(SB + "/rest/v1/videos");
    apiUrl.searchParams.set("select", "id,title,description,thumb_path,channel");
    apiUrl.searchParams.set("id", "eq." + id);
    apiUrl.searchParams.set("limit", "1");
    const result = await fetch(apiUrl.toString(), {
      headers: { apikey: KEY, Authorization: "Bearer " + KEY }
    });
    if (result.ok) {
      const rows = await result.json();
      const video = rows && rows[0];
      if (video) {
        title = video.title || title;
        description = video.description || description;
        channel = video.channel || channel;
        if (video.thumb_path) {
          image = SB + "/storage/v1/object/public/videos/" +
            video.thumb_path.split("/").map(encodeURIComponent).join("/");
        }
      }
    }
  } catch (error) {
    // Keep a valid generic embed if metadata lookup is temporarily unavailable.
  }

  const safeTitle = htmlEscape(title + " | " + channel + " - GorillaTube");
  const safeDescription = htmlEscape(description.slice(0, 300));
  const safeImage = htmlEscape(image);
  const safeUrl = htmlEscape(url.href);
  const tags = [
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="GorillaTube">',
    '<meta property="og:title" content="' + safeTitle + '">',
    '<meta property="og:description" content="' + safeDescription + '">',
    '<meta property="og:url" content="' + safeUrl + '">',
    '<meta property="og:image" content="' + safeImage + '">',
    '<meta property="og:image:secure_url" content="' + safeImage + '">',
    '<meta property="og:image:alt" content="' + safeTitle + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + safeTitle + '">',
    '<meta name="twitter:description" content="' + safeDescription + '">',
    '<meta name="twitter:image" content="' + safeImage + '">'
  ].join("\n");

  let html = await page.text();
  html = html.replace(/<title>[^<]*<\/title>/i, "<title>" + safeTitle + "</title>");
  html = html.replace(/<meta\s+name=["']description["'][^>]*>/i, "");
  html = html.replace("</head>", tags + "\n</head>");

  const headers = new Headers(page.headers);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "public, max-age=0, s-maxage=120");
  return new Response(html, { status: page.status, statusText: page.statusText, headers });
}
