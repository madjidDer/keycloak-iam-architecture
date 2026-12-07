require("dotenv").config();
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const selfsigned = require("selfsigned");
const app = require("./src/app");

const HTTP_PORT = Number(process.env.HTTP_PORT) || 3000;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 3443;
const FORCE_HTTPS = process.env.FORCE_HTTPS !== "false";

const pkiDir = path.join(__dirname, "pki");
const keyPath = path.join(pkiDir, "server.key");
const certPath = path.join(pkiDir, "server.crt");

/* ============================================================================
 * 0. GÉNÉRATION AUTOMATIQUE DES CERTIFICATS TLS (PKI)
 *    Crée une paire clé privée / certificat auto-signé si absente.
 * ============================================================================ */
if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
    fs.mkdirSync(pkiDir, { recursive: true });
    const pems = selfsigned.generate([{ name: "commonName", value: "localhost" }], {
        days: 365,
        keySize: 2048
    });
    fs.writeFileSync(keyPath, pems.private);
    fs.writeFileSync(certPath, pems.cert);
    console.log("[PKI]   Certificats TLS auto-signés générés dans pki/");
}

/* ============================================================================
 * 1. SERVEUR HTTPS (Port 3443) - Point de terminaison sécurisé (TLS)
 *    Protège le transport des jetons JWT Bearer et des données déchiffrées.
 * ============================================================================ */
const sslOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath)
};

https.createServer(sslOptions, app).listen(HTTPS_PORT, () => {
    console.log(`[HTTPS] Serveur sécurisé actif  -> https://localhost:${HTTPS_PORT}`);
});

/* ============================================================================
 * 2. SERVEUR HTTP (Port 3000) - Passerelle d'entrée / Développement local
 *    - Si FORCE_HTTPS=true (par défaut) : redirige (301) vers 3443.
 *    - Sinon : sert l'application en HTTP.
 * ============================================================================ */
if (FORCE_HTTPS) {
    http.createServer((req, res) => {
        const host = (req.headers.host || "localhost").split(":")[0];
        res.writeHead(301, { Location: `https://${host}:${HTTPS_PORT}${req.url}` });
        res.end();
    }).listen(HTTP_PORT, () => {
        console.log(`[HTTP]  Passerelle de redirection -> http://localhost:${HTTP_PORT} (301 -> https://localhost:${HTTPS_PORT})`);
    });
} else {
    http.createServer(app).listen(HTTP_PORT, () => {
        console.log(`[HTTP]  Serveur applicatif actif -> http://localhost:${HTTP_PORT}`);
    });
}
