import { createClient } from "/assets/backend-client.js";

const tracker = window.__NA_GAME_SAVE_TRACKER__;
const pathParts = location.pathname.split("/").filter(Boolean);
const gameIndex = pathParts.indexOf("stuffplay");
const gameId = gameIndex >= 0 ? pathParts[gameIndex + 1] : "";
const backend = createClient();
const blocked = /^(carsongames_supabase_auth|nastuff_|cg-|chat-|theme|deviceban|device_ban|supabase|sb-|selenite\\.|instance$|cdn$|tab$|ga$|discordicon$|blockclose$|tabdisguise$|customtheme$)/i;
const cache = /(cache|cached|asset|blob|wasm|image|thumbnail|resource|offline|service.?worker|game.?file)/i;
let ready = false;
let saving = false;
let failedOnce = false;

function validKey(key) {
  return typeof key === "string" && key.length > 0 && key.length <= 500 &&
    !blocked.test(key) && !cache.test(key) && !/(supabase|auth|token|session|analytics|impression)/i.test(key);
}

async function start() {
  if (!tracker || !/^[a-zA-Z0-9_-]{1,80}$/.test(gameId)) return;
  const { data: userResult, error: userError } = await backend.auth.getUser();
  const user = userResult && userResult.user;
  if (userError || !user) return;

  const { data: profile, error: profileError } = await backend.from("users")
    .select("rank").eq("id", user.id).single();
  if (profileError || String(profile?.rank || "").toLowerCase() !== "premium") return;

  let rowResult = await backend.from("game_saves").select("saves")
    .eq("user_id", user.id).maybeSingle();
  if (rowResult.error) {
    console.warn("[NAStuff cloud saves] Could not load save row:", rowResult.error);
    return;
  }
  if (!rowResult.data) {
    const created = await backend.from("game_saves")
      .insert({ user_id: user.id, saves: {} }).select("saves").single();
    if (created.error && created.error.code !== "23505") {
      console.warn("[NAStuff cloud saves] Could not create save row:", created.error);
      return;
    }
    rowResult = created.error
      ? await backend.from("game_saves").select("saves").eq("user_id", user.id).maybeSingle()
      : created;
  }

  const gameData = rowResult.data?.saves?.[gameId];
  if (gameData && typeof gameData === "object" && !Array.isArray(gameData)) {
    tracker.suspend(function () {
      for (const [key, value] of Object.entries(gameData)) {
        if (!validKey(key)) continue;
        if (value === null) tracker.remove(key);
        else if (typeof value === "string") tracker.set(key, value);
      }
    });
  }
  ready = true;
  await flush();
}

async function flush() {
  if (!ready || saving) return;
  tracker.scan();
  if (!tracker.dirty.size) return;
  saving = true;
  const batch = Array.from(tracker.dirty).filter(validKey);
  const payload = {};
  for (const key of batch) {
    let value = null;
    try { value = tracker.get(key); } catch (_) {}
    payload[key] = value;
  }
  if (!Object.keys(payload).length) {
    batch.forEach(key => tracker.dirty.delete(key));
    saving = false;
    return;
  }
  try {
    const result = await backend.rpc("save_game_data", {
      p_game_id: gameId,
      p_game_data: payload
    });
    if (result.error) throw result.error;
    tracker.commit(payload);
    batch.forEach(key => tracker.dirty.delete(key));
    failedOnce = false;
    window.dispatchEvent(new CustomEvent("nastuff:game-save-updated", {
      detail: { gameId, bytes: Number(result.data) || 0 }
    }));
  } catch (error) {
    if (!failedOnce) console.warn("[NAStuff cloud saves] Save failed:", error);
    failedOnce = true;
  } finally {
    saving = false;
  }
}

start().catch(error => console.warn("[NAStuff cloud saves] Startup failed:", error));
window.setInterval(flush, 3000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flush();
});
window.addEventListener("pagehide", flush);