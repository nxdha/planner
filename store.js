// Storage for the planner: saves on the device first, then syncs to Supabase.
// Exposes the small interface index.html expects: claude.use("db").
(() => {
  const cfg = window.PLANNER_CONFIG || {};
  const sync = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const sb = sync ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;
  let key, docs = {}, out = {}, seq = 0, flushing = false;
  const touched = {}, listeners = [];

  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };
  const persist = () => ls.set(key, { docs, out });

  const pill = document.createElement("div");
  pill.setAttribute("role", "status");
  pill.style.cssText = "position:fixed;top:calc(8px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);background:#f3f1f8;color:#231f42;border-radius:20px;padding:6px 14px;font-size:14px;z-index:5;display:none;max-width:90vw";
  document.body.append(pill);
  const status = (t) => { pill.textContent = t; pill.style.display = t ? "block" : "none"; };

  const emit = () => {
    for (const { name, cb } of listeners) {
      const rows = Object.keys(docs).filter((p) => p.startsWith(name + "/"))
        .map((p) => ({ id: p.slice(name.length + 1), data: () => docs[p] }));
      cb({ docs: rows, metadata: { fromCache: false } });
    }
  };

  async function pull() {
    const started = seq, fresh = {};
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("planner_docs").select("path,data").order("path").range(from, from + 999);
      if (error) throw error;
      for (const r of data) fresh[r.path] = r.data;
      if (data.length < 1000) break;
    }
    // Keep anything changed here that has not been uploaded, or changed during this download.
    for (const p in docs) if (out[p] || touched[p] > started) fresh[p] = docs[p];
    docs = fresh;
    persist();
  }

  async function flush() {
    if (!sync || flushing) return;
    flushing = true;
    try {
      for (const p of Object.keys(out)) {
        const mark = out[p];
        const { error } = await sb.from("planner_docs").upsert(
          { path: p, data: docs[p], updated_at: new Date().toISOString() }, { onConflict: "user_id,path" });
        if (error) throw error;
        if (out[p] === mark) delete out[p];
        persist();
      }
      status("");
    } catch {
      status("Saved on this device. Will sync when it can.");
    }
    flushing = false;
  }

  async function refresh() {
    await flush();
    if (Object.keys(out).length) return;
    try { await pull(); emit(); } catch {}
  }

  function signIn() {
    return new Promise((done) => {
      const f = document.createElement("form");
      f.style.cssText = "position:fixed;inset:0;z-index:9;background:#1a1c2e;display:grid;place-content:center;padding:24px;overflow:auto";
      f.innerHTML = `<div style="width:min(340px,86vw)"><h1 style="margin-bottom:20px">Your planner</h1>
        <label>Email<input id="login-email" type="email" autocomplete="username" required></label>
        <label>Password<input id="login-password" type="password" autocomplete="current-password" required></label>
        <p id="login-error" role="alert"></p><button class="go">Sign in</button></div>`;
      f.onsubmit = async (e) => {
        e.preventDefault();
        const say = (t) => { f.querySelector("#login-error").textContent = t; };
        const b = f.querySelector("button");
        b.disabled = true; say("");
        try {
          const { data, error } = await sb.auth.signInWithPassword({
            email: f.querySelector("#login-email").value.trim(), password: f.querySelector("#login-password").value });
          if (error) say(error.message); else { f.remove(); done(data.user.id); }
        } catch { say("Could not reach the server. Check your connection."); }
        b.disabled = false;
      };
      document.body.append(f);
    });
  }

  async function start() {
    let uid = "local";
    if (sync) {
      let session = null;
      try { session = (await sb.auth.getSession()).data.session; } catch {}
      const last = ls.get("planner:last");
      uid = session ? session.user.id : !navigator.onLine && last ? last : await signIn();
      ls.set("planner:last", uid);
    }
    key = "planner:" + uid;
    const saved = ls.get(key);
    if (saved) ({ docs, out } = saved);
    if (sync) {
      await Promise.race([flush(), new Promise((r) => setTimeout(r, 3000))]);
      const first = pull();
      if (saved) await Promise.race([first.catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
      else await first; // a new device must load once before it can be edited
      first.then(emit).catch(() => status("Offline. Showing what is saved on this device."));
      addEventListener("online", refresh);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
      setInterval(() => { if (!document.hidden) refresh(); }, 60000);
    }
    return {
      doc: (p) => ({
        async set(v) {
          docs[p] = v; touched[p] = ++seq;
          if (sync) out[p] = Date.now() + ":" + seq;
          if (!persist() && !sync) throw new Error("Storage is full or blocked");
          flush();
        },
      }),
      collection: (name) => ({
        onSnapshot(cb) {
          listeners.push({ name, cb });
          const rows = Object.keys(docs).filter((p) => p.startsWith(name + "/")).map((p) => ({ id: p.slice(name.length + 1), data: () => docs[p] }));
          setTimeout(() => cb({ docs: rows, metadata: { fromCache: false } }));
        },
      }),
    };
  }

  document.addEventListener("click", async (e) => {
    if (e.target.id !== "signout") return;
    await flush();
    if (Object.keys(out).length) return status("Not signed out: some changes have not synced yet.");
    await sb.auth.signOut({ scope: "local" });
    ls.del(key); ls.del("planner:last");
    location.reload();
  });

  let ready;
  window.claude = { sync, use: (n) => n === "db" ? (ready ||= start().catch(() => {
    status("Could not load your planner. Check the connection and config.js, then reopen.");
    return new Promise(() => {});
  })) : Promise.resolve(null) };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
})();
