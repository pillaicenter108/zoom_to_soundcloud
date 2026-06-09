/* ============================================================
   ZS Sync — script.js
   Architecture:
     1. Config & State
     2. API Layer
     3. Polling Engine
     4. UI Primitives (toast, modal, loading)
     5. Renderers (radios, accounts list, logs, result)
     6. Page Router
     7. Event Handlers (login, accounts CRUD, sync)
     8. Bootstrap
   ============================================================ */

// ─────────────────────────────────────────────────────────────
// 1. Config & State
// ─────────────────────────────────────────────────────────────
const CONFIG = {
  BASE_URL:      "http://127.0.0.1:8000",
  POLL_SCHEDULE: [5000, 5000, 5000, 15000, 15000, 15000],
  POLL_MAX_MS:   60000,
  CREDENTIALS:   { username: "pc-admin", password: "admin108" },
};

const state = {
  accounts:  [],
  pollTimer: null,
  pollCount: 0,
  toastTimer: null,
  currentPage: "sync",
};

// ─────────────────────────────────────────────────────────────
// 2. API Layer
// ─────────────────────────────────────────────────────────────
const api = {
  url: (path) => `${CONFIG.BASE_URL}${path}`,

  async get(path) {
    const res = await fetch(this.url(path));
    if (!res.ok) throw new Error(`Request failed: ${res.status} ${res.statusText}`);
    return res.json();
  },

  async post(path, body) {
    const res = await fetch(this.url(path), {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
    });
    if (!res.ok) {
      let detail = `Server error: ${res.status} ${res.statusText}`;
      try { const e = await res.json(); if (e.detail) detail = e.detail; } catch {}
      throw new Error(
  typeof detail === "string"
    ? detail
    : JSON.stringify(detail, null, 2)
);
    }
    return res.json();
  },

  async put(path, body) {
    const res = await fetch(this.url(path), {
      method:  "PUT",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
    });
    if (!res.ok) {
      let detail = `Server error: ${res.status} ${res.statusText}`;
      try {
  const e = await res.json();

  if (typeof e.detail === "string") {
    detail = e.detail;
  } else if (e.detail) {
    detail = JSON.stringify(e.detail);
  } else if (e.message) {
    detail = e.message;
  } else {
    detail = JSON.stringify(e);
  }

  console.log("Backend Error:", e);
} catch {}
      throw new Error(detail);
    }
    return res.json();
  },

  async del(path) {
    const res = await fetch(this.url(path), { method: "DELETE" });
    if (!res.ok) {
      let detail = `Server error: ${res.status} ${res.statusText}`;
      try { const e = await res.json(); if (e.detail) detail = e.detail; } catch {}
      throw new Error(detail);
    }
    return res.json();
  },

  // Domain-specific calls
  fetchAccounts()                  { return this.get("/zoom-accounts"); },
  addAccount(payload)              { return this.post("/zoom-account", payload); },
  editAccount(name, payload)       { return this.put(`/zoom-account?account_name=${encodeURIComponent(name)}`, payload); },
  deleteAccount(name)              { return this.del(`/zoom-account/${encodeURIComponent(name)}`); },
  startSync(payload)               { return this.post("/sync", payload); },
  pollStatus(jobId)                { return this.get(`/status/${jobId}`); },
};

// ─────────────────────────────────────────────────────────────
// 3. Polling Engine
// ─────────────────────────────────────────────────────────────
const poller = {
  nextDelay() {
    const s = CONFIG.POLL_SCHEDULE[state.pollCount];
    return s !== undefined ? s : CONFIG.POLL_MAX_MS;
  },

  stop() {
    if (state.pollTimer !== null) {
      clearTimeout(state.pollTimer);
      state.pollTimer = null;
    }
  },

  start(jobId) {
    this.stop();
    state.pollCount = 0;
    ui.sync.showRunning();
    renderers.logs([], true);
    this._schedule(jobId);
  },

  _schedule(jobId) {
    const delay = this.nextDelay();
    state.pollTimer = setTimeout(async () => {
      state.pollCount++;
      try {
        const data = await api.pollStatus(jobId);
        const logs = Array.isArray(data.logs) ? data.logs : [];

        if (data.status === "success" || data.status === "error") {
          this.stop();
          ui.sync.setLoading(false);
          if (data.status === "error") {
            ui.sync.showError(data.error || "Sync failed with an unknown error.");
          } else {
            ui.sync.showResult(data);
          }
        } else {
          renderers.logs(logs, true);
          this._schedule(jobId);
        }
      } catch (err) {
        this.stop();
        ui.sync.setLoading(false);
        ui.sync.showError("Lost contact with the server while polling. " + err.message);
      }
    }, delay);
  },
};

