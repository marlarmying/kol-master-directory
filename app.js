const SHEET_ID = "1jWs4cUaCZCF3kT48K11jZcAsIht8cDOlwzhpp-R05IA";
const SHEET_GID = "0";
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbx_REPLACE_WITH_YOUR_DEPLOYMENT_ID/exec";

let kolRecords = [];
let pendingAuthAction = null;
let editingRecord = null;

/* ---------- Helpers ---------- */
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getInitials(name) {
  const parts = String(name || "?").trim().split(/\s+/);
  return parts.slice(0, 2).map(p => p[0] || "").join("").toUpperCase() || "?";
}

function showFeedback(elId, type, message) {
  const el = document.getElementById(elId);
  el.className = `feedback ${type}`;
  el.textContent = message;
  el.classList.remove("hidden");
}

function hideFeedback(elId) {
  const el = document.getElementById(elId);
  el.className = "feedback hidden";
  el.textContent = "";
}

/* ---------- Fetch & Parse Google Sheet GViz JSON ---------- */
async function loadSheetData() {
  const syncEl = document.getElementById("syncStatus");
  syncEl.textContent = "Syncing with Google Sheet…";

  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?gid=${SHEET_GID}&tqx=out:json&t=${Date.now()}`;

  try {
    const res = await fetch(url);
    const rawText = await res.text();
    const jsonMatch = rawText.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);?$/);
    if (!jsonMatch) throw new Error("Unable to parse Google Sheet response");

    const parsed = JSON.parse(jsonMatch[1]);
    const rows = parsed.table?.rows || [];

    kolRecords = rows
      .map((row, idx) => {
        const c = row.c || [];
        const val = (i) => (c[i] && c[i].v !== null && c[i].v !== undefined ? String(c[i].v).trim() : "");
        return {
          rowIndex: idx + 2,
          no: val(0),
          name: val(1),
          type: val(2),
          niche: val(3),
          fbFollowers: val(4),
          ttFollowers: val(5),
          rate: val(6),
          status: val(7) || "Not Contacted Yet",
          slot: val(8) || "TBC",
          fbLink: val(9),
          ttLink: val(10),
          phone: val(11),
          imageUrl: val(12),
          decision: val(13) || "Pending Review",
          remarks: val(14),
          updatedBy: val(15),
          updatedAt: val(16)
        };
      })
      .filter(item => item.name !== "");

    populateFilters();
    renderCards();
    syncEl.textContent = `Synced just now (${kolRecords.length} records)`;
  } catch (err) {
    console.error(err);
    syncEl.textContent = "Sync error — check Sheet sharing/ID";
  }
}

function populateFilters() {
  const fillSelect = (id, values, defaultLabel) => {
    const select = document.getElementById(id);
    const current = select.value;
    const unique = [...new Set(values.filter(Boolean))].sort();
    select.innerHTML = `<option value="">${defaultLabel}</option>` +
      unique.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
    if (unique.includes(current)) select.value = current;
  };

  fillSelect("typeFilter", kolRecords.map(r => r.type), "All Types");
  fillSelect("statusFilter", kolRecords.map(r => r.status), "All Statuses");
  fillSelect("decisionFilter", kolRecords.map(r => r.decision), "All Decisions");
}

function getFilteredRecords() {
  const q = document.getElementById("searchInput").value.trim().toLowerCase();
  const typeVal = document.getElementById("typeFilter").value;
  const statusVal = document.getElementById("statusFilter").value;
  const decisionVal = document.getElementById("decisionFilter").value;

  return kolRecords.filter(r => {
    if (typeVal && r.type !== typeVal) return false;
    if (statusVal && r.status !== statusVal) return false;
    if (decisionVal && r.decision !== decisionVal) return false;
    if (!q) return true;
    return [r.name, r.niche, r.type, r.phone, r.updatedBy, r.remarks]
      .some(field => String(field || "").toLowerCase().includes(q));
  });
}

function renderCards() {
  const grid = document.getElementById("kolGrid");
  const filtered = getFilteredRecords();

  document.getElementById("totalCount").textContent = String(kolRecords.length);
  document.getElementById("filteredCount").textContent = String(filtered.length);

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="stat-pill">No matching KOL records found.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((kol) => {
    const avatarHtml = kol.imageUrl
      ? `<img class="avatar" src="${escapeHtml(kol.imageUrl)}" alt="${escapeHtml(kol.name)}" onerror="this.outerHTML='<div class=\\'avatar\\'>${escapeHtml(getInitials(kol.name))}</div>'" />`
      : `<div class="avatar">${escapeHtml(getInitials(kol.name))}</div>`;

    const lastUpdatedText = kol.updatedBy
      ? `Last updated by <strong>${escapeHtml(kol.updatedBy)}</strong>${kol.updatedAt ? ` · ${escapeHtml(kol.updatedAt)}` : ""}`
      : `Last updated: <strong>Not recorded yet</strong>`;

    return `
      <article class="kol-card" data-row="${kol.rowIndex}">
        <div>
          <div class="card-top">
            ${avatarHtml}
            <div>
              <div class="kol-name">${escapeHtml(kol.name)}</div>
              <div class="kol-meta">${escapeHtml(kol.type || "General")} · ${escapeHtml(kol.niche || "No Niche")}</div>
            </div>
          </div>

          <div class="badge-row" style="margin-top: 10px;">
            <span class="badge status">${escapeHtml(kol.status)}</span>
            <span class="badge">${escapeHtml(kol.decision)}</span>
          </div>

          <div class="metrics-list" style="margin-top: 10px;">
            <div>FB: <strong>${escapeHtml(kol.fbFollowers || "-")}</strong> · TT: <strong>${escapeHtml(kol.ttFollowers || "-")}</strong></div>
            <div>Est. Rate: <strong>${escapeHtml(kol.rate || "-")}</strong></div>
            <div>Slot: <strong>${escapeHtml(kol.slot)}</strong></div>
          </div>
        </div>

        <div>
          <div class="last-updated-box">${lastUpdatedText}</div>
          <div class="card-actions">
            <button type="button" class="btn-ghost" onclick="openDetailByRow(${kol.rowIndex})">Details</button>
            <button type="button" class="btn-ghost" onclick="requestEditByRow(${kol.rowIndex})">Edit</button>
            <button type="button" class="btn-danger" onclick="requestDeleteByRow(${kol.rowIndex})">Delete</button>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

/* ---------- Detail Modal ---------- */
window.openDetailByRow = function(rowIndex) {
  const kol = kolRecords.find(r => r.rowIndex === rowIndex);
  if (!kol) return;

  const linksHtml = [
    kol.fbLink ? `<a href="${escapeHtml(kol.fbLink)}" target="_blank" rel="noopener">Facebook Profile</a>` : "",
    kol.ttLink ? `<a href="${escapeHtml(kol.ttLink)}" target="_blank" rel="noopener">TikTok Profile</a>` : ""
  ].filter(Boolean).join(" · ");

  document.getElementById("detailContent").innerHTML = `
    <h2 style="margin-bottom: 10px;">${escapeHtml(kol.name)}</h2>
    <div class="metrics-list">
      <div><strong>Type:</strong> ${escapeHtml(kol.type || "-")}</div>
      <div><strong>Niche:</strong> ${escapeHtml(kol.niche || "-")}</div>
      <div><strong>FB / TT Followers:</strong> ${escapeHtml(kol.fbFollowers || "-")} / ${escapeHtml(kol.ttFollowers || "-")}</div>
      <div><strong>Estimated Rate:</strong> ${escapeHtml(kol.rate || "-")}</div>
      <div><strong>Outreach Status:</strong> ${escapeHtml(kol.status)}</div>
      <div><strong>Shooting Slot:</strong> ${escapeHtml(kol.slot)}</div>
      <div><strong>Phone:</strong> ${escapeHtml(kol.phone || "-")}</div>
      <div><strong>Decision:</strong> ${escapeHtml(kol.decision)}</div>
      <div><strong>Remarks:</strong> ${escapeHtml(kol.remarks || "-")}</div>
      <div><strong>Last Updated By:</strong> ${escapeHtml(kol.updatedBy || "Not recorded yet")}</div>
      <div><strong>Last Updated At:</strong> ${escapeHtml(kol.updatedAt || "-")}</div>
      ${linksHtml ? `<div style="margin-top: 6px;">${linksHtml}</div>` : ""}
    </div>
  `;

  const backdrop = document.getElementById("detailBackdrop");
  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
};

function closeDetail() {
  const backdrop = document.getElementById("detailBackdrop");
  backdrop.classList.remove("open");
  backdrop.setAttribute("aria-hidden", "true");
  if (!document.querySelector(".backdrop.open")) {
    document.body.classList.remove("modal-open");
  }
}

/* ---------- Add / Edit Form Modal ---------- */
function openFormModal(record = null) {
  editingRecord = record;
  hideFeedback("formFeedback");

  document.getElementById("formTitle").textContent = record ? `Edit KOL — ${record.name}` : "Add New KOL";
  document.getElementById("fAdderWrap").classList.toggle("hidden", Boolean(record));

  document.getElementById("fName").value = record?.name || "";
  document.getElementById("fType").value = record?.type || "";
  document.getElementById("fNiche").value = record?.niche || "";
  document.getElementById("fFbFollowers").value = record?.fbFollowers || "";
  document.getElementById("fTtFollowers").value = record?.ttFollowers || "";
  document.getElementById("fRate").value = record?.rate || "";
  document.getElementById("fStatus").value = record?.status || "Not Contacted Yet";
  document.getElementById("fSlot").value = record?.slot || "TBC";
  document.getElementById("fFbLink").value = record?.fbLink || "";
  document.getElementById("fTtLink").value = record?.ttLink || "";
  document.getElementById("fPhone").value = record?.phone || "";
  document.getElementById("fImageUrl").value = record?.imageUrl || "";
  document.getElementById("fDecision").value = record?.decision || "Pending Review";
  document.getElementById("fUpdatedByAdd").value = "";
  document.getElementById("fRemarks").value = record?.remarks || "";

  const backdrop = document.getElementById("formBackdrop");
  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

function closeAddForm() {
  const backdrop = document.getElementById("formBackdrop");
  backdrop.classList.remove("open");
  backdrop.setAttribute("aria-hidden", "true");
  editingRecord = null;
  if (!document.querySelector(".backdrop.open")) {
    document.body.classList.remove("modal-open");
  }
}

function collectFormData() {
  return {
    name: document.getElementById("fName").value.trim(),
    type: document.getElementById("fType").value.trim(),
    niche: document.getElementById("fNiche").value.trim(),
    fbFollowers: document.getElementById("fFbFollowers").value.trim(),
    ttFollowers: document.getElementById("fTtFollowers").value.trim(),
    rate: document.getElementById("fRate").value.trim(),
    status: document.getElementById("fStatus").value.trim() || "Not Contacted Yet",
    slot: document.getElementById("fSlot").value.trim() || "TBC",
    fbLink: document.getElementById("fFbLink").value.trim(),
    ttLink: document.getElementById("fTtLink").value.trim(),
    phone: document.getElementById("fPhone").value.trim(),
    imageUrl: document.getElementById("fImageUrl").value.trim(),
    decision: document.getElementById("fDecision").value.trim() || "Pending Review",
    remarks: document.getElementById("fRemarks").value.trim()
  };
}

async function sendMutation(requestBody) {
  await fetch(APPS_SCRIPT_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(requestBody)
  });
}

async function handleKolFormSubmit(e) {
  e.preventDefault();
  const data = collectFormData();
  if (!data.name) {
    showFeedback("formFeedback", "error", "Influencer Name is required.");
    return;
  }

  if (!editingRecord) {
    const saveBtn = document.getElementById("saveFormBtn");
    saveBtn.disabled = true;
    showFeedback("formFeedback", "loading", "Saving new KOL to Google Sheet…");
    const addedBy = document.getElementById("fUpdatedByAdd").value.trim() || "Marketing Team";

    try {
      await sendMutation({
        action: "add",
        updatedBy: addedBy,
        data
      });
      showFeedback("formFeedback", "success", "Added! Refreshing directory…");
      setTimeout(() => {
        closeAddForm();
        loadSheetData();
      }, 1500);
    } catch (err) {
      showFeedback("formFeedback", "error", err.message || "Failed to add record.");
    } finally {
      saveBtn.disabled = false;
    }
    return;
  }

  // Editing existing record requires passcode + updater name
  pendingAuthAction = {
    type: "edit",
    kol: editingRecord,
    data
  };
  openAuthModal("edit", editingRecord);
}

/* ---------- Passcode + Updater Auth Modal ---------- */
window.requestEditByRow = function(rowIndex) {
  const kol = kolRecords.find(r => r.rowIndex === rowIndex);
  if (!kol) return;
  openFormModal(kol);
};

window.requestDeleteByRow = function(rowIndex) {
  const kol = kolRecords.find(r => r.rowIndex === rowIndex);
  if (!kol) return;
  pendingAuthAction = { type: "delete", kol };
  openAuthModal("delete", kol);
};

function openAuthModal(actionType, kol) {
  hideFeedback("authFeedback");
  document.getElementById("authConfirmBtn").disabled = false;
  document.getElementById("authPasscodeInput").value = "";
  document.getElementById("authUpdaterSelect").value = "";
  document.getElementById("authCustomUpdaterInput").value = "";
  document.getElementById("authCustomUpdaterWrap").classList.add("hidden");

  document.getElementById("authTitle").textContent =
    actionType === "delete"
      ? `Delete "${kol.name}"? Are you marketer? 🤪`
      : `Save edit for "${kol.name}"? Are you marketer? 🤪`;

  const backdrop = document.getElementById("authBackdrop");
  backdrop.classList.add("open", "top-layer");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

function closeAuthModal() {
  const backdrop = document.getElementById("authBackdrop");
  backdrop.classList.remove("open", "top-layer");
  backdrop.setAttribute("aria-hidden", "true");
  pendingAuthAction = null;
  if (!document.querySelector(".backdrop.open")) {
    document.body.classList.remove("modal-open");
  }
}

function getSelectedUpdater() {
  const sel = document.getElementById("authUpdaterSelect").value;
  if (sel === "__custom__") {
    return document.getElementById("authCustomUpdaterInput").value.trim();
  }
  return sel.trim();
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  if (!pendingAuthAction) return;

  const updatedBy = getSelectedUpdater();
  const passcode = document.getElementById("authPasscodeInput").value.trim();

  if (!updatedBy) {
    showFeedback("authFeedback", "error", "Please select or enter who is making this change.");
    return;
  }
  if (!passcode) {
    showFeedback("authFeedback", "error", "Please enter the marketing team keyword! 🤪");
    return;
  }

  const confirmBtn = document.getElementById("authConfirmBtn");
  confirmBtn.disabled = true;
  showFeedback("authFeedback", "loading", "Applying changes to Google Sheet…");

  const { type, kol, data } = pendingAuthAction;
  const body = {
    action: type,
    passcode,
    updatedBy,
    rowIndex: kol.rowIndex,
    originalName: kol.name
  };
  if (type === "edit") {
    body.data = data;
  }

  try {
    await sendMutation(body);
    showFeedback(
      "authFeedback",
      "success",
      type === "delete" ? "Delete sent! Refreshing…" : "Update sent! Refreshing…"
    );
    setTimeout(() => {
      closeAuthModal();
      closeAddForm();
      closeDetail();
      loadSheetData();
    }, 1500);
  } catch (err) {
    showFeedback("authFeedback", "error", err.message || "Action failed.");
    confirmBtn.disabled = false;
  }
}

/* ---------- Session-Once 15-Minute Funny Break System ---------- */
const FUNNY_QUESTIONS = [
  { emoji: "🤪", text: "အရမ်း အလုပ်ကြိုးစားနေတာပေါ့?" },
  { emoji: "😴", text: "အိပ်ချင်နေပြီလား? ကော်ဖီလေး သွားဖျော်သောက်ပါဦး!" },
  { emoji: "💸", text: "လစာ ကုန်သွားပြီလား? KOL Rate တွေကြည့်ပြီး သက်ပြင်းချမနေနဲ့တော့!" },
  { emoji: "☕", text: "Campaign Deadline နီးလို့ caffeine နတ်ပူးနေပြီလား?" },
  { emoji: "🧘‍♂️", text: "၁၅ မိနစ်တောင် ပြည့်သွားပြီ! မျက်လုံးလေး ခဏမှေးပြီး ညောင်းညာတာ ဖြေလိုက်ဦး!" }
];

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const SESSION_SHOWN_KEY = "kol_break_shown_this_session";
const SESSION_Q_INDEX_KEY = "kol_break_next_q_index";

function getNextQuestionForSession() {
  const prevIndexRaw = sessionStorage.getItem(SESSION_Q_INDEX_KEY);
  const prevIndex = prevIndexRaw !== null ? parseInt(prevIndexRaw, 10) : -1;
  const nextIndex = (prevIndex + 1) % FUNNY_QUESTIONS.length;
  sessionStorage.setItem(SESSION_Q_INDEX_KEY, String(nextIndex));
  return FUNNY_QUESTIONS[nextIndex];
}

function showFunnyBreakModal() {
  if (sessionStorage.getItem(SESSION_SHOWN_KEY) === "true") return;

  sessionStorage.setItem(SESSION_SHOWN_KEY, "true");
  const q = getNextQuestionForSession();

  document.getElementById("breakEmoji").textContent = q.emoji;
  document.getElementById("breakQuestionText").textContent = q.text;

  const backdrop = document.getElementById("breakBackdrop");
  backdrop.classList.add("open", "top-layer");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

function closeBreakModal() {
  const backdrop = document.getElementById("breakBackdrop");
  if (!backdrop.classList.contains("open")) return;

  backdrop.classList.remove("open", "top-layer");
  backdrop.setAttribute("aria-hidden", "true");
  if (!document.querySelector(".backdrop.open")) {
    document.body.classList.remove("modal-open");
  }
}

/* ---------- Bilingual Guide Switch & Init ---------- */
document.querySelectorAll(".lang-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".lang-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    const lang = btn.dataset.lang;
    document.getElementById("guideContentMm").classList.toggle("hidden", lang !== "mm");
    document.getElementById("guideContentEn").classList.toggle("hidden", lang !== "en");
  });
});

