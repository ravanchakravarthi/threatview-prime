
const express = require("express");
const dotenv = require("dotenv");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "database.json");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (!fs.existsSync(DB_FILE)) {
  fs.writeFileSync(
    DB_FILE,
    JSON.stringify({ investigations: [], incidents: [] }, null, 2)
  );
}

function readDB() {
  try {
    const data = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    return {
      investigations: Array.isArray(data.investigations) ? data.investigations : [],
      incidents: Array.isArray(data.incidents) ? data.incidents : []
    };
  } catch (error) {
    throw new Error("Database read failed: " + error.message);
  }
}

function writeDB(data) {
  const tempFile = DB_FILE + ".tmp";
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2));
  fs.renameSync(tempFile, DB_FILE);
}

function makeId() {
  return crypto.randomUUID();
}

function detectIndicator(value) {
  const indicator = String(value || "").trim();

  if (!indicator) return null;

  const ipv4 =
    /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;

  if (ipv4.test(indicator)) return "IPv4";
  if (/^https?:\/\//i.test(indicator)) return "URL";
  if (/^[a-fA-F0-9]{32}$/.test(indicator)) return "MD5";
  if (/^[a-fA-F0-9]{40}$/.test(indicator)) return "SHA1";
  if (/^[a-fA-F0-9]{64}$/.test(indicator)) return "SHA256";

  if (
    /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/.test(
      indicator
    )
  ) {
    return "Domain";
  }

  return null;
}

async function fetchWithTimeout(url, options = {}, timeout = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

function saveInvestigation(indicator, type, source, result) {
  const db = readDB();

  const investigation = {
    id: makeId(),
    indicator,
    type,
    source,
    result,
    createdAt: new Date().toISOString()
  };

  db.investigations.unshift(investigation);
  db.investigations = db.investigations.slice(0, 500);

  writeDB(db);
  return investigation;
}

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "OPERATIONAL",
    project: "THREATVIEW",
    version: "1.0.0",
    timestamp: new Date().toISOString()
  });
});

app.get("/api/intelligence/sources", (req, res) => {
  const urlhausKey = process.env.URLHAUS_API_KEY || process.env.URLHAUS_AUTH_KEY;

  res.json({
    success: true,
    sources: [
      {
        name: "AlienVault OTX",
        id: "otx",
        configured: Boolean(process.env.OTX_API_KEY),
        status: process.env.OTX_API_KEY ? "Configured" : "Not configured"
      },
      {
        name: "URLhaus",
        id: "urlhaus",
        configured: Boolean(urlhausKey),
        status: urlhausKey ? "Configured" : "API key required"
      },
      {
        name: "PhishTank",
        id: "phishtank",
        configured: Boolean(process.env.PHISHTANK_API_KEY),
        status: process.env.PHISHTANK_API_KEY ? "Configured" : "Not configured"
      }
    ]
  });
});

app.post("/api/intelligence/otx/lookup", async (req, res) => {
  try {
    const indicator = String(req.body.indicator || "").trim();
    const type = detectIndicator(indicator);

    if (!type) {
      return res.status(400).json({
        success: false,
        message: "Invalid or unsupported indicator."
      });
    }

    if (!process.env.OTX_API_KEY) {
      return res.status(503).json({
        success: false,
        message: "AlienVault OTX API key is not configured."
      });
    }

    const endpointTypes = {
      IPv4: "IPv4",
      Domain: "domain",
      URL: "URL",
      MD5: "file",
      SHA1: "file",
      SHA256: "file"
    };

    const endpoint =
      "https://otx.alienvault.com/api/v1/indicators/" +
      endpointTypes[type] +
      "/" +
      encodeURIComponent(indicator) +
      "/general";

    const response = await fetchWithTimeout(
      endpoint,
      {
        method: "GET",
        headers: {
          "X-OTX-API-KEY": process.env.OTX_API_KEY,
          Accept: "application/json"
        }
      },
      30000
    );

    const responseText = await response.text();
    let data = {};

    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      data = { message: responseText };
    }

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        message:
          data.detail ||
          data.message ||
          `AlienVault OTX returned HTTP ${response.status}.`,
        status: response.status
      });
    }

    const pulseCount = Number(data.pulse_info?.count || 0);

    const result = {
      indicator,
      type,
      source: "AlienVault OTX",
      pulseCount,
      reputation: data.reputation ?? 0,
      country: data.country_name || data.country || "Unknown",
      asn: data.asn || "Unknown",
      validation: data.validation || [],
      sections: data.sections || [],
      raw: data
    };

    const investigation = saveInvestigation(
      indicator,
      type,
      "AlienVault OTX",
      result
    );

    return res.json({
      success: true,
      investigation,
      result,
      data,
      createdAt: investigation.createdAt
    });
  } catch (error) {
    const timeout = error.name === "AbortError";

    return res.status(timeout ? 504 : 500).json({
      success: false,
      message: timeout
        ? "AlienVault OTX request timed out. Please try again."
        : error.message
    });
  }
});

