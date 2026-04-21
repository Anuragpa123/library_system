const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

function express() {
  const middlewares = [];
  const routes = [];

  const app = (req, res) => {
    enhanceResponse(res);

    const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    req.path = parsedUrl.pathname;
    req.query = Object.fromEntries(parsedUrl.searchParams.entries());

    let index = 0;

    const next = (error) => {
      if (error) {
        res.status(500).json({ message: "Internal server error." });
        return;
      }

      const middleware = middlewares[index++];
      if (middleware) {
        middleware(req, res, next);
        return;
      }

      const route = routes.find((entry) => entry.method === req.method && entry.path === req.path);
      if (!route) {
        res.status(404).json({ message: "Route not found." });
        return;
      }

      route.handler(req, res);
    };

    next();
  };

  app.use = (middleware) => {
    middlewares.push(middleware);
  };

  app.get = (routePath, handler) => {
    routes.push({ method: "GET", path: routePath, handler });
  };

  app.post = (routePath, handler) => {
    routes.push({ method: "POST", path: routePath, handler });
  };

  app.listen = (port, host, callback) => {
    const http = require("node:http");
    const server = http.createServer(app);
    if (typeof host === "function") {
      server.listen(port, host);
      return server;
    }

    server.listen(port, host, callback);
    return server;
  };

  return app;
}

function enhanceResponse(res) {
  res.status = (statusCode) => {
    res.statusCode = statusCode;
    return res;
  };

  res.json = (payload) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
  };

  res.sendFile = (filePath) => {
    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      res.statusCode = 404;
      res.end("File not found.");
    });
    stream.pipe(res);
  };
}

express.json = () => {
  return (req, res, next) => {
    if (!["POST", "PUT", "PATCH"].includes(req.method)) {
      next();
      return;
    }

    const contentType = req.headers["content-type"] || "";
    if (!contentType.includes("application/json")) {
      next();
      return;
    }

    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      try {
        req.body = body ? JSON.parse(body) : {};
        next();
      } catch {
        res.status(400).json({ message: "Invalid JSON body." });
      }
    });
  };
};

express.static = (rootDir) => {
  return (req, res, next) => {
    if (!["GET", "HEAD"].includes(req.method)) {
      next();
      return;
    }

    const requestedPath = req.path === "/" ? "/index.html" : req.path;
    const filePath = path.join(rootDir, requestedPath);
    const normalizedRoot = path.resolve(rootDir);
    const normalizedFile = path.resolve(filePath);

    if (!normalizedFile.startsWith(normalizedRoot)) {
      res.status(403).end("Forbidden");
      return;
    }

    fs.stat(normalizedFile, (error, stats) => {
      if (error || !stats.isFile()) {
        next();
        return;
      }

      res.setHeader("Content-Type", getContentType(normalizedFile));
      fs.createReadStream(normalizedFile).pipe(res);
    });
  };
};

function getContentType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  const contentTypes = {
    ".css": "text/css",
    ".html": "text/html",
    ".js": "application/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml"
  };

  return contentTypes[extension] || "application/octet-stream";
}

module.exports = express;
