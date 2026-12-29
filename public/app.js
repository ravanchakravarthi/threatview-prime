
const API = "/api";

let incidents = [];
let investigations = [];
let incidentChart = null;
let analyticsChart = null;

const $ = (id) => document.getElementById(id);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#039;"
  })[char]);
}

async function api(path, options = {}) {
  const response = await fetch(API + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }

  return data;
}

function toast(message, error = false) {
  const element = $("toast");
  if (!element) return;

  element.textContent = message;
  element.className = `toast show${error ? " error" : ""}`;

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    element.className = "toast";
  }, 3200);
}

function showPage(page) {
  document.querySelectorAll(".page").forEach(section => {
    section.classList.toggle("active", section.id === page);
  });

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  const activeButton = document.querySelector(
    `.nav-item[data-page="${page}"]`
  );

  if (activeButton && $("page-title")) {
    $("page-title").textContent = activeButton.textContent.trim();
  }

  if (page === "analytics") renderAnalytics();
}

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => showPage(button.dataset.page));
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => showPage(button.dataset.go));
});

function getSeverityClass(severity) {
  return String(severity || "low").toLowerCase();
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleString();
}

function displayValue(value, fallback = "Not provided") {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }
  return String(value);
}

function renderSources(sources = []) {
  const container = $("source-list");
  const providerContainer = $("intelligence-sources");

  if (!container || !providerContainer) return;
  if (!Array.isArray(sources)) sources = [];

  const count = sources.filter(source => source.configured).length;

  if ($("source-count")) $("source-count").textContent = count;
  if ($("connected-sources")) $("connected-sources").textContent = count;

  if (!sources.length) {
    container.innerHTML = '<p class="muted">No source information available.</p>';
    providerContainer.innerHTML = '<p class="muted">No providers available.</p>';
    return;
  }

  container.innerHTML = sources.map(source => `
    <div class="source-row">
      <div>
        <div class="source-name">${escapeHTML(source.name)}</div>
        <div class="source-meta">Threat intelligence provider</div>
      </div>
      <span class="status-pill ${source.configured ? "good" : "off"}">
        ${source.configured ? "● Connected" : "● Not configured"}
      </span>
    </div>
  `).join("");

  providerContainer.innerHTML = sources.map(source => `
    <div class="provider-card">
      <h4>${escapeHTML(source.name)}</h4>
      <p>${escapeHTML(source.name)} intelligence integration and source availability.</p>
      <span class="status-pill ${source.configured ? "good" : "off"}">
        ${source.configured ? "● Configured" : "● API key required"}
      </span>
    </div>
  `).join("");
}

async function loadSources() {
  try {
    const data = await api("/intelligence/sources");
    renderSources(data.sources || []);
  } catch (error) {
    if ($("source-list")) {
      $("source-list").innerHTML =
        `<p class="muted">${escapeHTML(error.message)}</p>`;
    }
    if ($("intelligence-sources")) {
      $("intelligence-sources").innerHTML =
        `<p class="muted">${escapeHTML(error.message)}</p>`;
    }
  }
}

async function loadIncidents() {
  try {
    const data = await api("/incidents");
    incidents = Array.isArray(data.incidents)
      ? data.incidents
      : Array.isArray(data.data) ? data.data : [];

    renderIncidents();
    updateDashboard();
  } catch (error) {
    if ($("incident-table")) {
      $("incident-table").innerHTML =
        `<tr><td colspan="5" class="empty">${escapeHTML(error.message)}</td></tr>`;
    }
    if ($("recent-incidents")) {
      $("recent-incidents").innerHTML =
        `<tr><td colspan="4" class="empty">${escapeHTML(error.message)}</td></tr>`;
    }
  }
}

