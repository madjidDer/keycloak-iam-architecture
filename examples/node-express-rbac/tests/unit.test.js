const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

const { encrypt, decrypt } = require("../src/utils/crypto");
const { requireRole } = require("../src/middleware/auth");
const { securityHeaders } = require("../src/middleware/security");
const app = require("../src/app");

describe("Chiffrement AES-256-GCM (crypto.js)", () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
        process.env = { ...originalEnv };
    });

    it("chiffre et déchiffre correctement une chaîne UTF-8", () => {
        process.env.ENCRYPTION_SECRET = "TestSecret_32CharsMinimum_2026!";
        const plaintext = "Architecture_IAM_Keycloak_Été.pdf";
        const ciphertext = encrypt(plaintext);

        assert.equal(ciphertext.split(":").length, 3);
        assert.notEqual(ciphertext, plaintext);
        assert.equal(decrypt(ciphertext), plaintext);
    });

    it("détecte toute altération du texte chiffré (authentification GCM)", () => {
        process.env.ENCRYPTION_SECRET = "TestSecret_32CharsMinimum_2026!";
        const parts = encrypt("document-sensible.pdf").split(":");
        const tampered = `${parts[0]}:${parts[1]}:${"00".repeat(parts[2].length / 2)}`;

        assert.throws(() => decrypt(tampered));
    });

    it("refuse le secret par défaut en production", () => {
        process.env.NODE_ENV = "production";
        delete process.env.ENCRYPTION_SECRET;

        assert.throws(() => encrypt("test.pdf"), /ENCRYPTION_SECRET/);
    });
});

describe("Middleware RBAC (requireRole)", () => {
    function mockRes() {
        return {
            statusCode: 200,
            body: null,
            status(code) {
                this.statusCode = code;
                return this;
            },
            json(payload) {
                this.body = payload;
                return this;
            }
        };
    }

    it("autorise un utilisateur possédant un des rôles requis", () => {
        const req = {
            auth: { payload: { resource_access: { "documents-app": { roles: ["editor"] } } } }
        };
        const res = mockRes();
        let nextCalled = false;

        requireRole("editor", "admin")(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, true);
        assert.equal(res.statusCode, 200);
    });

    it("renvoie 403 Forbidden si le rôle est insuffisant", () => {
        const req = {
            auth: { payload: { resource_access: { "documents-app": { roles: ["reader"] } } } }
        };
        const res = mockRes();
        let nextCalled = false;

        requireRole("admin")(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 403);
        assert.equal(res.body.error, "Forbidden");
    });

    it("renvoie 403 Forbidden si aucun rôle client n'est présent", () => {
        const req = { auth: { payload: {} } };
        const res = mockRes();
        let nextCalled = false;

        requireRole("reader")(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 403);
    });
});

describe("En-têtes de sécurité HTTP (securityHeaders)", () => {
    it("ajoute une CSP stricte et les en-têtes de sécurité standards", () => {
        const headers = {};
        const req = { secure: true };
        const res = {
            setHeader(k, v) {
                headers[k] = v;
            }
        };
        let nextCalled = false;

        securityHeaders(req, res, () => {
            nextCalled = true;
        });

        assert.equal(nextCalled, true);
        assert.match(headers["Content-Security-Policy"], /default-src 'self'/);
        assert.match(headers["Content-Security-Policy"], /script-src 'self'/);
        assert.match(headers["Content-Security-Policy"], /frame-src 'self'/);
        assert.doesNotMatch(headers["Content-Security-Policy"], /unsafe-inline/);
        assert.equal(headers["X-Content-Type-Options"], "nosniff");
        assert.equal(headers["X-Frame-Options"], "SAMEORIGIN");
        assert.match(headers["Strict-Transport-Security"], /max-age=31536000/);
    });
});

describe("Endpoints HTTP Express (app.js)", () => {
    let server;
    let baseUrl;

    beforeEach(async () => {
        server = http.createServer(app);
        await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
    });

    afterEach(async () => {
        await new Promise(resolve => server.close(resolve));
    });

    it("GET /health retourne 200 OK", async () => {
        const res = await fetch(`${baseUrl}/health`);
        const body = await res.json();
        assert.equal(res.status, 200);
        assert.equal(body.status, "ok");
    });

    it("GET /api/config expose la configuration publique OIDC", async () => {
        const res = await fetch(`${baseUrl}/api/config`);
        const body = await res.json();
        assert.equal(res.status, 200);
        assert.ok(body.url);
        assert.equal(body.realm, "gestion-documents");
        assert.equal(body.clientId, "documents-app");
    });

    it("GET /api/files sans jeton retourne 401 Unauthorized", async () => {
        const res = await fetch(`${baseUrl}/api/files`);
        const body = await res.json();
        assert.equal(res.status, 401);
        assert.equal(body.error, "Unauthorized");
    });
});
