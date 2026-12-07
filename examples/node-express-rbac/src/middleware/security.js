const kcConfig = require("../config/keycloak");

function securityHeaders(req, res, next) {
    const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "img-src 'self' data:",
        `connect-src 'self' ${kcConfig.publicUrl}`,
        `frame-src 'self' ${kcConfig.publicUrl}`,
        "frame-ancestors 'self'",
        "base-uri 'self'",
        "form-action 'self'"
    ].join("; ");

    res.setHeader("Content-Security-Policy", csp);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    if (req.secure) {
        res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
}

module.exports = { securityHeaders };