app.post("/api/intelligence/urlhaus/lookup", async (req, res) => {
  try {
    const indicator = String(req.body.indicator || "").trim();
    const type = detectIndicator(indicator);

    if (!indicator) {
      return res.status(400).json({
        success: false,
        message: "Indicator is required."
      });
    }

    if (type !== "URL") {
      return res.status(400).json({
        success: false,
        message: "URLhaus lookup requires a valid URL."
      });
    }

    let parsedUrl;

    try {
      parsedUrl = new URL(indicator);
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid URL format."
      });
    }

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return res.status(400).json({
        success: false,
        message: "Only HTTP and HTTPS URLs are supported."
      });
    }

    const apiKey =
      process.env.URLHAUS_API_KEY || process.env.URLHAUS_AUTH_KEY;

    if (!apiKey) {
      return res.status(503).json({
        success: false,
        message: "URLhaus Auth-Key is not configured."
      });
    }

    const body = new URLSearchParams();
    body.append("url", indicator);

    const response = await fetchWithTimeout(
      "https://urlhaus-api.abuse.ch/v1/url/",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "Auth-Key": apiKey
        },
        body: body.toString()
      },
      20000
    );

    const responseText = await response.text();
    let data = {};

    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      data = { message: responseText };
    }

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        message:
          response.status === 401
            ? "URLhaus authentication failed. Check your Auth-Key."
            : data.message || `URLhaus returned HTTP ${response.status}.`,
        status: response.status
      });
    }

    const result = {
      indicator,
      type: "URL",
      source: "URLhaus",
      queryStatus: data.query_status || "unknown",
      urlStatus: data.url_status || "unknown",
      threat: data.threat || "Unknown",
      tags: data.tags || [],
      dateAdded: data.date_added || null,
      raw: data
    };

    const investigation = saveInvestigation(
      indicator,
      "URL",
      "URLhaus",
      result
    );

    return res.json({
      success: true,
      investigation,
      result,
      data,
      createdAt: investigation.createdAt
    });
  } catch (error) {
    const timeout = error.name === "AbortError";

    return res.status(timeout ? 504 : 500).json({
      success: false,
      message: timeout
        ? "URLhaus request timed out. Please try again."
        : error.message
    });
  }
});

app.get("/api/investigations", (req, res) => {
  try {
    const db = readDB();
    res.json({
      success: true,
      investigations: db.investigations
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

app.post("/api/incidents", (req, res) => {
  try {
    const db = readDB();

    const incident = {
      id: makeId(),
      title: String(req.body.title || "Untitled Incident"),
      description: String(req.body.description || ""),
      indicator: String(req.body.indicator || ""),
      severity: String(req.body.severity || "Medium"),
      status: String(req.body.status || "Open"),
      assignedTo: String(req.body.assignedTo || ""),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    db.incidents.unshift(incident);
    writeDB(db);

    res.status(201).json({
      success: true,
      incident
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

app.get("/api/incidents", (req, res) => {
  try {
    const db = readDB();
    res.json({
      success: true,
      incidents: db.incidents
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

app.patch("/api/incidents/:id", (req, res) => {
  try {
    const db = readDB();

    const index = db.incidents.findIndex(
      item => item.id === req.params.id
    );

    if (index === -1) {
      return res.status(404).json({
        success: false,
        message: "Incident not found."
      });
    }

    const allowedFields = [
      "title",
      "description",
      "indicator",
      "severity",
      "status",
      "assignedTo"
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        db.incidents[index][field] = req.body[field];
      }
    }

    db.incidents[index].updatedAt = new Date().toISOString();
    writeDB(db);

    res.json({
      success: true,
      incident: db.incidents[index]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

app.get("/api/dashboard/stats", (req, res) => {
  try {
    const db = readDB();
    const incidents = db.incidents;
    const investigations = db.investigations;

    const openIncidents = incidents.filter(
      item => !["resolved", "closed"].includes(
        String(item.status).toLowerCase()
      )
    ).length;

    const criticalIncidents = incidents.filter(
      item => String(item.severity).toLowerCase() === "critical"
    ).length;

    const resolvedIncidents = incidents.filter(
      item => ["resolved", "closed"].includes(
        String(item.status).toLowerCase()
      )
    ).length;

    res.json({
      success: true,
      stats: {
        totalIncidents: incidents.length,
        openIncidents,
        criticalIncidents,
        resolvedIncidents,
        totalInvestigations: investigations.length,
        totalThreats: investigations.length,
        totalIOCs: investigations.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found."
  });
});

app.use((error, req, res, next) => {
  console.error("Server error:", error.message);
  res.status(500).json({
    success: false,
    message: "Internal server error."
  });
});

app.listen(PORT, () => {
  console.log("------------------------------------");
  console.log("THREATVIEW SERVER");
  console.log("------------------------------------");
  console.log("Status: OPERATIONAL");
  console.log(`Port: ${PORT}`);
  console.log(`URL: http://localhost:${PORT}`);
  console.log(`Health: http://localhost:${PORT}/api/health`);
  console.log("------------------------------------");
});
