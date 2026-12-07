const express = require("express");
const path = require("path");
const { securityHeaders } = require("./middleware/security");
const filesRoutes = require("./routes/files.routes");
const kcConfig = require("./config/keycloak");

const app = express();

// Middlewares globaux
app.use(securityHeaders);
app.use(express.json());

// Fichiers statiques et bibliothèque locale Keycloak
app.use(express.static(path.join(__dirname, "../public")));
app.use("/keycloak", express.static(path.join(__dirname, "../node_modules/keycloak-js")));

// Endpoint de santé pour Docker / supervision
app.get("/health", (req, res) => {
    res.json({ status: "ok" });
});

// Endpoint public exposant l'URL publique Keycloak au front-end
app.get("/api/config", (req, res) => {
    res.json({
        url: kcConfig.publicUrl,
        realm: kcConfig.realm,
        clientId: kcConfig.clientId
    });
});

// Routes API protégées
app.use("/api/files", filesRoutes);

// Gestionnaire d'erreurs global (JSON malformé ou erreur interne)
app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Bad Request", message: "Corps JSON invalide." });
    }
    console.error("[Server Error]", err.message);
    res.status(500).json({ error: "Internal Server Error", message: "Erreur interne du serveur." });
});

module.exports = app;
