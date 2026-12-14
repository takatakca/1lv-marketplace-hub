const http = require("http");
const fs = require("fs");
const path = require("path");
const { Readable, Transform } = require("stream");
const { URL, pathToFileURL } = require("url");

// Resolve once so a later switch of the deployment symlink cannot change
// the bundle between reading its revision and the first lazy import.
const DIST_PATH = path.join(__dirname, "dist");
const DIST_DIR = fs.existsSync(DIST_PATH) ? fs.realpathSync(DIST_PATH) : DIST_PATH;
const CLIENT_DIR = path.join(DIST_DIR, "client");
const SERVER_ENTRY = path.join(DIST_DIR, "server", "server.js");
const CURRENT_RELEASE_FILE = path.join(__dirname, "CURRENT");
const ARCHIVE_REVISION_FILE = path.join(__dirname, "REVISION");

const MAX_REQUEST_BODY_BYTES = 2 * 1024 * 1024;
const REQUEST_BODY_TOO_LARGE_CODE = "ERR_1LV_REQUEST_BODY_TOO_LARGE";
const INVALID_CONTENT_LENGTH_CODE = "ERR_1LV_INVALID_CONTENT_LENGTH";

const FULL_SHA = /^[0-9a-f]{40}$/i;

function readMarker(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile()) throw new Error("Expected a regular release marker");
  const value = fs.readFileSync(file, "utf8").trim();
  if (!FULL_SHA.test(value)) throw new Error("Invalid release marker");
  return value.toLowerCase();
}

function resolveReleaseRevision() {
  const markers = [
    readMarker(CURRENT_RELEASE_FILE),
    readMarker(ARCHIVE_REVISION_FILE),
    readMarker(path.join(DIST_DIR, "REVISION")),
  ];
  const release = path.dirname(DIST_DIR);
  const linked = path.dirname(release) === path.join(__dirname, "releases");
  // A redirected build must resolve to the supported versioned layout.
  // Otherwise root markers or an inherited environment can identify the wrong bundle.
  if (DIST_DIR !== DIST_PATH && (!linked || path.basename(DIST_DIR) !== "dist")) {
    return null;
  }
  if (linked) markers.push(readMarker(path.join(release, "REVISION")));

  const revisions = new Set(markers.filter((value) => value !== null));
  if (!linked && revisions.size === 0) {
    // A runtime variable alone is not evidence of the compiled release.
    // Preserve only the explicitly database-skipped, isolated CI fixture.
    if (process.env.GITHUB_ACTIONS !== "true" ||
        process.env.HEALTH_SKIP_DATABASE_CHECK !== "1") return null;
    const value = process.env.RELEASE_REVISION?.trim() || "";
    return FULL_SHA.test(value) ? value : null;
  }
  if (revisions.size !== 1) return null;
  const [revision] = revisions;
  if (linked && revision !== path.basename(release).toLowerCase()) return null;
  return revision;
}

// A broken, unreadable or conflicting marker must never expose an inherited
// SHA. The health handler reports 503 with revision:null until a clean start.
let revision;
try {
  revision = resolveReleaseRevision();
} catch {
  revision = null;
}
if (revision) {
  process.env.RELEASE_REVISION = revision.toLowerCase();
} else {
  delete process.env.RELEASE_REVISION;
  console.error("[1lv.ca] Release revision missing, invalid or inconsistent.");
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8",
};

for (const required of [CLIENT_DIR, SERVER_ENTRY]) {
  if (!fs.existsSync(required)) {
    console.error("[1lv.ca] FATAL: production build is incomplete:", required);
    process.exit(1);
  }
}

let serverEntryPromise;

function getServerEntry() {
  if (!serverEntryPromise) {
    serverEntryPromise = import(pathToFileURL(SERVER_ENTRY).href).then((module) => {
      const entry = module.default ?? module;
      if (!entry || typeof entry.fetch !== "function") {
        throw new Error("TanStack server bundle does not export a fetch handler.");
      }
      return entry;
    });
  }
  return serverEntryPromise;
}

const DEFAULT_PUBLIC_ORIGIN = "https://1lv.ca";
const ALLOW_LOCAL_ORIGIN =
  process.env.GITHUB_ACTIONS === "true" ||
  process.env.NODE_ENV === "development" ||
  process.env.NODE_ENV === "test";

