const jwt = require("jsonwebtoken");

function getBearerToken(req) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return null;
  }
  return token;
}

function adminAuth(req, res, next) {
    try {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ message: "Missing or invalid Authorization header." });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || payload.role !== "admin") {
      return res.status(403).json({ message: "Admin access required." });
    }

    req.admin = payload;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Unauthorized." });
  }
}

module.exports = adminAuth;
