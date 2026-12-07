# Architecture IAM avec Keycloak (OIDC / OAuth 2.0 & RBAC)

Projet de démonstration mettant en place une authentification centralisée (**SSO**) et un contrôle d'accès par rôles (**RBAC**) avec **Keycloak 26**, une API **Node.js / Express** et une SPA minimaliste.

### Fonctionnalités principales
- **OIDC / OAuth 2.0 + PKCE (`S256`)** côté front-end (`keycloak-js`) avec renouvellement silencieux des jetons.
- **Validation JWT stateless** côté API via **JWKS** (`RS256`, vérification `iss`, `aud` et `typ === "Bearer"`).
- **RBAC par rôles clients** (`reader`, `editor`, `admin`) sur `/api/files`.
- **Chiffrement au repos (`AES-256-GCM`)** des noms de documents.
- **Séparation réseau HTTP (`3000`) / HTTPS (`3443`)** avec redirection `301` optionnelle (`FORCE_HTTPS`) et en-têtes de sécurité (**CSP stricte**, `HSTS`, `X-Frame-Options`).

---

## 1. Cinématique d'authentification

```mermaid
sequenceDiagram
    autonumber
    actor U as Utilisateur
    participant HTTP as HTTP (3000)
    participant HTTPS as HTTPS / API (3443)
    participant KC as Keycloak (8080)

    U->>HTTP: GET http://localhost:3000
    HTTP-->>U: 301 -> https://localhost:3443
    U->>HTTPS: Chargement de la SPA
    HTTPS->>KC: Redirection /auth (OIDC + PKCE S256)
    U->>KC: Connexion (identifiants)
    KC-->>HTTPS: Authorization Code
    HTTPS->>KC: Échange Code -> Access Token JWT (RS256)
    HTTPS->>HTTPS: Requête API /api/files (Bearer JWT + JWKS + RBAC)
    HTTPS-->>U: 200 OK ou 403 Forbidden
```

| Port | Protocole | Rôle |
| :--- | :--- | :--- |
| **`3000`** | HTTP | Redirection `301` vers HTTPS (ou serveur direct si `FORCE_HTTPS=false` en dev). |
| **`3443`** | HTTPS (TLS) | Point d'entrée sécurisé protégeant le transport des jetons `Bearer` et des données. |
| **`8080`** | HTTP | Keycloak IdP & console d'administration (dev local). |

---

## 2. Structure du projet

```text
keycloak-iam-architecture-v2/
├── docker-compose.yml              # Stack Keycloak 26 + DocVault (avec healthchecks)
├── keycloak/realm-export.json      # Realm, rôles, client OIDC (PKCE + Audience) et comptes démo
├── tests/rbac-validation.http      # Scénarios REST manuels (401, 200, 403, 201)
├── .github/workflows/ci.yml        # CI GitHub Actions (tests unitaires Node 20)
└── examples/node-express-rbac/
    ├── Dockerfile                  # Image Node 20 Alpine
    ├── server.js                   # Serveurs HTTP (3000) / HTTPS (3443) + génération TLS dev
    ├── src/
    │   ├── app.js                  # Configuration Express (/health, /api/config, /api/files)
    │   ├── config/keycloak.js      # URLs publique (navigateur) et interne (Docker)
    │   ├── middleware/
    │   │   ├── auth.js             # Vérification JWT via JWKS & contrôle RBAC
    │   │   └── security.js         # En-têtes HTTP (CSP sans unsafe-inline, HSTS, nosniff)
    │   ├── routes/files.routes.js  # CRUD protégé par rôle
    │   └── utils/crypto.js         # Chiffrement authentifié AES-256-GCM
    ├── public/                     # SPA (index.html, app.js, style.css)
    └── tests/unit.test.js          # Tests unitaires & HTTP (node --test)
```

---

## 3. Matrice RBAC (client `documents-app`)

| Rôle | `GET /api/files` | `POST /api/files` | `DELETE /api/files/:id` |
| :--- | :---: | :---: | :---: |
| **`reader`** | ✅ | ❌ (`403`) | ❌ (`403`) |
| **`editor`** | ✅ | ✅ | ❌ (`403`) |
| **`admin`** | ✅ | ✅ | ✅ |

**Comptes de démonstration** *(mot de passe : `Password123!`)* : `reader-user`, `editor-user`, `admin-user`.

---

## 4. Démarrage rapide

### Avec Docker Compose (recommandé)

```bash
docker compose up -d --build
```

- **Application :** `https://localhost:3443` *(accepter le certificat auto-signé local)*
- **Console Keycloak :** `http://localhost:8080` (`admin` / `admin`)

### En local (Keycloak en Docker + Node.js sur l'hôte)

```bash
docker compose up -d keycloak
cd examples/node-express-rbac
npm install
cp .env.example .env
npm start
```

> Passez `FORCE_HTTPS=false` dans `.env` pour utiliser `http://localhost:3000` en HTTP simple pendant le développement.

---

## 5. Tests

- **Tests unitaires et HTTP (sans Keycloak) :**
  ```bash
  cd examples/node-express-rbac
  npm test
  ```
  *(Ou via Docker si Node.js n'est pas installé en local : `docker run --rm -v "${PWD}/examples/node-express-rbac:/app" -w /app node:20-alpine npm test`)*
- **Tests RBAC contre Keycloak :** exécuter les requêtes dans [`tests/rbac-validation.http`](tests/rbac-validation.http) avec l'extension REST Client (VS Code / JetBrains) une fois la stack démarrée.

---

## 6. Bonnes pratiques pour la production

Ce dépôt est configuré pour une démonstration locale reproductible. En production :
- Remplacer `start-dev`, les identifiants `admin/admin` et `ENCRYPTION_SECRET` par des secrets injectés hors Git (Vault, KMS, Docker Secrets) avec `NODE_ENV=production`.
- Désactiver `directAccessGrantsEnabled` sur le client SPA `documents-app` (flux ROPC déprécié en OAuth 2.1).
- Terminer le TLS sur un reverse proxy (Nginx, Traefik, Caddy) avec des certificats valides et activer `sslRequired: "all"` sur Keycloak.
