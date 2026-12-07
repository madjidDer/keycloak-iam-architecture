const { createRemoteJWKSet, jwtVerify } = require("jose");
const kcConfig = require("../config/keycloak");

const JWKS = createRemoteJWKSet(new URL(kcConfig.jwksUri));

/* Vérifie la signature RSA (RS256), l'émetteur, l'audience et le type du JWT Keycloak */
async function checkJwt(req, res, next) {
    try {
        const authHeader = req.headers.authorization || "";
        if (!authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ error: "Unauthorized", message: "En-tête Bearer manquant" });
        }

        const token = authHeader.slice(7).trim();
        if (!token) {
            return res.status(401).json({ error: "Unauthorized", message: "Jeton Bearer vide" });
        }

        const { payload } = await jwtVerify(token, JWKS, {
            issuer: kcConfig.issuerBaseURL,
            audience: kcConfig.audience,
            algorithms: ["RS256"]
        });

        if (payload.typ && payload.typ !== "Bearer") {
            return res.status(401).json({ error: "Unauthorized", message: "Type de jeton invalide" });
        }

        req.auth = { payload };
        next();
    } catch (err) {
        console.error("[JWT Verify Error]", err.message);
        return res.status(401).json({
            error: "Unauthorized",
            message: "Jeton d'accès invalide ou expiré."
        });
    }
}

/* Middleware RBAC générique : autorise l'accès si l'utilisateur possède au moins un des rôles requis */
function requireRole(...allowedRoles) {
    return (req, res, next) => {
        const userRoles = req.auth?.payload?.resource_access?.[kcConfig.clientId]?.roles || [];
        const isAuthorized = allowedRoles.some(role => userRoles.includes(role));

        if (!isAuthorized) {
            return res.status(403).json({
                error: "Forbidden",
                message: `Accès refusé : rôle requis (${allowedRoles.join(" ou ")})`
            });
        }
        next();
    };
}

module.exports = { checkJwt, requireRole };
