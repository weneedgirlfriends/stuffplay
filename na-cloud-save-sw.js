const SW_VERSION = "nastuff-game-cloud-save-v1";

self.addEventListener("install", event => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.mode !== "navigate" || request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/stuffplay/")) return;
  if (/\/na-cloud-save(?:-boot)?\.js$/.test(url.pathname) || /\/na-cloud-save-sw\.js$/.test(url.pathname)) return;

  event.respondWith((async () => {
    const response = await fetch(request);
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || !contentType.toLowerCase().includes("text/html")) return response;

    let html = await response.text();
    if (!html.includes("na-cloud-save-boot.js")) {
      const script = '<script src="/stuffplay/na-cloud-save-boot.js"></script>';
      if (/<head\b[^>]*>/i.test(html)) {
        html = html.replace(/<head\b[^>]*>/i, match => match + "\n" + script);
      } else if (/<html\b[^>]*>/i.test(html)) {
        html = html.replace(/<html\b[^>]*>/i, match => match + "\n<head>" + script + "</head>");
      } else {
        return response;
      }
    }

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("etag");
    headers.delete("last-modified");
    return new Response(html, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  })());
});