// ─────────────────────────────────────────────────────────────
// 4. UI Primitives
// ─────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const escHtml = (str) =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const ui = {
  toast: {
    show(msg, type = "") {
      const el = $("toast");
      el.innerHTML = `
        <span class="toast-icon">${type === "success" ? icons.check : type === "error" ? icons.alertCircle : icons.info}</span>
        <span>${escHtml(msg)}</span>`;
      el.className = `toast show${type ? " toast-" + type : ""}`;
      clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => { el.className = "toast"; }, 3500);
    },
  },

  modal: {
    open(id)  { $(id).classList.add("open"); },
    close(id) { $(id).classList.remove("open"); },
    onOverlayClick(e, id) {
      if (e.target === $(id)) this.close(id);
    },
  },

  login: {
    show()   { $("loginScreen").style.display = "flex"; $("appScreen").style.display = "none"; },
    hide()   { $("loginScreen").style.display = "none"; $("appScreen").style.display = "flex"; },
    setLoading(on) {
      $("loginBtn").disabled = on;
      $("loginBtnContent").innerHTML = on
        ? `<div class="spinner"></div> Signing in…`
        : `${icons.logIn} Sign In`;
    },
    showError(msg) {
      $("loginErrMsg").textContent = msg;
      $("loginErrBox").style.display = "flex";
    },
    clearError() { $("loginErrBox").style.display = "none"; },
  },

  sync: {
    setLoading(on, label = "Running Sync…") {
      $("executeBtn").disabled = on;
      $("executeBtnContent").innerHTML = on
        ? `<div class="spinner"></div> ${label}`
        : `${icons.arrowRight} Execute Sync`;
    },
    showError(msg) {
      $("syncErrorMsg").textContent = msg;
      $("syncErrorBox").classList.remove("hidden");
      $("resultBox").classList.add("hidden");
    },
    clearFeedback() {
      $("syncErrorBox").classList.add("hidden");
      $("resultBox").classList.add("hidden");
    },
    showRunning() {
      const badge = $("resultBadge");
      $("resultStatusText").textContent = "running";
      $("resultTitle").textContent      = "Sync in Progress";
      badge.dataset.status = "running";
      $("meetingsFetched").textContent = "…";
      $("newUploads").textContent       = "…";
      $("progressWrap").classList.remove("hidden");
      $("activityRow").classList.remove("hidden");
      $("activityMsg").textContent = "Sync in progress…";
      $("resultBox").classList.remove("hidden");
      $("syncErrorBox").classList.add("hidden");
    },
    showResult(data) {
      const ok = data.status === "success";
      const badge = $("resultBadge");
      $("resultStatusText").textContent = data.status || "success";
      $("resultTitle").textContent      = "Sync Complete";
      badge.dataset.status = ok ? "success" : "warning";
      $("meetingsFetched").textContent = data.meetings_fetched ?? "—";
      $("newUploads").textContent       = data.new_uploads      ?? "—";
      $("progressWrap").classList.add("hidden");
      $("activityRow").classList.add("hidden");
      renderers.logs(Array.isArray(data.logs) ? data.logs : [], false);
      $("resultBox").classList.remove("hidden");
      $("syncErrorBox").classList.add("hidden");
    },
  },

  accounts: {
    setModalLoading(modalPrefix, on, label) {
      const btn = $(`${modalPrefix}SaveBtn`);
      const cnt = $(`${modalPrefix}SaveBtnContent`);
      btn.disabled = on;
      cnt.innerHTML = on
        ? `<div class="spinner"></div> ${label || "Saving…"}`
        : `${icons.check} ${modalPrefix === "add" ? "Save Account" : "Save Changes"}`;
    },
    showModalError(modalPrefix, msg) {
      $(`${modalPrefix}ModalErrMsg`).textContent = msg;
      $(`${modalPrefix}ModalErr`).classList.remove("hidden");
    },
    clearModalError(modalPrefix) {
      $(`${modalPrefix}ModalErr`).classList.add("hidden");
    },
  },
};

