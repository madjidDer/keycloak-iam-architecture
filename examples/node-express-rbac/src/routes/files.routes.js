const express = require("express");
const fs = require("fs");
const path = require("path");
const { checkJwt, requireRole } = require("../middleware/auth");
const { encrypt, decrypt } = require("../utils/crypto");

const router = express.Router();
const FILES_PATH = path.join(__dirname, "../../files.json");

if (!fs.existsSync(FILES_PATH)) {
    fs.writeFileSync(FILES_PATH, JSON.stringify([], null, 2));
}

function readFiles() {
    return JSON.parse(fs.readFileSync(FILES_PATH, "utf8"));
}

function saveFiles(files) {
    fs.writeFileSync(FILES_PATH, JSON.stringify(files, null, 2));
}

/* GET /api/files - Lecture (reader, editor, admin) */
router.get("/", checkJwt, requireRole("reader", "editor", "admin"), (req, res) => {
    try {
        const files = readFiles();
        const decryptedFiles = files.map(file => ({
            id: file.id,
            name: decrypt(file.name),
            createdAt: file.createdAt,
            author: file.author
        }));
        res.json(decryptedFiles);
    } catch (err) {
        console.error("[Files Read Error]", err.message);
        res.status(500).json({ error: "Internal Server Error", message: "Impossible de déchiffrer les documents." });
    }
});

/* POST /api/files - Ajout (editor, admin) */
router.post("/", checkJwt, requireRole("editor", "admin"), (req, res) => {
    const rawName = (req.body.name || "").trim();
    if (!rawName || rawName.length > 120) {
        return res.status(400).json({ message: "Nom de document invalide (1 à 120 caractères)." });
    }

    const files = readFiles();
    const newFile = {
        id: Date.now(),
        name: encrypt(rawName),
        author: req.auth?.payload?.preferred_username || "inconnu",
        createdAt: new Date().toISOString()
    };

    files.push(newFile);
    saveFiles(files);

    res.status(201).json({
        id: newFile.id,
        name: rawName,
        author: newFile.author,
        createdAt: newFile.createdAt
    });
});

/* DELETE /api/files/:id - Suppression (admin uniquement) */
router.delete("/:id", checkJwt, requireRole("admin"), (req, res) => {
    let files = readFiles();
    const initialLength = files.length;
    files = files.filter(f => String(f.id) !== req.params.id);

    if (files.length === initialLength) {
        return res.status(404).json({ message: "Document introuvable." });
    }

    saveFiles(files);
    res.json({ message: "Document supprimé avec succès." });
});

module.exports = router;
