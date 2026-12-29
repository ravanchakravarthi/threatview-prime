# ThreatView Prime 🛡️

### A Tiered Threat Intelligence Dashboard

**Live Application:** https://threatview-prime.onrender.com  
**GitHub Repository:** https://github.com/ravanchakravarthi/threatview-prime

---

## 1. Project Overview

ThreatView Prime is a web-based threat intelligence dashboard designed to help security teams monitor, investigate, and manage potential cybersecurity threats.

The platform integrates threat intelligence sources and provides a centralized interface for tracking incidents, investigations, and Indicators of Compromise (IOCs).

## 2. Key Features

- **Security Dashboard:** Monitor incidents, investigations, threats, and IOCs.
- **Threat Intelligence Integration:** Retrieve threat information through AlienVault OTX and URLhaus.
- **Incident Management:** Create, track, update, and resolve security incidents.
- **Investigation Management:** Create and organize threat investigations.
- **IOC Management:** Track indicators associated with suspicious activity.
- **Data Source Monitoring:** Check the configuration status of intelligence sources.
- **Live Dashboard:** Access the deployed application through a web browser.

## 3. Technology Stack

| Component | Technology |
|---|---|
| Backend | Node.js |
| Server Framework | Express.js |
| Frontend | HTML, CSS, JavaScript |
| Data Storage | JSON-based storage |
| Threat Intelligence | AlienVault OTX, URLhaus |
| Version Control | Git and GitHub |
| Deployment | Render |

## 4. System Architecture

The application follows a simple client-server architecture.

1. The frontend provides the dashboard interface.
2. The Express.js backend handles API requests.
3. Threat intelligence integrations retrieve external threat information.
4. The application manages incident, investigation, and IOC records.
5. Dashboard statistics display the available security information.

## 5. Installation and Setup

### Prerequisites
- Node.js
- npm
- Git

### Clone the repository

```bash
git clone https://github.com/ravanchakravarthi/threatview-prime.git
```

### Navigate to the project directory

```bash
cd threatview-prime
```

### Install dependencies

```bash
npm install
```

### Configure environment variables

Create a `.env` file in the project root:

```env
PORT=3000
OTX_API_KEY=your_otx_api_key
URLHAUS_API_KEY=your_urlhaus_api_key
PHISHTANK_API_KEY=
```

Use your own API credentials. Never publish actual API keys.

### Start the application

```bash
npm start
```

For development:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## 6. API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Check application health |
| GET | `/api/intelligence/sources` | View intelligence sources |
| GET | `/api/dashboard/stats` | Retrieve dashboard statistics |
| GET | `/api/incidents` | Retrieve incidents |
| POST | `/api/incidents` | Create an incident |
| PATCH | `/api/incidents/:id` | Update an incident |
| GET | `/api/investigations` | Retrieve investigations |
| POST | `/api/intelligence/otx/lookup` | Perform OTX lookup |
| POST | `/api/intelligence/urlhaus/lookup` | Perform URLhaus lookup |

## 7. Threat Intelligence Sources

**AlienVault OTX**

Used to retrieve threat intelligence information and investigate indicators such as IP addresses.

**URLhaus**

Used to investigate URLs associated with potentially malicious activity.

**PhishTank**

Planned as an additional phishing intelligence integration. API configuration is currently pending.

## 8. Deployment

ThreatView Prime is deployed using Render.

**Live URL:** https://threatview-prime.onrender.com

The application is accessible through a web browser without requiring a local development environment.

*Note: The current application uses JSON-based local storage. Persistent storage configuration should be considered for reliable long-term production data retention on the hosting platform.*

## 9. Security Considerations

- API credentials are maintained through environment variables.
- `.env` files are excluded using `.gitignore`.
- API credentials should never be committed to public repositories.
- Threat intelligence results should be verified before taking security actions.

## 10. Future Enhancements

- Complete PhishTank integration.
- Add automated threat intelligence collection.
- Implement scheduled data ingestion.
- Improve threat visualization and analytics.
- Introduce role-based access control.
- Implement persistent production database storage.
- Add advanced threat correlation and alerting.

## 11. Author

**G. Bharath Shiva Kumar**  
B.Tech – Computer Science and Engineering  
Cybersecurity Specialization

---

**ThreatView Prime — Simplifying Threat Intelligence and Security Incident Management.**