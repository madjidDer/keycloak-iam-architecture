import Keycloak from "/keycloak/lib/keycloak.js";

let keycloak = null;
let currentUser = null;

function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 3000);
}

async function apiFetch(url, options = {}) {
    // Renouvellement silencieux du token s'il expire dans moins de 30 secondes
    await keycloak.updateToken(30);

    return fetch(url, {
        ...options,
        headers: {
            ...(options.headers || {}),
            "Authorization": `Bearer ${keycloak.token}`
        }
    });
}

function logout() {
    keycloak.logout({ redirectUri: window.location.origin });
}

async function loadFiles() {
    const response = await apiFetch("/api/files");
    const list = document.getElementById("fileList");
    const emptyState = document.getElementById("emptyState");
    const counter = document.getElementById("docCount");

    if (!response.ok) {
        list.innerHTML = "";
        counter.textContent = "0 document";
        emptyState.textContent = response.status === 403
            ? "Accès refusé : aucun rôle autorisé sur cette application."
            : "Erreur lors du chargement des documents.";
        emptyState.classList.remove("hidden");
        showToast(response.status === 403 ? "Accès refusé (403)." : "Erreur lors du chargement des documents.");
        return;
    }

    const files = await response.json();
    counter.textContent = `${files.length} document${files.length > 1 ? "s" : ""}`;
    list.innerHTML = "";

    if (files.length === 0) {
        emptyState.textContent = "Aucun document enregistré dans le coffre.";
        emptyState.classList.remove("hidden");
        return;
    }

    emptyState.classList.add("hidden");

    files.forEach(file => {
        const li = document.createElement("li");
        li.className = "doc-item";

        const info = document.createElement("div");
        info.className = "doc-info";

        const title = document.createElement("span");
        title.className = "doc-title";
        title.textContent = file.name;

        const meta = document.createElement("span");
        meta.className = "doc-meta";
        const dateStr = file.createdAt ? new Date(file.createdAt).toLocaleDateString("fr-FR") : "—";
        meta.textContent = `Ajouté par ${file.author || "utilisateur"} • ${dateStr}`;

        info.appendChild(title);
        info.appendChild(meta);
        li.appendChild(info);

        if (currentUser.role === "admin") {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn btn-danger";
            btn.textContent = "Supprimer";
            btn.addEventListener("click", () => deleteFile(file.id));
            li.appendChild(btn);
        }

        list.appendChild(li);
    });
}

async function addFile() {
    const input = document.getElementById("newFile");
    const name = input.value.trim();
    if (!name) return;

    const response = await apiFetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
    });

    if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        console.error("Erreur POST /api/files :", response.status, errData);
        showToast(`Erreur ${response.status} : ${errData.message || "Action refusée"}`);
        return;
    }

    input.value = "";
    showToast("Document chiffré et ajouté.");
    await loadFiles();
}

async function deleteFile(id) {
    const response = await apiFetch(`/api/files/${id}`, {
        method: "DELETE"
    });

    if (!response.ok) {
        showToast("Action refusée : rôle admin requis.");
        return;
    }

    showToast("Document supprimé.");
    await loadFiles();
}

function resolveUserRole(roles) {
    if (roles.includes("admin")) return "admin";
    if (roles.includes("editor")) return "editor";
    if (roles.includes("reader")) return "reader";
    return null;
}

async function bootstrap() {
    const cfgRes = await fetch("/api/config");
    const config = await cfgRes.json();

    keycloak = new Keycloak({
        url: config.url,
        realm: config.realm,
        clientId: config.clientId
    });

    const authenticated = await keycloak.init({
        onLoad: "login-required",
        pkceMethod: "S256"
    });

    if (!authenticated) return;

    const roles = keycloak.tokenParsed?.resource_access?.[config.clientId]?.roles || [];
    const role = resolveUserRole(roles);

    currentUser = {
        username: keycloak.tokenParsed?.preferred_username || "utilisateur",
        role
    };

    document.getElementById("loader").classList.add("hidden");
    document.getElementById("app").classList.remove("hidden");

    document.getElementById("username").textContent = currentUser.username;
    const badge = document.getElementById("roleBadge");
    badge.textContent = currentUser.role || "aucun rôle";
    badge.classList.add(`badge-${currentUser.role || "none"}`);

    if (currentUser.role !== "admin" && currentUser.role !== "editor") {
        document.getElementById("addZone").classList.add("hidden");
    }

    document.getElementById("logoutBtn").addEventListener("click", logout);
    document.getElementById("addZone").addEventListener("submit", event => {
        event.preventDefault();
        addFile();
    });

    await loadFiles();
}

bootstrap().catch(err => {
    console.error("Erreur d'initialisation :", err);
    const loader = document.getElementById("loader");
    loader.innerHTML = "";
    const msg = document.createElement("p");
    msg.className = "error-text";
    msg.textContent = "Impossible de contacter le serveur Keycloak (port 8080).";
    loader.appendChild(msg);
});
