const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const DEV_FALLBACK_SECRET = "ChangeMe_SuperSecretKey_2026";

function getSecretKey() {
    const rawSecret = process.env.ENCRYPTION_SECRET;

    if (!rawSecret || rawSecret === DEV_FALLBACK_SECRET) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("ENCRYPTION_SECRET doit être défini avec une valeur sécurisée en production.");
        }
    }

    return crypto
        .createHash("sha256")
        .update(rawSecret || DEV_FALLBACK_SECRET)
        .digest();
}

function encrypt(text) {
    const key = getSecretKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    let encrypted = cipher.update(text, "utf8", "hex");
    encrypted += cipher.final("hex");
    const authTag = cipher.getAuthTag().toString("hex");
    return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

function decrypt(payload) {
    const parts = String(payload || "").split(":");
    if (parts.length !== 3) {
        throw new Error("Format de donnée chiffrée invalide.");
    }

    const [ivHex, authTagHex, encryptedHex] = parts;
    const key = getSecretKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(authTagHex, "hex"));

    let decrypted = decipher.update(encryptedHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
}

module.exports = { encrypt, decrypt };
