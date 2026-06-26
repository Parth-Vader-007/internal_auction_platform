const jwt = require("jsonwebtoken");

function getBearerToken(req) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return null;
  }
  return token;
}

function userAuth(req, res, next) {
  try {
    const token = getBearerToken(req);
    if (!token) {
      return res.status(401).json({ message: "Missing or invalid Authorization header." });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload) {
      return res.status(401).json({ message: "Unauthorized." });
    }

    req.auth = payload;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Unauthorized." });
  }
}

module.exports = userAuth;