function renderIncidents() {
  const table = $("incident-table");
  const recent = $("recent-incidents");

  if (!table || !recent) return;

  if (!incidents.length) {
    table.innerHTML =
      '<tr><td colspan="5" class="empty">No incidents recorded yet.</td></tr>';
    recent.innerHTML =
      '<tr><td colspan="4" class="empty">No incidents recorded yet.</td></tr>';
    return;
  }

  table.innerHTML = incidents.map(item => `
    <tr>
      <td>${escapeHTML(item.id ?? "—")}</td>
      <td>${escapeHTML(item.title ?? item.name ?? "Untitled incident")}</td>
      <td><span class="severity ${getSeverityClass(item.severity)}">${escapeHTML(item.severity ?? "Low")}</span></td>
      <td>${escapeHTML(item.status ?? "Open")}</td>
      <td>
        <select class="action-select" data-incident-id="${escapeHTML(item.id)}">
          <option value="">Update status</option>
          <option value="Open">Open</option>
          <option value="Investigating">Investigating</option>
          <option value="Resolved">Resolved</option>
        </select>
      </td>
    </tr>
  `).join("");

  recent.innerHTML = [...incidents].slice(0, 5).map(item => `
    <tr>
      <td>${escapeHTML(item.id ?? "—")}</td>
      <td>${escapeHTML(item.title ?? item.name ?? "Untitled incident")}</td>
      <td><span class="severity ${getSeverityClass(item.severity)}">${escapeHTML(item.severity ?? "Low")}</span></td>
      <td>${escapeHTML(item.status ?? "Open")}</td>
    </tr>
  `).join("");
}

/* DASHBOARD STATISTICS - UPDATED FOR 8 CARDS */

async function updateDashboard() {
  const resolved = incidents.filter(item =>
    ["resolved", "closed"].includes(
      String(item.status || "").toLowerCase()
    )
  ).length;

  const open = incidents.length - resolved;

  const critical = incidents.filter(item =>
    String(item.severity || "").toLowerCase() === "critical"
  ).length;

  // Local fallback values
  if ($("total-incidents")) {
    $("total-incidents").textContent = incidents.length;
  }

  if ($("open-incidents")) {
    $("open-incidents").textContent = open;
  }

  if ($("resolved-incidents")) {
    $("resolved-incidents").textContent = resolved;
  }

  if ($("critical-incidents")) {
    $("critical-incidents").textContent = critical;
  }

  if ($("total-investigations")) {
    $("total-investigations").textContent = investigations.length;
  }

  try {
    const data = await api("/dashboard/stats");
    const stats = data.stats || data.data || data;

    // Backend statistics are authoritative
    if (stats.totalIncidents !== undefined && $("total-incidents")) {
      $("total-incidents").textContent = stats.totalIncidents;
    }

    if (stats.openIncidents !== undefined && $("open-incidents")) {
      $("open-incidents").textContent = stats.openIncidents;
    }

    if (stats.resolvedIncidents !== undefined && $("resolved-incidents")) {
      $("resolved-incidents").textContent = stats.resolvedIncidents;
    }

    if (stats.criticalIncidents !== undefined && $("critical-incidents")) {
      $("critical-incidents").textContent = stats.criticalIncidents;
    }

    if (stats.totalInvestigations !== undefined && $("total-investigations")) {
      $("total-investigations").textContent = stats.totalInvestigations;
    }

    if (stats.totalThreats !== undefined && $("total-threats")) {
      $("total-threats").textContent = stats.totalThreats;
    }

    if (stats.totalIOCs !== undefined && $("total-iocs")) {
      $("total-iocs").textContent = stats.totalIOCs;
    }

  } catch (error) {
    console.warn("Dashboard statistics unavailable:", error.message);
  }

  drawIncidentChart();
}

function drawIncidentChart() {
  if (typeof Chart === "undefined" || !$("incident-chart")) return;

  const counts = ["Low", "Medium", "High", "Critical"].map(level =>
    incidents.filter(item =>
      String(item.severity || "Low").toLowerCase() === level.toLowerCase()
    ).length
  );

  if (incidentChart) incidentChart.destroy();

  incidentChart = new Chart($("incident-chart"), {
    type: "bar",
    data: {
      labels: ["Low", "Medium", "High", "Critical"],
      datasets: [{
        label: "Incidents",
        data: counts,
        backgroundColor: ["#36d6a0", "#f4bd58", "#ff9a64", "#ff6474"],
        borderRadius: 5,
        borderSkipped: false
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          ticks: { color: "#8493a9" },
          grid: { display: false }
        },
        y: {
          beginAtZero: true,
          ticks: { color: "#8493a9", precision: 0 },
          grid: { color: "#223047" }
        }
      }
    }
  });
}