document.getElementById("authUpdaterSelect").addEventListener("change", (e) => {
  document.getElementById("authCustomUpdaterWrap").classList.toggle("hidden", e.target.value !== "__custom__");
});

document.getElementById("refreshBtn").addEventListener("click", loadSheetData);
document.getElementById("openAddBtn").addEventListener("click", () => openFormModal(null));
document.getElementById("closeDetailBtn").addEventListener("click", closeDetail);
document.getElementById("closeFormBtn").addEventListener("click", closeAddForm);
document.getElementById("cancelFormBtn").addEventListener("click", closeAddForm);
document.getElementById("closeAuthBtn").addEventListener("click", closeAuthModal);
document.getElementById("cancelAuthBtn").addEventListener("click", closeAuthModal);
document.getElementById("kolForm").addEventListener("submit", handleKolFormSubmit);
document.getElementById("authForm").addEventListener("submit", handleAuthSubmit);

document.getElementById("searchInput").addEventListener("input", renderCards);
document.getElementById("typeFilter").addEventListener("change", renderCards);
document.getElementById("statusFilter").addEventListener("change", renderCards);
document.getElementById("decisionFilter").addEventListener("change", renderCards);

document.getElementById("breakContinueBtn").addEventListener("click", closeBreakModal);
document.getElementById("breakCoffeeBtn").addEventListener("click", closeBreakModal);

if (sessionStorage.getItem(SESSION_SHOWN_KEY) !== "true") {
  setTimeout(showFunnyBreakModal, FIFTEEN_MINUTES_MS);
}

loadSheetData();
