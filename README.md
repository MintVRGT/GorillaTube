# GorillaTube

A lightweight GorillaTube web app.

## Deploy

This repository is intended for static hosting (GitHub Pages, Cloudflare Pages, or another static host).

1. Configure the Supabase project used by `index.html`.
2. Apply the database and Storage setup for the app.
3. Publish the repository root.

## Current app notes

- The frontend is a single-page HTML app with the Utopium font embedded.
- Authentication and video metadata use Supabase.
- Video and thumbnail files use the Supabase Storage bucket named `videos`.
- The current frontend has a 50 MB upload guard.
- Channel subscriptions are currently stored in browser local storage.
- The current likes, dislikes, and view counters are client-updated counters, not abuse-resistant analytics.

Do not put a Supabase service-role key in browser code. The publishable/anon key is designed for client use; protect data with Row Level Security and Storage policies.

## Pages

- `index.html` — main app
- `404.html` — static-host not-found page