function configuredPublicOrigin() {
  const raw = String(
    process.env.PUBLIC_APP_ORIGIN || DEFAULT_PUBLIC_ORIGIN,
  ).trim();

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("[1lv.ca] PUBLIC_APP_ORIGIN is not a valid URL.");
  }

  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error(
      "[1lv.ca] PUBLIC_APP_ORIGIN must be a clean HTTPS origin.",
    );
  }

  return parsed.origin;
}

const PUBLIC_ORIGIN = configuredPublicOrigin();

function requestUrl(req) {
  let pathAndQuery = "/";
  try {
    const parsedPath = new URL(req.url || "/", "http://localhost");
    pathAndQuery = `${parsedPath.pathname}${parsedPath.search}`;
  } catch {
    pathAndQuery = "/";
  }

  if (ALLOW_LOCAL_ORIGIN) {
    const directHost = String(req.headers.host || "").split(",")[0].trim();
    try {
      const candidate = new URL(`http://${directHost}`);
      const hostname = candidate.hostname.toLowerCase();
      const loopback =
        hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname === "::1" ||
        hostname === "[::1]";

      if (loopback) {
        return `http://${candidate.host}${pathAndQuery}`;
      }
    } catch {
      // Fall through to the canonical production origin.
    }
  }

  return `${PUBLIC_ORIGIN}${pathAndQuery}`;
}

function requestBodyTooLargeError() {
  const error = new Error("Request body exceeds the 1LV server limit.");
  error.code = REQUEST_BODY_TOO_LARGE_CODE;
  return error;
}

function boundedRequestBody(req) {
  let received = 0;

  const limiter = new Transform({
    transform(chunk, encoding, callback) {
      const bytes = Buffer.isBuffer(chunk)
        ? chunk.length
        : Buffer.byteLength(chunk, encoding);

      received += bytes;
      if (received > MAX_REQUEST_BODY_BYTES) {
        callback(requestBodyTooLargeError());
        return;
      }

      callback(null, chunk);
    },
  });

  req.pipe(limiter);
  return limiter;
}

function toWebRequest(req) {
  const headers = new Headers();

  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) headers.append(name, item);
    } else if (value !== undefined) {
      headers.set(name, String(value));
    }
  }

  const method = req.method || "GET";
  const hasBody = method !== "GET" && method !== "HEAD";

  if (hasBody) {
    const rawLength = req.headers["content-length"];
    if (rawLength !== undefined) {
      const declared = Number(rawLength);
      if (!Number.isSafeInteger(declared) || declared < 0) {
        const error = new Error("Invalid Content-Length.");
        error.code = INVALID_CONTENT_LENGTH_CODE;
        throw error;
      }
      if (declared > MAX_REQUEST_BODY_BYTES) {
        throw requestBodyTooLargeError();
      }
    }
  }

  return new Request(requestUrl(req), {
    method,
    headers,
    ...(hasBody
      ? {
          body: Readable.toWeb(boundedRequestBody(req)),
          duplex: "half",
        }
      : {}),
  });
}

const PRIVATE_ROUTE_PREFIXES = [
  "/account",
  "/admin",
  "/checkout",
  "/login",
  "/order-confirmation",
  "/orders",
  "/signup",
  "/vendor",
  "/wishlist",
];

function normalizedRoutePath(req) {
  const decoded = decodeURIComponent(new URL(req.url || "/", "http://localhost").pathname);
  if (decoded.includes("\\") || /[\u0000-\u001f\u007f]/.test(decoded))
    throw new Error("Invalid request path");
  return path.posix.normalize("/" + decoded.replace(/^\/+/, ""));
}

function runtimeOnlyPath(pathname) {
  return ["/api", ...PRIVATE_ROUTE_PREFIXES].some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/"),
  );
}