function renderAnalytics() {
  if (typeof Chart === "undefined" || !$("analytics-chart")) return;

  const levels = ["Low", "Medium", "High", "Critical"];
  const counts = levels.map(level =>
    incidents.filter(item =>
      String(item.severity || "Low").toLowerCase() === level.toLowerCase()
    ).length
  );

  if ($("severity-summary")) {
    $("severity-summary").innerHTML = levels.map((level, index) => `
      <div class="severity-item">
        <span class="severity ${level.toLowerCase()}">${level}</span>
        <strong>${counts[index]}</strong>
      </div>
    `).join("");
  }

  if (analyticsChart) analyticsChart.destroy();

  analyticsChart = new Chart($("analytics-chart"), {
    type: "doughnut",
    data: {
      labels: levels,
      datasets: [{
        data: counts,
        backgroundColor: ["#36d6a0", "#f4bd58", "#ff9a64", "#ff6474"],
        borderColor: "#101927",
        borderWidth: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#b8c5d7", padding: 20 }
        }
      }
    }
  });
}

/* INCIDENT CREATION */

if ($("incident-form")) {
  $("incident-form").addEventListener("submit", async event => {
    event.preventDefault();

    const button = event.submitter;
    if (button) button.disabled = true;

    const payload = {
      title: $("incident-title").value.trim(),
      severity: $("incident-severity").value,
      description: $("incident-description").value.trim()
    };

    try {
      await api("/incidents", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      $("incident-form").reset();
      toast("Incident created successfully.");
      await loadIncidents();
    } catch (error) {
      toast(error.message, true);
    } finally {
      if (button) button.disabled = false;
    }
  });
}

if ($("incident-table")) {
  $("incident-table").addEventListener("change", async event => {
    const select = event.target.closest("[data-incident-id]");
    if (!select || !select.value) return;

    const id = select.dataset.incidentId;
    const status = select.value;

    try {
      await api(`/incidents/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      toast("Incident status updated.");
      await loadIncidents();
    } catch (error) {
      toast(error.message, true);
      select.value = "";
    }
  });
}

/* IOC SOURCE SELECTOR */

const iocForm = $("ioc-form");

if (iocForm && !$("ioc-source")) {
  iocForm.insertAdjacentHTML("afterbegin", `
    <div id="ioc-source-control" style="margin-bottom:14px;">
      <label for="ioc-source" style="display:block;margin-bottom:7px;font-size:12px;font-weight:700;letter-spacing:.08em;">
        INTELLIGENCE SOURCE
      </label>
      <select id="ioc-source" class="action-select" style="width:100%;max-width:360px;padding:11px 12px;">
        <option value="otx">AlienVault OTX — IP / Domain / URL / Hash</option>
        <option value="urlhaus">URLhaus — Malicious URL lookup</option>
      </select>
      <p id="ioc-source-hint" class="muted" style="margin-top:7px;">
        OTX supports IPv4, domains, URLs and MD5/SHA1/SHA256 hashes.
      </p>
    </div>
  `);
}

if ($("ioc-source")) {
  $("ioc-source").addEventListener("change", () => {
    $("ioc-source-hint").textContent =
      $("ioc-source").value === "urlhaus"
        ? "URLhaus accepts a complete HTTP or HTTPS URL."
        : "OTX supports IPv4, domains, URLs and MD5/SHA1/SHA256 hashes.";
  });
}

/* ANALYST REPORT UI HELPERS */

function reportCard(label, value, extra = "") {
  return `
    <div class="tv-report-card">
      <span class="tv-report-label">${escapeHTML(label)}</span>
      <strong class="tv-report-value">${escapeHTML(value)}</strong>
      ${extra ? `<span class="tv-report-extra">${escapeHTML(extra)}</span>` : ""}
    </div>
  `;
}

function reportSection(title, content) {
  return `
    <section class="tv-report-section">
      <h4>${escapeHTML(title)}</h4>
      ${content}
    </section>
  `;
}

function reportTag(value) {
  return `<span class="tv-report-tag">${escapeHTML(value)}</span>`;
}

function renderOTXReport(investigation, rawData) {
  const result = investigation.result || {};
  const pulseInfo = result.pulse_info || {};
  const pulses = Array.isArray(pulseInfo.pulses) ? pulseInfo.pulses : [];
  const validations = Array.isArray(result.validation) ? result.validation : [];
  const falsePositives = Array.isArray(result.false_positive)
    ? result.false_positive
    : [];

  const pulseCount = investigation.pulseCount ?? pulseInfo.count ?? 0;
  const reputation = investigation.reputation ?? result.reputation;
  const country = investigation.country ?? result.country_name;
  const asn = investigation.asn ?? result.asn;

  const hasValidationWarnings = validations.length > 0;
  const assessment = pulses.length
    ? "OTX pulse matches returned"
    : "No OTX pulse matches returned";

  const validationHTML = hasValidationWarnings
    ? validations.map(item => `
        <div class="tv-report-warning">
          <span class="tv-report-warning-icon">!</span>
          <div>
            <strong>${escapeHTML(item.name || item.source || "Provider validation")}</strong>
            <p>${escapeHTML(item.message || "Provider validation information returned.")}</p>
          </div>
        </div>
      `).join("")
    : '<p class="tv-report-muted">No validation messages were returned by OTX.</p>';

  const pulseHTML = pulses.length
    ? `<div class="tv-report-list">
        ${pulses.slice(0, 8).map(pulse => `
          <article class="tv-report-list-item">
            <strong>${escapeHTML(pulse.name || pulse.title || "Untitled pulse")}</strong>
            <p>${escapeHTML(pulse.description || "No description supplied.")}</p>
            <span>${escapeHTML(pulse.author_name || pulse.adversary || "Source details unavailable")}</span>
          </article>
        `).join("")}
      </div>`
    : '<p class="tv-report-muted">OTX returned zero associated pulses for this indicator. This alone does not prove the indicator is safe.</p>';

  const falsePositiveHTML = falsePositives.length
    ? `<div class="tv-report-list">
        ${falsePositives.map(item => `
          <article class="tv-report-list-item">
            <strong>${escapeHTML(item.assessment || "False-positive assessment")}</strong>
            <p>Assessment date: ${escapeHTML(formatDate(item.assessment_date))}</p>
            <span>Report date: ${escapeHTML(formatDate(item.report_date))}</span>
          </article>
        `).join("")}
      </div>`
    : '<p class="tv-report-muted">No false-positive assessment records were returned.</p>';

  const tags = Array.isArray(result.tags) ? result.tags : [];

  return `
    <div class="tv-analyst-report">
      <div class="tv-report-header">
        <div>
          <span class="tv-report-eyebrow">THREAT INTELLIGENCE REPORT</span>
          <h3>AlienVault OTX Analysis</h3>
          <p>Provider data summary for the submitted indicator.</p>
        </div>
        <span class="tv-report-provider">ALIENVAULT OTX</span>
      </div>

      <div class="tv-report-indicator">
        <span>INVESTIGATED INDICATOR</span>
        <strong>${escapeHTML(investigation.indicator || "—")}</strong>
        <div class="tv-report-indicator-meta">
          ${reportTag(investigation.type || "Unknown type")}
          ${reportTag("OTX")}
          ${reportTag("Lookup completed")}
        </div>
      </div>

      ${reportSection("Provider overview", `
        <div class="tv-report-grid">
          ${reportCard("OTX Reputation", displayValue(reputation, "Not provided"), "Provider-reported value")}
          ${reportCard("Pulse Count", displayValue(pulseCount, "Not provided"), "Associated OTX pulses")}
          ${reportCard("Country", displayValue(country), "Geo information from provider")}
          ${reportCard("ASN", displayValue(asn), "Network identifier")}
        </div>
      `)}

      ${reportSection("Analyst assessment", `
        <div class="tv-report-assessment">
          <span class="tv-report-assessment-icon">i</span>
          <div>
            <strong>${escapeHTML(assessment)}</strong>
            <p>
              ${pulses.length
                ? "OTX returned associated pulse records. Review the pulse details and context before making a decision."
                : "No pulse matches were returned. Absence of pulse data is not a clean verdict and does not guarantee safety."}
            </p>
          </div>
        </div>
        <p class="tv-report-muted">
          This report does not calculate an independent risk score or automatically classify the indicator as safe or malicious.
        </p>
      `)}

      ${reportSection("Provider validation", validationHTML)}

      ${reportSection("Associated threat pulses", pulseHTML)}

      ${reportSection("False-positive records", falsePositiveHTML)}

      ${reportSection("Additional network details", `
        <div class="tv-report-grid">
          ${reportCard("Country code", displayValue(result.country_code))}
          ${reportCard("Continent", displayValue(result.continent_code))}
          ${reportCard("Latitude", displayValue(result.latitude))}
          ${reportCard("Longitude", displayValue(result.longitude))}
          ${reportCard("City", displayValue(result.city))}
          ${reportCard("WHOIS reference", displayValue(result.whois))}
        </div>
      `)}

      ${tags.length ? reportSection("Provider tags", `
        <div class="tv-report-tags">${tags.map(reportTag).join("")}</div>
      `) : ""}

      <details class="tv-raw-response">
        <summary>View raw provider response</summary>
        <pre>${escapeHTML(JSON.stringify(rawData, null, 2))}</pre>
      </details>
    </div>
  `;
}

function renderURLhausReport(investigation, rawData) {
  const queryStatus = String(investigation.queryStatus || "unknown").toLowerCase();
  const tags = Array.isArray(investigation.tags) ? investigation.tags : [];
  const hasMatch = queryStatus === "ok" || queryStatus === "found";

  const statusText = hasMatch
    ? "URLhaus returned a matching record"
    : queryStatus === "no_results"
      ? "No matching URLhaus record"
      : `Provider query status: ${queryStatus}`;

  const assessmentText = queryStatus === "no_results"
    ? "The submitted URL was not found in the URLhaus results returned by this lookup. This does not prove that the URL is safe."
    : hasMatch
      ? "A URLhaus record was returned. Review its threat classification, status, tags and dates before taking action."
      : "The provider did not return enough matching information for a conclusive assessment.";

  const tagHTML = tags.length
    ? `<div class="tv-report-tags">${tags.map(reportTag).join("")}</div>`
    : '<p class="tv-report-muted">No tags returned by URLhaus.</p>';

  return `
    <div class="tv-analyst-report">
      <div class="tv-report-header">
        <div>
          <span class="tv-report-eyebrow">THREAT INTELLIGENCE REPORT</span>
          <h3>URLhaus URL Analysis</h3>
          <p>Provider data summary for the submitted URL.</p>
        </div>
        <span class="tv-report-provider">URLHAUS</span>
      </div>

      <div class="tv-report-indicator">
        <span>INVESTIGATED INDICATOR</span>
        <strong>${escapeHTML(investigation.indicator || "—")}</strong>
        <div class="tv-report-indicator-meta">
          ${reportTag(investigation.type || "URL")}
          ${reportTag("URLhaus")}
          ${reportTag("Lookup completed")}
        </div>
      </div>

      ${reportSection("Provider overview", `
        <div class="tv-report-grid">
          ${reportCard("Query status", displayValue(investigation.queryStatus))}
          ${reportCard("URL status", displayValue(investigation.urlStatus))}
          ${reportCard("Threat classification", displayValue(investigation.threat))}
          ${reportCard("Date added", formatDate(investigation.dateAdded))}
        </div>
      `)}

      ${reportSection("Analyst assessment", `
        <div class="tv-report-assessment">
          <span class="tv-report-assessment-icon">i</span>
          <div>
            <strong>${escapeHTML(statusText)}</strong>
            <p>${escapeHTML(assessmentText)}</p>
          </div>
        </div>
        <p class="tv-report-muted">
          URLhaus results describe records in its own database. No result must not be interpreted as a safe verdict.
        </p>
      `)}

      ${reportSection("URLhaus tags", tagHTML)}

      ${reportSection("Additional provider details", `
        <div class="tv-report-grid">
          ${reportCard("Indicator type", displayValue(investigation.type))}
          ${reportCard("Source", "URLhaus")}
          ${reportCard("Investigation ID", displayValue(investigation.id))}
          ${reportCard("Recorded at", formatDate(investigation.createdAt))}
        </div>
      `)}

      <details class="tv-raw-response">
        <summary>View raw provider response</summary>
        <pre>${escapeHTML(JSON.stringify(rawData, null, 2))}</pre>
      </details>
    </div>
  `;
}

function injectAnalystReportStyles() {
  if ($("tv-analyst-report-styles")) return;

  const style = document.createElement("style");
  style.id = "tv-analyst-report-styles";

  style.textContent = `
    .tv-analyst-report {
      margin-top: 18px;
      color: #dce6f3;
      font-size: 13px;
    }

    .tv-report-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      padding: 20px;
      border: 1px solid #26384b;
      border-radius: 13px;
      background: linear-gradient(120deg, #142638, #111c2b);
    }

    .tv-report-eyebrow {
      color: #45d6a1;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: .16em;
    }

    .tv-report-header h3 {
      margin: 8px 0 5px;
      color: #f2f7fc;
      font-size: 19px;
    }

    .tv-report-header p {
      margin: 0;
      color: #91a2b8;
    }

    .tv-report-provider {
      padding: 7px 10px;
      border: 1px solid #315b56;
      border-radius: 7px;
      color: #69e0b2;
      background: #12352f;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: .08em;
    }

    .tv-report-indicator {
      margin-top: 13px;
      padding: 18px;
      border: 1px solid #293b50;
      border-radius: 12px;
      background: #101c2b;
    }

    .tv-report-indicator > span {
      display: block;
      margin-bottom: 9px;
      color: #8499b1;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: .12em;
    }

    .tv-report-indicator > strong {
      display: block;
      overflow-wrap: anywhere;
      color: #f1f6fc;
      font-size: 17px;
      line-height: 1.5;
    }

    .tv-report-indicator-meta,
    .tv-report-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-top: 12px;
    }

    .tv-report-tag {
      display: inline-flex;
      align-items: center;
      padding: 5px 9px;
      border: 1px solid #34465c;
      border-radius: 6px;
      color: #b8c9dc;
      background: #1a293b;
      font-size: 11px;
    }

    .tv-report-section {
      margin-top: 14px;
      padding: 18px;
      border: 1px solid #29394c;
      border-radius: 12px;
      background: #111d2b;
    }

    .tv-report-section h4 {
      margin: 0 0 14px;
      color: #eaf1fa;
      font-size: 13px;
      font-weight: 750;
    }

    .tv-report-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
      gap: 10px;
    }

    .tv-report-card {
      min-width: 0;
      padding: 13px;
      border: 1px solid #293d51;
      border-radius: 9px;
      background: #152437;
    }

    .tv-report-label {
      display: block;
      margin-bottom: 8px;
      color: #8fa2b9;
      font-size: 10px;
      font-weight: 750;
      letter-spacing: .07em;
      text-transform: uppercase;
    }

    .tv-report-value {
      display: block;
      overflow-wrap: anywhere;
      color: #e9f2fc;
      font-size: 14px;
      line-height: 1.5;
    }

    .tv-report-extra {
      display: block;
      margin-top: 5px;
      color: #8295ab;
      font-size: 10px;
    }

    .tv-report-assessment {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 14px;
      border: 1px solid #34506a;
      border-radius: 9px;
      background: #172b3e;
    }

    .tv-report-assessment-icon,
    .tv-report-warning-icon {
      display: inline-flex;
      flex: 0 0 23px;
      width: 23px;
      height: 23px;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      color: #9ed8ff;
      background: #244766;
      font-weight: 800;
    }

    .tv-report-assessment strong,
    .tv-report-warning strong {
      color: #e7f1fc;
    }

    .tv-report-assessment p,
    .tv-report-warning p {
      margin: 5px 0 0;
      color: #a5b6c9;
      line-height: 1.6;
    }

    .tv-report-muted {
      margin: 12px 0 0;
      color: #879ab0;
      font-size: 11px;
      line-height: 1.6;
    }

    .tv-report-warning {
      display: flex;
      gap: 11px;
      margin-top: 9px;
      padding: 12px;
      border: 1px solid #594c34;
      border-radius: 9px;
      background: #2b281f;
    }

    .tv-report-warning-icon {
      color: #ffd18a;
      background: #554329;
    }

    .tv-report-list {
      display: grid;
      gap: 9px;
    }

    .tv-report-list-item {
      padding: 12px;
      border: 1px solid #293d51;
      border-radius: 9px;
      background: #152437;
    }

    .tv-report-list-item strong {
      color: #e6eff9;
    }

    .tv-report-list-item p {
      margin: 6px 0;
      color: #a5b6c9;
      line-height: 1.5;
    }

    .tv-report-list-item span {
      color: #8196ad;
      font-size: 10px;
    }

    .tv-raw-response {
      margin-top: 14px;
      padding: 14px;
      border: 1px solid #29394c;
      border-radius: 10px;
      background: #0d1724;
    }

    .tv-raw-response summary {
      cursor: pointer;
      color: #9fb4ca;
      font-size: 12px;
      font-weight: 700;
    }

    .tv-raw-response pre {
      max-height: 360px;
      overflow: auto;
      margin-top: 13px;
      padding: 13px;
      border-radius: 8px;
      color: #b8d7ce;
      background: #09121c;
      font-size: 11px;
      line-height: 1.6;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    @media (max-width: 600px) {
      .tv-report-header { padding: 15px; }
      .tv-report-section { padding: 14px; }
      .tv-report-indicator > strong { font-size: 14px; }
    }
  `;

  document.head.appendChild(style);
}

/* IOC INVESTIGATION */

if ($("ioc-form")) {
  $("ioc-form").addEventListener("submit", async event => {
    event.preventDefault();

    const indicator = $("ioc-input").value.trim();
    const source = $("ioc-source")?.value || "otx";
    const button = $("investigate-btn");
    const result = $("ioc-result");

    if (!indicator || !button || !result) return;

    if (source === "urlhaus" && !/^https?:\/\/\S+$/i.test(indicator)) {
      result.innerHTML = `
        <div class="result-content">
          <span class="status-pill bad">Invalid URL</span>
          <p>URLhaus lookup kosam complete http:// or https:// URL enter cheyyi.</p>
        </div>
      `;
      toast("URLhaus requires a complete HTTP or HTTPS URL.", true);
      return;
    }

    button.disabled = true;
    button.textContent = "Investigating...";
    result.innerHTML = '<p class="muted">Querying selected intelligence provider...</p>';

    const endpoint = source === "urlhaus"
      ? "/intelligence/urlhaus/lookup"
      : "/intelligence/otx/lookup";

    const sourceName = source === "urlhaus" ? "URLhaus" : "AlienVault OTX";

    try {
      const data = await api(endpoint, {
        method: "POST",
        body: JSON.stringify({ indicator })
      });

      const investigation = data.investigation || {};

      injectAnalystReportStyles();

      result.innerHTML = source === "urlhaus"
        ? renderURLhausReport(investigation, data)
        : renderOTXReport(investigation, data);

      toast(`${sourceName} investigation completed.`);

      await loadInvestigations();
      await updateDashboard();
    } catch (error) {
      result.innerHTML = `
        <div class="result-content">
          <span class="status-pill bad">Investigation failed</span>
          <p>${escapeHTML(error.message)}</p>
          <p class="muted">Check the selected provider configuration and server response.</p>
        </div>
      `;
      toast(error.message, true);
    } finally {
      button.disabled = false;
      button.innerHTML = '<i data-lucide="search"></i> Investigate';
      if (window.lucide) lucide.createIcons();
    }
  });
}

/* INVESTIGATION HISTORY */

async function loadInvestigations() {
  try {
    const data = await api("/investigations");

    investigations = Array.isArray(data.investigations)
      ? data.investigations
      : Array.isArray(data.data) ? data.data : [];

    if ($("total-investigations")) {
      $("total-investigations").textContent = investigations.length;
    }

    if (!$("investigation-history")) return;

    $("investigation-history").innerHTML = investigations.length
      ? `<table>
          <thead>
            <tr>
              <th>INDICATOR</th>
              <th>TYPE</th>
              <th>SOURCE</th>
              <th>DATE</th>
            </tr>
          </thead>
          <tbody>
            ${investigations.slice(0, 10).map(item => `
              <tr>
                <td>${escapeHTML(item.indicator ?? item.value ?? "—")}</td>
                <td>${escapeHTML(item.type ?? item.indicatorType ?? "—")}</td>
                <td>${escapeHTML(item.source ?? "—")}</td>
                <td>${escapeHTML(formatDate(item.createdAt ?? item.timestamp))}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>`
      : '<p class="empty">No investigations recorded yet.</p>';

    // Keep dashboard investigation count in sync.
    if ($("total-investigations")) {
      $("total-investigations").textContent = investigations.length;
    }
  } catch (error) {
    if ($("investigation-history")) {
      $("investigation-history").innerHTML =
        `<p class="muted">${escapeHTML(error.message)}</p>`;
    }
  }
}

/* APPLICATION INITIALIZATION */

async function initialize() {
  if ($("current-date")) {
    $("current-date").textContent = new Date().toLocaleDateString(
      undefined,
      { weekday: "short", day: "numeric", month: "short", year: "numeric" }
    );
  }

  if (window.lucide) lucide.createIcons();

  try {
    const health = await api("/health");

    if (health.success) {
      await Promise.all([
        loadSources(),
        loadIncidents(),
        loadInvestigations()
      ]);

      // Refresh statistics after all data has loaded.
      await updateDashboard();

      toast("ThreatView Prime connected to backend.");
    }
  } catch (error) {
    toast("Backend connection failed: " + error.message, true);
  }
}

initialize();
