const http = require("http");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const DEFAULT_PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "data", "db.json");

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon"
};

async function readDatabase() {
  const data = await fs.readFile(DATA_FILE, "utf8");
  return JSON.parse(data);
}

async function writeDatabase(data) {
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  await fs.writeFile(DATA_FILE, `${JSON.stringify(data, null, 2)}\n`);
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function parseRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("Request body is too large."));
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Request body must be valid JSON."));
      }
    });
    req.on("error", reject);
  });
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function createSessionCode(existingSessions) {
  const existingCodes = new Set(existingSessions.map(session => session.code));
  let code = "";

  do {
    code = crypto.randomBytes(3).toString("hex").toUpperCase();
  } while (existingCodes.has(code));

  return code;
}

function findRoom(database, value) {
  const requested = normalizeText(value).toLowerCase();
  return database.rooms.find(room => room.id === requested || room.name.toLowerCase() === requested);
}

async function handleApi(req, res, url) {
  try {
    const database = await readDatabase();

    if (req.method === "GET" && url.pathname === "/api/rooms") {
      sendJson(res, 200, { rooms: database.rooms });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/reviews") {
      const reviews = database.reviews
        .slice()
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      sendJson(res, 200, { reviews });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/reviews") {
      const payload = await parseRequestBody(req);
      const name = normalizeText(payload.name);
      const text = normalizeText(payload.text);
      const room = findRoom(database, payload.roomId || payload.roomName);
      const rating = Number(payload.rating);

      if (!name || !text || !room || !Number.isInteger(rating) || rating < 1 || rating > 5) {
        sendJson(res, 400, { error: "Please include a name, valid room, review text, and a 1-5 rating." });
        return;
      }

      const review = {
        id: crypto.randomUUID(),
        name,
        roomId: room.id,
        roomName: room.name,
        rating,
        text,
        createdAt: new Date().toISOString()
      };

      database.reviews.push(review);
      await writeDatabase(database);
      sendJson(res, 201, { review });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/leaderboard") {
      const leaderboard = database.leaderboard
        .slice()
        .sort((a, b) => a.timeMinutes - b.timeMinutes);
      sendJson(res, 200, { leaderboard });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/sessions") {
      const payload = await parseRequestBody(req);
      const room = findRoom(database, payload.roomId);
      const playerName = normalizeText(payload.name);
      const teamName = normalizeText(payload.teamName) || `${playerName}'s Team`;
      const email = normalizeText(payload.email);
      const requestedCode = normalizeText(payload.roomCode).toUpperCase();
      const playerCount = Number(payload.playerCount || 1);
      const age = Number(payload.age);
      const scheduledAt = normalizeText(payload.scheduledAt);

      if (!room || !playerName || !Number.isInteger(age) || age < 8 || age > 120) {
        sendJson(res, 400, { error: "Please choose a valid room and include a name and age of 8 or older." });
        return;
      }

      if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > room.capacity) {
        sendJson(res, 400, { error: `Player count must be between 1 and ${room.capacity} for ${room.name}.` });
        return;
      }

      const session = requestedCode
        ? database.sessions.find(item => item.code === requestedCode)
        : null;

      if (requestedCode && !session) {
        sendJson(res, 404, { error: "That room code does not exist yet. Leave it blank to create a new session." });
        return;
      }

      if (session && session.roomId !== room.id) {
        sendJson(res, 400, { error: `Room code ${requestedCode} belongs to ${session.roomName}.` });
        return;
      }

      if (session) {
        if (session.players.some(player => player.name.toLowerCase() === playerName.toLowerCase())) {
          sendJson(res, 409, { error: "That player is already in this room session." });
          return;
        }

        if (session.players.length >= room.capacity) {
          sendJson(res, 409, { error: "This room session is full." });
          return;
        }

        session.players.push({ name: playerName, age, joinedAt: new Date().toISOString() });
        await writeDatabase(database);
        sendJson(res, 200, { session });
        return;
      }

      const newSession = {
        id: crypto.randomUUID(),
        code: createSessionCode(database.sessions),
        roomId: room.id,
        roomName: room.name,
        hostName: playerName,
        teamName,
        email,
        playerCount,
        scheduledAt,
        status: "planned",
        players: [{ name: playerName, age, joinedAt: new Date().toISOString() }],
        createdAt: new Date().toISOString()
      };

      database.sessions.push(newSession);
      await writeDatabase(database);
      sendJson(res, 201, { session: newSession });
      return;
    }

    sendJson(res, 404, { error: "API endpoint not found." });
  } catch (error) {
    sendJson(res, error.message.includes("JSON") ? 400 : 500, { error: error.message });
  }
}

async function serveStatic(req, res, url) {
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = path.normalize(path.join(ROOT, requestedPath));

  if (!filePath.startsWith(ROOT)) {
    sendJson(res, 403, { error: "Forbidden." });
    return;
  }

  try {
    const file = await fs.readFile(filePath);
    const contentType = contentTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": file.length
    });
    res.end(file);
  } catch (error) {
    if (error.code === "ENOENT") {
      sendJson(res, 404, { error: "File not found." });
      return;
    }

    sendJson(res, 500, { error: error.message });
  }
}

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    await serveStatic(req, res, url);
  });
}

function startServer(port, attemptsRemaining = 10) {
  const server = createServer();

  server.once("error", error => {
    if (error.code === "EADDRINUSE" && attemptsRemaining > 0 && !process.env.PORT) {
      const nextPort = port + 1;
      console.log(`Port ${port} is busy. Trying http://localhost:${nextPort}`);
      startServer(nextPort, attemptsRemaining - 1);
      return;
    }

    throw error;
  });

  server.listen(port, () => {
    console.log(`Virtual Escape Room running at http://localhost:${port}`);
  });
}

startServer(DEFAULT_PORT);