function requestRequiresNoStore(req) {
  const method = String(req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return true;
  if (req.headers.authorization || req.headers.cookie) return true;

  let pathname = "/";
  try {
    pathname = normalizedRoutePath(req);
  } catch {
    return true;
  }

  return runtimeOnlyPath(pathname);
}

function writeWebResponse(req, response, res) {
  res.statusCode = response.status;
  res.statusMessage = response.statusText || res.statusMessage;

  const getSetCookie = response.headers.getSetCookie;
  const setCookies =
    typeof getSetCookie === "function"
      ? getSetCookie.call(response.headers)
      : [];

  response.headers.forEach((value, name) => {
    if (name.toLowerCase() !== "set-cookie") {
      res.setHeader(name, value);
    }
  });

  if (setCookies.length > 0) {
    res.setHeader("Set-Cookie", setCookies);
  }

  if (requestRequiresNoStore(req) || setCookies.length > 0) {
    res.setHeader("Cache-Control", "no-store");
  }

  if (req.method === "HEAD" || !response.body) {
    res.end();
    return;
  }

  const body = Readable.fromWeb(response.body);
  body.on("error", (error) => {
    console.error("[1lv.ca] Response stream failed:", error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end("Internal Server Error");
    } else {
      res.destroy(error);
    }
  });
  body.pipe(res);
}

function applySecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Origin-Agent-Cluster", "?1");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  res.setHeader(
    "Strict-Transport-Security",
    "max-age=31536000",
  );
}

async function tryServeStatic(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") return false;

  let pathname;
  try {
    pathname = normalizedRoutePath(req);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    res.end("Bad Request");
    return true;
  }

  // A stale prerender or a misplaced public file must never shadow the
  // health route, an API endpoint, or an authenticated page.
  if (runtimeOnlyPath(pathname) || pathname.endsWith("/")) return false;

  const clientRoot = path.resolve(CLIENT_DIR);
  const relativePath = pathname.replace(/^\/+/, "");
  const requested = path.resolve(CLIENT_DIR, relativePath);

  if (requested !== clientRoot && !requested.startsWith(clientRoot + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    res.end("Forbidden");
    return true;
  }

  let stat;
  let resolved;
  try {
    resolved = await fs.promises.realpath(requested);
    stat = await fs.promises.stat(resolved);
  } catch {
    return false;
  }

  // Lexical containment is not sufficient for links inside an artifact.
  if (resolved !== clientRoot && !resolved.startsWith(clientRoot + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    res.end("Forbidden");
    return true;
  }
  if (!stat.isFile()) return false;

  const ext = path.extname(requested).toLowerCase();
  const headers = {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": requestRequiresNoStore(req)
      ? "no-store"
      : requested.startsWith(path.join(clientRoot, "assets") + path.sep)
        ? "public, max-age=31536000, immutable"
        : "no-cache",
  };

  res.writeHead(200, headers);
  if (req.method === "HEAD") {
    res.end();
    return true;
  }

  fs.createReadStream(resolved)
    .on("error", (error) => {
      console.error("[1lv.ca] Static file stream failed:", error);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end("Internal Server Error");
      } else {
        res.destroy(error);
      }
    })
    .pipe(res);

  return true;
}

const server = http.createServer(async (req, res) => {
  applySecurityHeaders(res);
  try {
    if (await tryServeStatic(req, res)) return;

    const entry = await getServerEntry();
    const response = await entry.fetch(toWebRequest(req));
    writeWebResponse(req, response, res);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      error.code === REQUEST_BODY_TOO_LARGE_CODE &&
      !res.headersSent
    ) {
      res.writeHead(413, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Connection": "close",
      });
      res.end("Payload Too Large", () => req.destroy());
      return;
    }

    if (
      error &&
      typeof error === "object" &&
      error.code === INVALID_CONTENT_LENGTH_CODE &&
      !res.headersSent
    ) {
      res.writeHead(400, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Connection": "close",
      });
      res.end("Bad Request", () => req.destroy());
      return;
    }

    console.error("[1lv.ca] Request failed:", error);
    if (!res.headersSent) {
      res.writeHead(500, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end("Internal Server Error");
    } else {
      res.destroy(error instanceof Error ? error : undefined);
    }
  }
});

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";

server.listen(PORT, HOST, () => {
  const address = server.address();
  const boundPort = address && typeof address === "object" ? address.port : PORT;
  console.log(`[1lv.ca] TanStack server listening on ${HOST}:${boundPort}`);
  console.log(`[1lv.ca] Static assets: ${CLIENT_DIR}`);
  console.log(`[1lv.ca] Server entry: ${SERVER_ENTRY}`);
});
