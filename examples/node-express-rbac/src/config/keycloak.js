require("dotenv").config();

module.exports = {
    // URL publique utilisée par le navigateur de l'utilisateur
    publicUrl: process.env.KEYCLOAK_PUBLIC_URL || process.env.KEYCLOAK_URL || "http://localhost:8080",
    // URL interne utilisée par le conteneur Node.js pour contacter Keycloak sur le réseau Docker
    internalUrl: process.env.KEYCLOAK_INTERNAL_URL || process.env.KEYCLOAK_PUBLIC_URL || process.env.KEYCLOAK_URL || "http://localhost:8080",
    realm: process.env.KEYCLOAK_REALM || "gestion-documents",
    clientId: process.env.KEYCLOAK_CLIENT_ID || "documents-app",
    audience: process.env.KEYCLOAK_AUDIENCE || process.env.KEYCLOAK_CLIENT_ID || "documents-app",
    get issuerBaseURL() {
        return `${this.publicUrl}/realms/${this.realm}`;
    },
    get jwksUri() {
        return `${this.internalUrl}/realms/${this.realm}/protocol/openid-connect/certs`;
    }
};
