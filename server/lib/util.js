import crypto from "node:crypto";
export const uid = (prefix) => `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
export const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
export const isoNow = () => new Date().toISOString();
