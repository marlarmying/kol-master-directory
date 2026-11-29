
let allKols = [];
let visibleKols = [];
let lastFocused = null;
let activeModal = null; // 'detail' | 'add'

/* ---------- Helpers ---------- */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

function safeUrl(u) {
  const v = String(u || "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  if (/^(www\.|[\w-]+\.[a-z]{2,})/i.test(v)) return "https://" + v;
  return "";
}

/* ---------- CSV parser ---------- */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let val = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        val += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        val += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(val.trim());
        val = "";
      } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
        row.push(val.trim());
        rows.push(row);
        row = [];
        val = "";
        if (ch === "\r") i++;
      } else {
        val += ch;
      }
    }
  }

  if (val.length || row.length) {
    row.push(val.trim());
    rows.push(row);
  }

  return rows;
}

/* ---------- Google Drive image normalization ---------- */
function normalizeDriveUrl(url) {
  if (!url) return FALLBACK_IMG;

  const clean = String(url).trim();
  const match =
    clean.match(/\/d\/([a-zA-Z0-9_-]+)/) ||
    clean.match(/[?&]id=([a-zA-Z0-9_-]+)/);

  if (match && match[1]) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w800`;
  }

  return clean.startsWith("http") ? clean : FALLBACK_IMG;
}

/* ---------- Data loading ---------- */
async function loadSheetData() {
  const gridEl = document.getElementById("kolGrid");
  const refreshBtn = document.getElementById("refreshBtn");

  closeDetail();

  refreshBtn.disabled = true;
  refreshBtn.textContent = "Refreshing...";
  document.getElementById("resultCount").textContent = "";

  gridEl.innerHTML =
    `<div id="statusMsg" class="status-msg">Loading KOL data...</div>`;

  try {
    const separator = CSV_URL.includes("?") ? "&" : "?";
    const res = await fetch(`${CSV_URL}${separator}_=${Date.now()}`);

    if (!res.ok) throw new Error("Failed to fetch CSV data");

    const csvText = await res.text();
    const rows = parseCSV(csvText);

    const parsed = [];

    for (const c of rows) {
      const getVal = (idx) =>
        c[idx] !== undefined ? String(c[idx]).trim() : "";

      const name = getVal(1);
      const type = getVal(2);

      if (!name || !type || name.toLowerCase().includes("influencer name")) {
        continue;
      }

      parsed.push({
        no: getVal(0),
        name,
        type,
        niche: getVal(3),
        fbFollowers: getVal(4),
        ttFollowers: getVal(5),
        rate: getVal(6) || "TBC",
        status: getVal(7) || "N/A",
        slot: getVal(8) || "TBC",
        fbLink: getVal(9),
        ttLink: getVal(10),
        phone: getVal(11),
        imageUrl: normalizeDriveUrl(getVal(12)),
        decision: getVal(13) || "Pending Review",
        remarks: getVal(14)
      });
    }

    allKols = parsed;
    populateFilters(parsed);
    renderKols();

    if (!parsed.length) {
      gridEl.innerHTML =
        `<div class="status-msg">No valid KOL data found in the sheet.</div>`;
    }

  } catch (err) {
    console.error(err);

    gridEl.innerHTML =
      `<div class="status-msg error">
        Unable to fetch data. Check your connection and select Refresh Data.
      </div>`;

  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = "Refresh Data";
  }
}

/* ---------- Populate filters ---------- */
function populateFilters(items) {
  const typeSel = document.getElementById("typeFilter");
  const nicheSel = document.getElementById("nicheFilter");

  const prevType = typeSel.value;
  const prevNiche = nicheSel.value;

  const types = [...new Set(items.map(i => i.type).filter(Boolean))];
  const niches = [...new Set(items.map(i => i.niche).filter(Boolean))];

  typeSel.innerHTML =
    `<option value="">All Influencer Types</option>` +
    types.map(t =>
      `<option value="${esc(t)}">${esc(t)}</option>`
    ).join("");

  nicheSel.innerHTML =
    `<option value="">All Niches</option>` +
    niches.map(n =>
      `<option value="${esc(n)}">${esc(n)}</option>`
    ).join("");

  if (types.includes(prevType)) typeSel.value = prevType;
  if (niches.includes(prevNiche)) nicheSel.value = prevNiche;
}

/* ---------- Main card grid ---------- */
function renderKols() {
  const q = document.getElementById("searchInput").value.toLowerCase().trim();
  const selectedType = document.getElementById("typeFilter").value;
  const selectedNiche = document.getElementById("nicheFilter").value;

  const filtered = allKols.filter(item => {
    const matchType = !selectedType || item.type === selectedType;
    const matchNiche = !selectedNiche || item.niche === selectedNiche;

    const matchQuery = !q ||
      item.name.toLowerCase().includes(q) ||
      item.niche.toLowerCase().includes(q) ||
      item.status.toLowerCase().includes(q) ||
      item.decision.toLowerCase().includes(q);

    return matchType && matchNiche && matchQuery;
  });

  visibleKols = filtered;

  const gridEl = document.getElementById("kolGrid");
  const countEl = document.getElementById("resultCount");

  countEl.textContent = allKols.length
    ? `Showing ${filtered.length} of ${allKols.length} influencers`
    : "";

  if (!filtered.length) {
    gridEl.innerHTML =
      `<div class="status-msg">No matching influencers found.</div>`;
    return;
  }

  gridEl.innerHTML = filtered.map((k, i) => `
    <article class="card">
      <div class="card-photo">
        <img
          src="${esc(k.imageUrl)}"
          alt="${esc(k.name)}"
          loading="lazy"
          referrerpolicy="no-referrer"
          onerror="this.onerror=null;this.src=FALLBACK_IMG"
        />
      </div>

      <div class="card-body">
        <div class="badges">
          <span class="badge">${esc(k.type)}</span>
          ${k.niche
            ? `<span class="badge niche">${esc(k.niche)}</span>`
            : ""}
        </div>

        <h2 class="name">${esc(k.name)}</h2>

        <button
          type="button"
          class="btn-detail"
          data-index="${i}"
          aria-label="See more detail about ${esc(k.name)}"
        >
          See More Detail
        </button>
      </div>
    </article>
  `).join("");
}

/* ---------- Detail modal ---------- */
function row(label, value, cls) {
  const has =
    value &&
    String(value).trim() &&
    String(value).trim() !== "-";

  return `
    <div class="detail-row">
      <dt>${esc(label)}</dt>
      <dd class="${has ? (cls || "") : "empty"}">
        ${has ? esc(value) : "Not available"}
      </dd>
    </div>
  `;
}

function openDetail(index) {
  const k = visibleKols[index];
  if (!k) return;

  lastFocused = document.activeElement;
  activeModal = "detail";

  const img = document.getElementById("detailImg");

  img.onerror = function () {
    this.onerror = null;
    this.src = FALLBACK_IMG;
  };

  img.src = k.imageUrl;
  img.alt = k.name;

  const fb = safeUrl(k.fbLink);
  const tt = safeUrl(k.ttLink);
  const phone = k.phone.trim();
  const phoneHref = phone.replace(/[^\d+]/g, "");

  document.getElementById("detailContent").innerHTML = `
    <div class="badges">
      <span class="badge">${esc(k.type)}</span>
      ${k.niche
        ? `<span class="badge niche">${esc(k.niche)}</span>`
        : ""}
    </div>

    <h2 id="detailName">${esc(k.name)}</h2>

    <section class="detail-section">
      <h3>Rate and reach</h3>
      <dl>
        ${row("Estimated Rate (MMK)", k.rate, "rate")}
        ${row("Facebook Followers", k.fbFollowers)}
        ${row("TikTok Followers", k.ttFollowers)}
      </dl>
    </section>

    <section class="detail-section">
      <h3>Status and schedule</h3>
      <dl>
        ${row("Outreach Status", k.status)}
        ${row("Management Decision", k.decision)}
        ${row("Available Date / Shooting Slot", k.slot)}
      </dl>
    </section>

    <section class="detail-section">
      <h3>Contact</h3>
      <dl>
        <div class="detail-row">
          <dt>Phone Number</dt>
          <dd class="${phone ? "" : "empty"}">
            ${phone
              ? `<a href="tel:${esc(phoneHref)}" style="color:inherit">${esc(phone)}</a>`
              : "Not available"}
          </dd>
        </div>
      </dl>

      <div class="link-buttons">
        ${fb
          ? `<a class="link-btn" href="${esc(fb)}" target="_blank" rel="noopener noreferrer">Facebook Link</a>`
          : `<span class="link-btn none">No Facebook link</span>`}

        ${tt
          ? `<a class="link-btn" href="${esc(tt)}" target="_blank" rel="noopener noreferrer">TikTok Link</a>`
          : `<span class="link-btn none">No TikTok link</span>`}
      </div>
    </section>

    ${k.remarks ? `
      <section class="detail-section">
        <h3>Remarks</h3>
        <div class="remarks">${esc(k.remarks)}</div>
      </section>
    ` : ""}
  `;

  const backdrop = document.getElementById("detailBackdrop");

  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");

  document.body.classList.add("modal-open");

  document.getElementById("detailModal").scrollTop = 0;
  document.getElementById("detailClose").focus();
}

function closeDetail() {
  const backdrop = document.getElementById("detailBackdrop");

  if (!backdrop.classList.contains("open")) return;

  backdrop.classList.remove("open");
  backdrop.setAttribute("aria-hidden", "true");

  if (activeModal === "detail") {
    document.body.classList.remove("modal-open");
    activeModal = null;

    if (lastFocused && document.contains(lastFocused)) {
      lastFocused.focus();
    }

    lastFocused = null;
  }
}

/* ---------- Add Influencer modal ---------- */
function openAddForm() {
  lastFocused = document.activeElement;
  activeModal = "add";

  const form = document.getElementById("addForm");
  form.reset();

  const feedback = document.getElementById("formFeedback");
  feedback.className = "form-feedback";
  feedback.textContent = "";

  document.getElementById("addSubmit").disabled = false;

  const backdrop = document.getElementById("addBackdrop");

  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");

  document.body.classList.add("modal-open");

  document.getElementById("addModal").scrollTop = 0;
  document.getElementById("fName").focus();
}

function closeAddForm() {
  const backdrop = document.getElementById("addBackdrop");

  if (!backdrop.classList.contains("open")) return;

  backdrop.classList.remove("open");
  backdrop.setAttribute("aria-hidden", "true");

  if (activeModal === "add") {
    document.body.classList.remove("modal-open");
    activeModal = null;

    if (lastFocused && document.contains(lastFocused)) {
      lastFocused.focus();
    }

    lastFocused = null;
  }
}

function showFormFeedback(type, message) {
  const el = document.getElementById("formFeedback");

  el.className = "form-feedback show " + type;
  el.textContent = message;
}

/* ---------- Submit Influencer ---------- */
async function submitInfluencer(e) {
  e.preventDefault();

  const name = document.getElementById("fName").value.trim();

  if (!name) {
    showFormFeedback("error", "Influencer Name is required.");
    document.getElementById("fName").focus();
    return;
  }

  const payload = {
    name,
    type: document.getElementById("fType").value.trim(),
    niche: document.getElementById("fNiche").value.trim(),
    fbFollowers: document.getElementById("fFbFollowers").value.trim(),
    ttFollowers: document.getElementById("fTtFollowers").value.trim(),
    rate: document.getElementById("fRate").value.trim(),
    status: document.getElementById("fStatus").value.trim(),
    slot: document.getElementById("fSlot").value.trim(),
    fbLink: document.getElementById("fFbLink").value.trim(),
    ttLink: document.getElementById("fTtLink").value.trim(),
    phone: document.getElementById("fPhone").value.trim(),
    imageUrl: document.getElementById("fImage").value.trim(),
    decision: document.getElementById("fDecision").value.trim(),
    remarks: document.getElementById("fRemarks").value.trim()
  };

  const submitBtn = document.getElementById("addSubmit");

  submitBtn.disabled = true;

  showFormFeedback("loading", "Submitting influencer…");

  try {
    // no-cors: Apps Script web apps may block CORS.
    // Response body cannot be read in no-cors mode.
    await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      mode: "no-cors",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify(payload)
    });

    showFormFeedback(
      "success",
      "Submitted successfully. Refreshing directory…"
    );

    setTimeout(() => {
      closeAddForm();
      loadSheetData();
    }, 1200);

  } catch (err) {
    console.error(err);

    showFormFeedback(
      "error",
      "Submission failed. Check your connection and try again."
    );

    submitBtn.disabled = false;
  }
}

/* ---------- Events ---------- */
document.getElementById("searchInput")
  .addEventListener("input", renderKols);

document.getElementById("typeFilter")
  .addEventListener("change", renderKols);

document.getElementById("nicheFilter")
  .addEventListener("change", renderKols);

document.getElementById("refreshBtn")
  .addEventListener("click", loadSheetData);

document.getElementById("kolGrid")
  .addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-detail");

    if (btn) {
      openDetail(Number(btn.dataset.index));
    }
  });

document.getElementById("detailClose")
  .addEventListener("click", closeDetail);

document.getElementById("detailBackdrop")
  .addEventListener("click", (e) => {
    if (e.target.id === "detailBackdrop") {
      closeDetail();
    }
  });

document.getElementById("addInfluencerBtn")
  .addEventListener("click", openAddForm);

document.getElementById("addClose")
  .addEventListener("click", closeAddForm);

document.getElementById("addCancel")
  .addEventListener("click", closeAddForm);

document.getElementById("addBackdrop")
  .addEventListener("click", (e) => {
    if (e.target.id === "addBackdrop") {
      closeAddForm();
    }
  });

document.getElementById("addForm")
  .addEventListener("submit", submitInfluencer);

/* ---------- Keyboard events ---------- */
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (activeModal === "detail") {
      closeDetail();
    } else if (activeModal === "add") {
      closeAddForm();
    }

    return;
  }

  if (e.key === "Tab" && activeModal === "detail") {
    const f = [
      ...document.getElementById("detailModal")
        .querySelectorAll("a[href], button")
    ];

    if (!f.length) return;

    const first = f[0];
    const last = f[f.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});

/* ---------- Initial load ---------- */
loadSheetData();