// ─────────────────────────────────────────────────────────────
// 5. Renderers
// ─────────────────────────────────────────────────────────────
const renderers = {
  all() {
    this.radios();
    this.accountsList();
  },

  radios() {
    const rg = $("radioGroup");
    if (state.accounts.length === 0) {
      rg.innerHTML = `<span class="no-accounts-hint">No accounts yet — add one in the Accounts tab.</span>`;
      return;
    }
    rg.innerHTML = state.accounts.map((acc, i) => `
      <label class="radio-option">
        <input type="radio" name="zoom_account" value="${escHtml(acc.name)}" ${i === 0 ? "checked" : ""} />
        <span class="radio-custom"></span>
        <span class="radio-label">${escHtml(acc.name)}</span>
        <span class="radio-edit-btn" data-name="${escHtml(acc.name)}" title="Edit account">
          ${icons.editTiny}
        </span>
      </label>`).join("");

    // Attach edit button handlers
    rg.querySelectorAll(".radio-edit-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        handlers.accounts.openEdit(btn.dataset.name);
      });
    });
  },

  accountsList() {
    const list = $("accountsList");
    if (state.accounts.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          ${icons.userCircle}
          <p>No Zoom accounts added yet.</p>
          <p class="empty-hint">Click "Add Account" to get started.</p>
        </div>`;
      return;
    }
    list.innerHTML = state.accounts.map((acc) => `
      <div class="account-card" data-name="${escHtml(acc.name)}">
        <div class="account-icon">${icons.zoom}</div>
        <div class="account-info">
          <div class="account-name">${escHtml(acc.name)}</div>
          <div class="account-meta">${acc.client_id ? `Client ID: ${escHtml(acc.client_id)}` : "No client ID stored"}</div>
        </div>
        <div class="account-actions">
          <button class="icon-btn edit-btn" data-name="${escHtml(acc.name)}" title="Edit">
            ${icons.edit}
          </button>
          <button class="icon-btn del-btn" data-name="${escHtml(acc.name)}" title="Delete">
            ${icons.trash}
          </button>
        </div>
      </div>`).join("");

    list.querySelectorAll(".edit-btn").forEach(btn => {
      btn.addEventListener("click", () => handlers.accounts.openEdit(btn.dataset.name));
    });
    list.querySelectorAll(".del-btn").forEach(btn => {
      btn.addEventListener("click", () => handlers.accounts.quickDelete(btn.dataset.name));
    });
  },

  logs(logs, isRunning) {
    const logsBox   = $("logs");
    const logsCount = $("logsCount");
    const nextSec   = Math.round(poller.nextDelay() / 1000);

    logsCount.textContent = isRunning
      ? `${logs.length} so far — next check in ${nextSec}s`
      : `${logs.length} ${logs.length === 1 ? "entry" : "entries"}`;

    const actMsg = $("activityMsg");
    if (actMsg) {
      actMsg.textContent = isRunning ? this._activityMsg(logs, nextSec) : "";
    }

    if (logs.length === 0) {
      logsBox.innerHTML = `
        <span class="logs-empty">
          <div class="spinner spinner-blue"></div>
          Waiting for first log…
        </span>`;
    } else {
      logsBox.innerHTML = logs.map((log, i) => `
        <div class="log-entry">
          <span class="log-index">${String(i + 1).padStart(2, "0")}</span>
          <span class="log-text ${this._logClass(log)}">${escHtml(log)}</span>
        </div>`).join("");
      logsBox.scrollTop = logsBox.scrollHeight;
    }
  },

  _logClass(log) {
    const l = log.toLowerCase();
    if (l.includes("error") || l.includes("fail") || l.includes("❌")) return "log-error";
    if (l.includes("warn")  || l.includes("skip"))                       return "log-warn";
    if (l.includes("upload")|| l.includes("success")|| l.includes("✅")) return "log-success";
    if (l.includes("fetch") || l.includes("found")  || l.includes("info")) return "log-info";
    return "";
  },

  _activityMsg(logs, nextSec) {
    if (!logs || logs.length === 0) return "Starting sync…";
    const last = logs[logs.length - 1].toLowerCase();
    if (last.includes("zoom auth"))        return "Authenticating with Zoom…";
    if (last.includes("soundcloud auth"))  return "Authenticating with SoundCloud…";
    if (last.includes("meetings fetched")) return "Fetching recordings list…";
    if (last.includes("⬇️") || last.includes("downloaded")) return "Downloading recording…";
    if (last.includes("🎧") || last.includes("uploaded"))   return "Uploading to SoundCloud…";
    if (last.includes("⏭")  || last.includes("already"))   return "Checking recordings…";
    if (last.includes("❌"))               return "Handling an error…";
    return `Next check in ${nextSec}s…`;
  },
};

// ─────────────────────────────────────────────────────────────
// 6. SVG Icon Library
// ─────────────────────────────────────────────────────────────
const icons = {
  arrowRight: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M5 12H19M19 12L12 5M19 12L12 19" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  check:      `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M5 12l5 5L19 7" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  logIn:      `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink:0"><path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  info:       `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/><path d="M12 16v-4M12 8h.01" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  alertCircle:`<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/><path d="M12 7v6M12 16v1" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  edit:       `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  editTiny:   `<svg width="10" height="10" viewBox="0 0 24 24" fill="none"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" stroke="white" stroke-width="2.5" stroke-linecap="round"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" stroke="white" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  trash:      `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  plus:       `<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="white" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  zoom:       `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect width="24" height="24" rx="6" fill="#2D8CFF"/><path d="M4 8.5C4 7.67 4.67 7 5.5 7H13C13.83 7 14.5 7.67 14.5 8.5V15.5C14.5 16.33 13.83 17 13 17H5.5C4.67 17 4 16.33 4 15.5V8.5Z" fill="white"/><path d="M15.5 10.2L19.5 8V16L15.5 13.8V10.2Z" fill="white"/></svg>`,
  userCircle: `<svg width="48" height="48" viewBox="0 0 24 24" fill="none" style="margin:0 auto 0.75rem;display:block;opacity:0.3"><circle cx="12" cy="8" r="4" stroke="currentColor" stroke-width="1.5"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
};

// ─────────────────────────────────────────────────────────────
// 7. Page Router
// ─────────────────────────────────────────────────────────────
const router = {
  go(page) {
    state.currentPage = page;
    document.querySelectorAll(".page").forEach(el => el.classList.remove("active"));
    document.querySelectorAll(".nav-item").forEach(el => el.classList.remove("active"));
    $(`page${cap(page)}Wrap`).classList.add("active");
    $(`nav${cap(page)}`).classList.add("active");
  },
};

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// ─────────────────────────────────────────────────────────────
// 8. Event Handlers
// ─────────────────────────────────────────────────────────────
const handlers = {
  // ── Login ──────────────────────────────────────────────────
  login: {
    async submit() {
      const u = $("loginUsername").value.trim();
      const p = $("loginPassword").value;
      ui.login.clearError();
      $("loginUsername").classList.remove("inp-err");
      $("loginPassword").classList.remove("inp-err");

      if (!u || !p) {
        ui.login.showError("Please enter both username and password.");
        if (!u) $("loginUsername").classList.add("inp-err");
        if (!p) $("loginPassword").classList.add("inp-err");
        return;
      }
      if (u !== CONFIG.CREDENTIALS.username || p !== CONFIG.CREDENTIALS.password) {
        ui.login.showError("Invalid username or password.");
        $("loginPassword").classList.add("inp-err");
        $("loginPassword").value = "";
        $("loginPassword").focus();
        const card = $("loginCard");
        card.style.animation = "none"; void card.offsetWidth;
        card.style.animation = "shake 0.4s ease";
        return;
      }
      ui.login.setLoading(true);
      await delay(600);
      ui.login.hide();
      $("sidebarUser").textContent = u;
      await handlers.accounts.load();
    },

    logout() {
      if (!confirm("Are you sure you want to sign out?")) return;
      $("loginUsername").value = "";
      $("loginPassword").value = "";
      state.accounts = [];
      poller.stop();
      renderers.all();
      ui.login.clearError();
      ui.login.setLoading(false);
      ui.sync.clearFeedback();
      ui.sync.setLoading(false);
      router.go("sync");
      ui.login.show();
    },

    togglePassword() {
      const pw   = $("loginPassword");
      const icon = $("eyeIcon");
      const show = pw.type === "password";
      pw.type = show ? "text" : "password";
      icon.innerHTML = show
        ? `<path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="1" y1="1" x2="23" y2="23" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
        : `<path d="M2 12C2 12 5 5 12 5C19 5 22 12 22 12C22 12 19 19 12 19C5 19 2 12 2 12Z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2"/>`;
    },
  },

  // ── Accounts ───────────────────────────────────────────────
  accounts: {
    async load() {
  try {
    const data = await api.fetchAccounts();

    console.log("ZOOM ACCOUNTS RESPONSE =", data);

    const accountsObj = data.accounts || {};

    state.accounts = Object.entries(accountsObj).map(
      ([name, details]) => ({
        name,
        client_id: details.client_id || "",
        client_secret: details.client_secret || "",
        account_id: details.account_id || "",
        host_email: details.host_email || ""
      })
    );

    console.log("STATE =", state.accounts);

  } catch (e) {
    console.error(e);
    state.accounts = [];
  }

  renderers.all();
},

    openAdd() {
      [
 "addName",
 "addClientId",
 "addClientSecret",
 "addAccountId",
 "addHostEmail"
].forEach(id => $(id).value = "");
      ui.accounts.clearModalError("add");
      ui.accounts.setModalLoading("add", false);
      ui.modal.open("addModal");
      setTimeout(() => $("addName").focus(), 200);
    },

    async saveAdd() {
      const name     = $("addName").value.trim();
      const clientId = $("addClientId").value.trim();
      const secret   = $("addClientSecret").value.trim();
      const accId    = $("addAccountId").value.trim();
      const hostEmail = $("addHostEmail").value.trim();
      ui.accounts.clearModalError("add");
      if (!name)     { ui.accounts.showModalError("add", "Account name is required."); return; }
      if (!clientId) { ui.accounts.showModalError("add", "Client ID is required."); return; }
      if (!secret)   { ui.accounts.showModalError("add", "Client Secret is required."); return; }
      if (!accId)    { ui.accounts.showModalError("add", "Account ID is required."); return; }

      ui.accounts.setModalLoading("add", true);
      try {
        await api.addAccount({
    account_name: name,
    client_id: clientId,
    client_secret: secret,
    account_id: accId,
    host_email: hostEmail
});
        ui.modal.close("addModal");
        await this.load();
        ui.toast.show(`Account "${name}" added successfully.`, "success");
      } catch (err) {
        ui.accounts.setModalLoading("add", false);
        ui.accounts.showModalError("add", err.message || "Failed to add account.");
      }
    },

    openEdit(name) {
      const acc = state.accounts.find(a => a.name === name);
      if (!acc) return;
      $("editOrigName").value     = acc.name;
      $("editName").value         = acc.name;
      $("editClientId").value     = acc.client_id || "";
      $("editClientSecret").value = "";
      $("editAccountId").value    = acc.account_id || "";
      $("editHostEmail").value = acc.host_email || "";
      ui.accounts.clearModalError("edit");
      ui.accounts.setModalLoading("edit", false);
      ui.modal.open("editModal");
      setTimeout(() => $("editName").focus(), 200);
    },

    async saveEdit() {
      const origName = $("editOrigName").value;
      const name     = $("editName").value.trim();
      const clientId = $("editClientId").value.trim();
      const secret   = $("editClientSecret").value.trim();
      const accId    = $("editAccountId").value.trim();
      const hostEmail = $("editHostEmail").value.trim();


      ui.accounts.clearModalError("edit");
      if (!name)     { ui.accounts.showModalError("edit", "Account name is required."); return; }
      if (!clientId) { ui.accounts.showModalError("edit", "Client ID is required."); return; }
      if (!accId)    { ui.accounts.showModalError("edit", "Account ID is required."); return; }

      const payload = {
  account_name: name,
  client_id: clientId,
  account_id: accId,
  host_email: hostEmail
};

if (secret) payload.client_secret = secret;


      ui.accounts.setModalLoading("edit", true);
      try {
        await api.editAccount(origName, payload);
        ui.modal.close("editModal");
        await this.load();
        ui.toast.show(`Account "${name}" updated.`, "success");
      } catch (err) {
        ui.accounts.setModalLoading("edit", false);
        ui.accounts.showModalError("edit", err.message || "Failed to update account.");
      }
    },

    async deleteFromModal() {
      const name = $("editOrigName").value;
      if (!confirm(`Delete account "${name}"? This cannot be undone.`)) return;
      ui.accounts.setModalLoading("edit", true, "Deleting…");
      try {
        await api.deleteAccount(name);
        ui.modal.close("editModal");
        await this.load();
        ui.toast.show(`Account "${name}" deleted.`, "success");
      } catch (err) {
        ui.accounts.setModalLoading("edit", false);
        ui.accounts.showModalError("edit", err.message || "Failed to delete account.");
      }
    },

    async quickDelete(name) {
      if (!confirm(`Delete account "${name}"? This cannot be undone.`)) return;
      try {
        await api.deleteAccount(name);
        await this.load();
        ui.toast.show(`Account "${name}" deleted.`, "success");
      } catch (err) {
        ui.toast.show(err.message || "Failed to delete account.", "error");
      }
    },
  },

  // ── Sync ───────────────────────────────────────────────────
  sync: {
    async run() {
      ui.sync.clearFeedback();
      poller.stop();

      const fromDate = $("from_date").value;
      const toDate   = $("to_date").value;
      const checked  = document.querySelector('input[name="zoom_account"]:checked');

      if (!checked)            { ui.sync.showError("Please select a Zoom account."); return; }
      if (!fromDate)           { ui.sync.showError("Please select a From Date."); return; }
      if (!toDate)             { ui.sync.showError("Please select a To Date."); return; }
      if (fromDate > toDate)   { ui.sync.showError("From Date must be on or before To Date."); return; }

      ui.sync.setLoading(true, "Starting Sync…");
      try {
        const { job_id } = await api.startSync({
          zoom_account: checked.value,
          from_date:    fromDate,
          to_date:      toDate,
        });
        ui.sync.setLoading(true, "Sync Running…");
        poller.start(job_id);
      } catch (err) {
        ui.sync.setLoading(false);
        const msg = err.name === "TypeError" && err.message.includes("fetch")
          ? `Cannot reach the server. Make sure the backend is running at ${CONFIG.BASE_URL}`
          : err.message || "An unexpected error occurred. Please try again.";
        ui.sync.showError(msg);
      }
    },
  },
};

