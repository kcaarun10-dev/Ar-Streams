import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import https from "https";
import http from "http";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Pre-configure high-compatibility agents
const httpsAgent = new https.Agent({
  rejectUnauthorized: false, // Bypass SSL cert issues common in IPTV streams
  minVersion: 'TLSv1',       // Support older TLS versions
  keepAlive: true,
});

const httpAgent = new http.Agent({
  keepAlive: true,
});

process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Robust Proxy Implementation with M3U8 Rewriting
  app.get("/api/proxy", async (req, res) => {
    const streamUrl = req.query.url as string;
    const customUA = req.query.ua as string;
    const customRef = req.query.ref as string;

    if (!streamUrl) {
      return res.status(400).send("No URL provided");
    }

    const performRequest = (url: string, retryCount = 0) => {
      try {
        const urlObj = new URL(url);
        const headers: any = {
          "User-Agent": customUA || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept": "*/*",
          "Accept-Language": "en-US,en;q=0.9",
          "Origin": urlObj.origin,
          "Referer": customRef || (urlObj.origin + "/"),
          "Sec-Fetch-Dest": "empty",
          "Sec-Fetch-Mode": "cors",
          "Sec-Fetch-Site": "cross-site",
          "X-Forwarded-For": "12.34.56.78", // Spoof a common US IP if needed
        };

        const requestModule = urlObj.protocol === "https:" ? https : http;
        const options: any = {
          headers,
          agent: urlObj.protocol === "https:" ? httpsAgent : httpAgent,
          timeout: 15000,
        };

        if (urlObj.protocol === "https:") {
          options.servername = urlObj.hostname;
          options.ciphers = "DEFAULT@SECLEVEL=1";
        }

        const proxyReq = requestModule.get(url, options, async (proxyRes) => {
          // If redirected, handle it
          if (proxyRes.statusCode && proxyRes.statusCode >= 300 && proxyRes.statusCode < 400 && proxyRes.headers.location) {
            let redirectUrl = proxyRes.headers.location;
            if (!redirectUrl.startsWith("http")) {
              redirectUrl = new URL(redirectUrl, url).href;
            }
            return performRequest(redirectUrl, retryCount);
          }

          const contentType = proxyRes.headers["content-type"] || "";
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Headers", "*");
          res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

          if (proxyRes.statusCode && proxyRes.statusCode >= 400) {
            res.status(proxyRes.statusCode);
            if (contentType) res.setHeader("Content-Type", contentType);
            return proxyRes.pipe(res);
          }

          if (contentType.includes("mpegurl") || contentType.includes("apple.mpegurl") || url.split('?')[0].endsWith(".m3u8") || url.split('?')[0].endsWith(".m3u")) {
            let body = "";
            proxyRes.on("data", (chunk) => body += chunk);
            proxyRes.on("end", () => {
              const baseUrl = url.substring(0, url.lastIndexOf("/") + 1);
              const lines = body.split("\n");
              
              const queryParams = [];
              if (customUA) queryParams.push(`ua=${encodeURIComponent(customUA)}`);
              if (customRef) queryParams.push(`ref=${encodeURIComponent(customRef)}`);
              const extraParams = queryParams.length > 0 ? `&${queryParams.join('&')}` : '';

              const rewrittenLines = lines.map(line => {
                line = line.trim();
                if (line && !line.startsWith("#")) {
                  let absoluteUrl = line;
                  if (!line.startsWith("http")) {
                    if (line.startsWith("/")) {
                      absoluteUrl = urlObj.origin + line;
                    } else {
                      absoluteUrl = baseUrl + line;
                    }
                  }
                  return `/api/proxy?url=${encodeURIComponent(absoluteUrl)}${extraParams}`;
                }
                if (line.startsWith("#") && (line.includes("URI=") || line.includes("URL="))) {
                  return line.replace(/(URI|URL)=["']?([^"']+)["']?/g, (match, attr, val) => {
                    let absoluteUrl = val;
                    if (!val.startsWith("http")) {
                      if (val.startsWith("/")) {
                        absoluteUrl = urlObj.origin + val;
                      } else {
                        absoluteUrl = baseUrl + val;
                      }
                    }
                    return `${attr}="/api/proxy?url=${encodeURIComponent(absoluteUrl)}${extraParams}"`;
                  });
                }
                return line;
              });

              res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
              res.send(rewrittenLines.join("\n"));
            });
          } else {
            if (contentType) res.setHeader("Content-Type", contentType);
            proxyRes.pipe(res);
          }
        });

        proxyReq.on("error", (error: any) => {
          if (retryCount < 2 && (error.code === 'EAI_AGAIN' || error.code === 'ETIMEDOUT' || error.code === 'ECONNRESET')) {
            console.log(`Retrying proxy for ${url} (${retryCount + 1}) due to ${error.code}`);
            return performRequest(url, retryCount + 1);
          }

          let statusCode = 502;
          let message = error.message;

          if (error.code === 'ENOTFOUND') {
            message = `DNS Error: Hostname ${urlObj.hostname} could not be resolved. This service may be offline or dead.`;
            console.warn(`Proxy DNS Error: ${urlObj.hostname} not found.`);
          } else if (error.code === 'ECONNREFUSED') {
            message = `Connection Refused: The source server at ${urlObj.host} refused the connection.`;
            console.warn(`Proxy Connection Refused: ${urlObj.host}`);
          } else {
            console.error("Proxy request error:", error);
          }

          if (error.message.includes('SSL') || error.message.includes('TLS') || error.code === 'EPROTO') {
            message = `SSL/TLS Handshake Failed: The server might use outdated encryption (Alert ${error.code || '80'}).`;
          }

          res.status(statusCode).json({ error: "ProxyError", code: error.code, message, url });
        });

      } catch (error: any) {
        res.status(500).send(error.message);
      }
    };

    performRequest(streamUrl);
  });

  app.get("/api/search-team", async (req, res) => {
    const query = req.query.q as string;
    if (!query || query.length < 2) {
      return res.json([]);
    }

    try {
      const prompt = `Search for sports teams (football clubs, national teams, etc.) matching "${query}". 
      Return a STRICT JSON array of objects. 
      Each object must have:
      - "name": Full name of the team
      - "logo": A high-quality public URL for their crest/logo (prefer Wikimedia SVG or transparent PNG)
      - "domain": The official website domain (e.g. "realmadrid.com") for favicon use.
      If no teams found, return []. 
      Do not include markdown formatting or extra text. Just the raw JSON.`;

      const result = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });
      
      const text = result.text?.trim() || "";
      
      // Sanitizing response if AI adds markdown blocks
      const jsonStart = text.indexOf('[');
      const jsonEnd = text.lastIndexOf(']');
      
      if (jsonStart !== -1 && jsonEnd !== -1) {
        const jsonContent = text.substring(jsonStart, jsonEnd + 1);
        try {
          const teams = JSON.parse(jsonContent);
          res.json(Array.isArray(teams) ? teams : []);
        } catch (e) {
          res.json([]);
        }
      } else {
        res.json([]);
      }
    } catch (error) {
      console.error("Gemini Search Error:", error);
      res.json([]); // Return empty array on error to prevent client crashes
    }
  });

  app.get("/api/sync-crichd", async (req, res) => {
    try {
      const scheduleUrl = "https://streamcrichd.com/update/schedule.php";
      
      const fetchSchedule = () => new Promise<string>((resolve, reject) => {
        https.get(scheduleUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          }
        }, (res) => {
          let data = "";
          res.on("data", (chunk) => data += chunk);
          res.on("end", () => resolve(data));
        }).on("error", reject);
      });

      const rawData = await fetchSchedule();
      
      const eventBlocks = rawData.match(/<article class="event[\s\S]*?<\/article>/g) || [];
      const extractedData = eventBlocks.slice(0, 40).map(block => {
        const title = block.match(/<h3 class="event-title">([^<]+)<\/h3>/)?.[1]?.trim() || "Unknown Match";
        const searchKeywords = block.match(/data-search="([^"]+)"/)?.[1]?.toLowerCase() || "";
        const timeHint = block.match(/title="([^"]+)"/)?.[1] || new Date().toISOString();
        const isLive = block.includes("event-live") || block.includes("Started");

        const channels: any[] = [];
        const channelMatches = block.matchAll(/<span class="channel-name">([^<]+)<\/span>[\s\S]*?<span class="channel-hd">hd=(\d+)<\/span>/g);
        for (const m of channelMatches) {
          channels.push({
            name: m[1].trim(),
            url: `https://streamcrichd.com/update/fetch.php?hd=${m[2]}`
          });
        }

        let team1 = "";
        let team2 = "";
        if (title.includes(" vs ")) {
          [team1, team2] = title.split(" vs ").map(t => t.trim());
        } else {
          team1 = title;
          team2 = "TBA";
        }

        let category = "football";
        if (searchKeywords.includes("cricket")) category = "cricket";
        else if (searchKeywords.includes("moto") || searchKeywords.includes("f1")) category = "motorsport";
        else if (searchKeywords.includes("wrestling") || searchKeywords.includes("wwe")) category = "wrestling";

        let startTimeISO = new Date().toISOString();
        try {
          startTimeISO = new Date(timeHint).toISOString();
        } catch (e) {}

        return { team1, team2, category, startTime: startTimeISO, status: isLive ? "live" : "upcoming", channels };
      });

      if (extractedData.length > 0) {
        return res.json(extractedData);
      }

      res.json([]);
    } catch (error) {
      console.error("Sync Error:", error);
      res.status(500).json({ error: "Sync failed", details: error instanceof Error ? error.message : String(error) });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
