import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import https from "https";
import http from "http";
import { GoogleGenAI } from "@google/genai";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isDevelopment = process.env.NODE_ENV === "development";

// ============================================================
// Gemini
// ============================================================

const geminiApiKey = process.env.GEMINI_API_KEY;

const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
  : null;

// ============================================================
// HTTP / HTTPS Agents
// ============================================================

const httpsAgent = new https.Agent({
  keepAlive: true,
});

const httpAgent = new http.Agent({
  keepAlive: true,
});

// ============================================================
// CORS
// ============================================================

function setCors(res: express.Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Origin, X-Requested-With, Content-Type, Accept, Authorization, Range"
  );
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, HEAD, OPTIONS"
  );
}

// Handle CORS preflight
app.options("*", (_req, res) => {
  setCors(res);
  res.status(204).end();
});

// ============================================================
// Health Check
// ============================================================

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    environment: process.env.NODE_ENV || "production",
    timestamp: new Date().toISOString(),
  });
});

// ============================================================
// M3U8 / Stream Proxy
// ============================================================

app.get("/api/proxy", async (req, res) => {
  const streamUrl = req.query.url as string | undefined;
  const customUA = req.query.ua as string | undefined;
  const customRef = req.query.ref as string | undefined;

  setCors(res);

  if (!streamUrl) {
    return res.status(400).json({
      error: "Missing URL",
      message: "No stream URL was provided.",
    });
  }

  let parsedInitialUrl: URL;

  try {
    parsedInitialUrl = new URL(streamUrl);

    if (!["http:", "https:"].includes(parsedInitialUrl.protocol)) {
      return res.status(400).json({
        error: "InvalidProtocol",
        message: "Only HTTP and HTTPS URLs are supported.",
      });
    }
  } catch {
    return res.status(400).json({
      error: "InvalidURL",
      message: "The supplied stream URL is invalid.",
    });
  }

  const performRequest = (url: string, retryCount = 0): void => {
    let urlObj: URL;

    try {
      urlObj = new URL(url);
    } catch {
      if (!res.headersSent) {
        res.status(400).json({
          error: "InvalidURL",
          message: "The redirected stream URL is invalid.",
        });
      }
      return;
    }

    const headers: Record<string, string> = {
      "User-Agent":
        customUA ||
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36",

      Accept: "*/*",

      "Accept-Language": "en-US,en;q=0.9",

      Referer:
        customRef ||
        `${urlObj.origin}/`,
    };

    const requestModule =
      urlObj.protocol === "https:" ? https : http;

    const options: http.RequestOptions = {
      headers,
      agent:
        urlObj.protocol === "https:"
          ? httpsAgent
          : httpAgent,
      timeout: 15000,
    };

    const proxyReq = requestModule.get(
      url,
      options,
      (proxyRes) => {
        // ----------------------------------------------------
        // Redirect
        // ----------------------------------------------------

        if (
          proxyRes.statusCode &&
          proxyRes.statusCode >= 300 &&
          proxyRes.statusCode < 400 &&
          proxyRes.headers.location
        ) {
          let redirectUrl = proxyRes.headers.location;

          try {
            if (!redirectUrl.startsWith("http")) {
              redirectUrl = new URL(
                redirectUrl,
                url
              ).href;
            }

            proxyRes.resume();

            return performRequest(
              redirectUrl,
              retryCount
            );
          } catch {
            proxyRes.resume();

            if (!res.headersSent) {
              return res.status(502).json({
                error: "InvalidRedirect",
              });
            }

            return;
          }
        }

        const contentType =
          proxyRes.headers["content-type"] || "";

        const statusCode =
          proxyRes.statusCode || 200;

        // ----------------------------------------------------
        // Forward useful headers
        // ----------------------------------------------------

        if (contentType) {
          res.setHeader(
            "Content-Type",
            contentType
          );
        }

        if (proxyRes.headers["content-length"]) {
          res.setHeader(
            "Content-Length",
            proxyRes.headers["content-length"]
          );
        }

        if (proxyRes.headers["cache-control"]) {
          res.setHeader(
            "Cache-Control",
            proxyRes.headers["cache-control"]
          );
        } else {
          res.setHeader(
            "Cache-Control",
            "no-cache"
          );
        }

        // Support video range requests
        if (proxyRes.headers["accept-ranges"]) {
          res.setHeader(
            "Accept-Ranges",
            proxyRes.headers["accept-ranges"]
          );
        }

        // ----------------------------------------------------
        // Error response
        // ----------------------------------------------------

        if (statusCode >= 400) {
          res.status(statusCode);
          return proxyRes.pipe(res);
        }

        // ----------------------------------------------------
        // Detect M3U8 / M3U
        // ----------------------------------------------------

        const cleanUrl =
          url.split("?")[0].toLowerCase();

        const isPlaylist =
          contentType.includes("mpegurl") ||
          contentType.includes("apple.mpegurl") ||
          cleanUrl.endsWith(".m3u8") ||
          cleanUrl.endsWith(".m3u");

        if (!isPlaylist) {
          return proxyRes.pipe(res);
        }

        // ----------------------------------------------------
        // Read playlist
        // ----------------------------------------------------

        let body = "";

        proxyRes.setEncoding("utf8");

        proxyRes.on("data", (chunk) => {
          body += chunk;
        });

        proxyRes.on("end", () => {
          try {
            const lastSlash =
              url.lastIndexOf("/");

            const baseUrl =
              lastSlash >= 0
                ? url.substring(0, lastSlash + 1)
                : url;

            const queryParams: string[] = [];

            if (customUA) {
              queryParams.push(
                `ua=${encodeURIComponent(customUA)}`
              );
            }

            if (customRef) {
              queryParams.push(
                `ref=${encodeURIComponent(customRef)}`
              );
            }

            const extraParams =
              queryParams.length > 0
                ? `&${queryParams.join("&")}`
                : "";

            // ------------------------------------------------
            // Convert source URL to proxy URL
            // ------------------------------------------------

            const makeProxyUrl = (
              sourceUrl: string
            ) => {
              return `/api/proxy?url=${encodeURIComponent(
                sourceUrl
              )}${extraParams}`;
            };

            // ------------------------------------------------
            // Resolve relative playlist URLs
            // ------------------------------------------------

            const resolveUrl = (
              value: string
            ): string => {
              const trimmed =
                value.trim();

              if (
                trimmed.startsWith("http://") ||
                trimmed.startsWith("https://")
              ) {
                return trimmed;
              }

              try {
                return new URL(
                  trimmed,
                  url
                ).href;
              } catch {
                if (trimmed.startsWith("/")) {
                  return (
                    urlObj.origin +
                    trimmed
                  );
                }

                return baseUrl + trimmed;
              }
            };

            // ------------------------------------------------
            // Rewrite playlist
            // ------------------------------------------------

            const lines = body.split(/\r?\n/);

            const rewrittenLines =
              lines.map((line) => {
                const trimmed =
                  line.trim();

                if (!trimmed) {
                  return "";
                }

                // Normal media / playlist URL
                if (!trimmed.startsWith("#")) {
                  const absoluteUrl =
                    resolveUrl(trimmed);

                  return makeProxyUrl(
                    absoluteUrl
                  );
                }

                // URI="..."
                if (
                  trimmed.includes("URI=")
                ) {
                  return trimmed.replace(
                    /URI=(["'])(.*?)\1/gi,
                    (_match, quote, value) => {
                      const absoluteUrl =
                        resolveUrl(value);

                      return `URI=${quote}${makeProxyUrl(
                        absoluteUrl
                      )}${quote}`;
                    }
                  );
                }

                // URL="..."
                if (
                  trimmed.includes("URL=")
                ) {
                  return trimmed.replace(
                    /URL=(["'])(.*?)\1/gi,
                    (_match, quote, value) => {
                      const absoluteUrl =
                        resolveUrl(value);

                      return `URL=${quote}${makeProxyUrl(
                        absoluteUrl
                      )}${quote}`;
                    }
                  );
                }

                return line;
              });

            res.setHeader(
              "Content-Type",
              "application/vnd.apple.mpegurl"
            );

            res.setHeader(
              "Cache-Control",
              "no-cache, no-store, must-revalidate"
            );

            res.send(
              rewrittenLines.join("\n")
            );
          } catch (error) {
            console.error(
              "Playlist rewrite error:",
              error
            );

            if (!res.headersSent) {
              res.status(500).json({
                error: "PlaylistRewriteError",
              });
            }
          }
        });

        proxyRes.on("error", (error) => {
          console.error(
            "Playlist response error:",
            error
          );

          if (!res.headersSent) {
            res.status(502).json({
              error: "PlaylistResponseError",
              message:
                error instanceof Error
                  ? error.message
                  : String(error),
            });
          }
        });
      }
    );

    // --------------------------------------------------------
    // Request errors
    // --------------------------------------------------------

    proxyReq.on("error", (error: any) => {
      if (
        retryCount < 2 &&
        [
          "EAI_AGAIN",
          "ETIMEDOUT",
          "ECONNRESET",
        ].includes(error.code)
      ) {
        console.log(
          `Retrying proxy request (${retryCount + 1}/2):`,
          url
        );

        return performRequest(
          url,
          retryCount + 1
        );
      }

      let message =
        error?.message ||
        "Unknown proxy error";

      if (error.code === "ENOTFOUND") {
        message =
          `DNS error: ${urlObj.hostname} could not be resolved.`;
      } else if (
        error.code === "ECONNREFUSED"
      ) {
        message =
          `Connection refused by ${urlObj.host}.`;
      } else if (
        error.code === "ETIMEDOUT"
      ) {
        message =
          `Connection timed out while contacting ${urlObj.host}.`;
      } else if (
        error.code === "ECONNRESET"
      ) {
        message =
          `Connection was reset by ${urlObj.host}.`;
      }

      console.error(
        "Proxy request error:",
        error
      );

      if (!res.headersSent) {
        return res.status(502).json({
          error: "ProxyError",
          code: error.code || "UNKNOWN",
          message,
        });
      }
    });

    proxyReq.setTimeout(15000, () => {
      proxyReq.destroy(
        new Error("Request timeout")
      );
    });
  };

  performRequest(streamUrl);
});

// ============================================================
// Team Search
// ============================================================

app.get("/api/search-team", async (req, res) => {
  const query = String(
    req.query.q || ""
  ).trim();

  if (!query || query.length < 2) {
    return res.json([]);
  }

  if (!ai) {
    console.error(
      "GEMINI_API_KEY is not configured."
    );

    return res.status(503).json({
      error: "GeminiUnavailable",
      message:
        "GEMINI_API_KEY is not configured on the server.",
    });
  }

  try {
    const prompt = `
Search for sports teams matching "${query}".

Return ONLY a valid JSON array.

Each object must contain:
- "name": Full team name
- "logo": Public URL for the team's crest/logo
- "domain": Official website domain

Prefer reliable public logo URLs.

If no teams are found, return [].

Do not use markdown.
Do not add explanations.
`;

    const result =
      await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

    const text =
      result.text?.trim() || "";

    const jsonStart =
      text.indexOf("[");

    const jsonEnd =
      text.lastIndexOf("]");

    if (
      jsonStart === -1 ||
      jsonEnd === -1 ||
      jsonEnd <= jsonStart
    ) {
      return res.json([]);
    }

    const jsonContent =
      text.substring(
        jsonStart,
        jsonEnd + 1
      );

    try {
      const teams =
        JSON.parse(jsonContent);

      if (!Array.isArray(teams)) {
        return res.json([]);
      }

      return res.json(teams);
    } catch (error) {
      console.error(
        "Invalid Gemini JSON:",
        error
      );

      return res.json([]);
    }
  } catch (error) {
    console.error(
      "Gemini Search Error:",
      error
    );

    return res.status(500).json({
      error: "GeminiSearchFailed",
      message:
        error instanceof Error
          ? error.message
          : String(error),
    });
  }
});

// ============================================================
// CricHD Schedule Sync
// ============================================================

app.get("/api/sync-crichd", async (_req, res) => {
  try {
    const scheduleUrl =
      "https://streamcrichd.com/update/schedule.php";

    const fetchSchedule =
      (): Promise<string> =>
        new Promise(
          (resolve, reject) => {
            const request =
              https.get(
                scheduleUrl,
                {
                  headers: {
                    "User-Agent":
                      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
                    Accept:
                      "text/html,application/xhtml+xml",
                  },
                  timeout: 15000,
                },
                (response) => {
                  let data = "";

                  response.setEncoding(
                    "utf8"
                  );

                  response.on(
                    "data",
                    (chunk) => {
                      data += chunk;
                    }
                  );

                  response.on(
                    "end",
                    () => {
                      if (
                        response.statusCode &&
                        response.statusCode >= 400
                      ) {
                        reject(
                          new Error(
                            `Schedule server returned ${response.statusCode}`
                          )
                        );
                        return;
                      }

                      resolve(data);
                    }
                  );

                  response.on(
                    "error",
                    reject
                  );
                }
              );

            request.on(
              "error",
              reject
            );

            request.setTimeout(
              15000,
              () => {
                request.destroy(
                  new Error(
                    "Schedule request timeout"
                  )
                );
              }
            );
          }
        );

    const rawData =
      await fetchSchedule();

    const eventBlocks =
      rawData.match(
        /<article class="event[\s\S]*?<\/article>/g
      ) || [];

    const extractedData =
      eventBlocks
        .slice(0, 40)
        .map((block) => {
          const title =
            block
              .match(
                /<h3 class="event-title">([^<]+)<\/h3>/
              )?.[1]
              ?.trim() ||
            "Unknown Match";

          const searchKeywords =
            block
              .match(
                /data-search="([^"]+)"/
              )?.[1]
              ?.toLowerCase() || "";

          const timeHint =
            block.match(
              /title="([^"]+)"/
            )?.[1] ||
            new Date().toISOString();

          const isLive =
            block.includes(
              "event-live"
            ) ||
            block.includes(
              "Started"
            );

          const channels: Array<{
            name: string;
            url: string;
          }> = [];

          const channelMatches =
            block.matchAll(
              /<span class="channel-name">([^<]+)<\/span>[\s\S]*?<span class="channel-hd">hd=(\d+)<\/span>/g
            );

          for (
            const match of channelMatches
          ) {
            channels.push({
              name: match[1].trim(),
              url: `https://streamcrichd.com/update/fetch.php?hd=${match[2]}`,
            });
          }

          let team1 = "";
          let team2 = "";

          if (title.includes(" vs ")) {
            [team1, team2] =
              title
                .split(" vs ")
                .map((team) =>
                  team.trim()
                );
          } else {
            team1 = title;
            team2 = "TBA";
          }

          let category =
            "football";

          if (
            searchKeywords.includes(
              "cricket"
            )
          ) {
            category = "cricket";
          } else if (
            searchKeywords.includes(
              "moto"
            ) ||
            searchKeywords.includes(
              "f1"
            )
          ) {
            category =
              "motorsport";
          } else if (
            searchKeywords.includes(
              "wrestling"
            ) ||
            searchKeywords.includes(
              "wwe"
            )
          ) {
            category =
              "wrestling";
          }

          let startTimeISO =
            new Date().toISOString();

          const parsedDate =
            new Date(timeHint);

          if (
            !Number.isNaN(
              parsedDate.getTime()
            )
          ) {
            startTimeISO =
              parsedDate.toISOString();
          }

          return {
            team1,
            team2,
            category,
            startTime: startTimeISO,
            status: isLive
              ? "live"
              : "upcoming",
            channels,
          };
        });

    return res.json(
      extractedData
    );
  } catch (error) {
    console.error(
      "Sync Error:",
      error
    );

    return res.status(500).json({
      error: "SyncFailed",
      details:
        error instanceof Error
          ? error.message
          : String(error),
    });
  }
});

// ============================================================
// Production / Development Frontend
// ============================================================

async function startServer() {
  if (isDevelopment) {
    console.log(
      "Starting Vite development server..."
    );

    const vite =
      await createViteServer({
        server: {
          middlewareMode: true,
        },
        appType: "spa",
      });

    app.use(vite.middlewares);
  } else {
    const distPath =
      path.join(
        process.cwd(),
        "dist"
      );

    console.log(
      `Serving production build from: ${distPath}`
    );

    app.use(
      express.static(distPath, {
        index: "index.html",
        maxAge: "1d",
      })
    );

    // React Router SPA fallback
    app.get("*", (_req, res) => {
      res.sendFile(
        path.join(
          distPath,
          "index.html"
        )
      );
    });
  }

  app.listen(
    PORT,
    "0.0.0.0",
    () => {
      console.log(
        `Server running on port ${PORT}`
      );
      console.log(
        `Environment: ${
          process.env.NODE_ENV ||
          "production"
        }`
      );
    }
  );
}

// ============================================================
// Start
// ============================================================

startServer().catch((error) => {
  console.error(
    "Failed to start server:",
    error
  );

  process.exit(1);
});