// ─────────────────────────────────────────────────────────────
// Utilities
// ─────────────────────────────────────────────────────────────
function delay(ms) { return new Promise(res => setTimeout(res, ms)); }

// ─────────────────────────────────────────────────────────────
// 9. Bootstrap — wire everything up on DOMContentLoaded
// ─────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  // Initial screen state
  ui.login.show();
  router.go("sync");

  // Login screen
  $("loginBtn").addEventListener("click", handlers.login.submit);
  $("loginPwToggle").addEventListener("click", handlers.login.togglePassword);
  $("logoutBtn").addEventListener("click", handlers.login.logout);

  // Nav
  $("navSync").addEventListener("click",     () => router.go("sync"));
  $("navAccounts").addEventListener("click", () => router.go("accounts"));

  // Sync page
  $("executeBtn").addEventListener("click", handlers.sync.run);

  // Accounts page
  $("openAddModalBtn").addEventListener("click", handlers.accounts.openAdd.bind(handlers.accounts));

  // Add modal
  $("addSaveBtn").addEventListener("click",    handlers.accounts.saveAdd.bind(handlers.accounts));
  $("addCancelBtn").addEventListener("click",  () => ui.modal.close("addModal"));
  $("addModal").addEventListener("click",      (e) => ui.modal.onOverlayClick(e, "addModal"));

  // Edit modal
  $("editSaveBtn").addEventListener("click",   handlers.accounts.saveEdit.bind(handlers.accounts));
  $("editDeleteBtn").addEventListener("click", handlers.accounts.deleteFromModal.bind(handlers.accounts));
  $("editCancelBtn").addEventListener("click", () => ui.modal.close("editModal"));
  $("editModal").addEventListener("click",     (e) => ui.modal.onOverlayClick(e, "editModal"));

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      if ($("loginScreen").style.display !== "none")           handlers.login.submit();
      else if ($("addModal").classList.contains("open"))       handlers.accounts.saveAdd.call(handlers.accounts);
      else if ($("editModal").classList.contains("open"))      handlers.accounts.saveEdit.call(handlers.accounts);
    }
    if (e.key === "Escape") {
      ui.modal.close("addModal");
      ui.modal.close("editModal");
    }
  });
});