const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const cloudinary = require("cloudinary").v2;
const {
  getResourceTypeFromMime,
  sanitizeOriginalFilename,
} = require("../utils/fileValidation");

const BACKEND_ROOT = path.resolve(__dirname, "..");
const PUBLIC_UPLOADS_DIR = path.join(BACKEND_ROOT, "uploads");
const PROTECTED_STORAGE_DIR = path.join(BACKEND_ROOT, "storage", "protected");

const ensureDir = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
};

const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
};

const normalizeFolder = (folder = "general") => {
  const cleaned = String(folder)
    .toLowerCase()
    .replace(/[^a-z0-9/_-]/g, "")
    .replace(/\.\./g, "")
    .replace(/^\/+|\/+$/g, "");
  return cleaned || "general";
};

const getStorageProvider = () => {
  const raw = String(process.env.STORAGE_PROVIDER || "local")
    .trim()
    .toLowerCase();
  return raw === "cloudinary" ? "cloudinary" : "local";
};

let cloudinaryClientOverride = null;

const setCloudinaryClientForTests = (client) => {
  cloudinaryClientOverride = client || null;
};

const getCloudinaryClient = () => {
  if (cloudinaryClientOverride) {
    return cloudinaryClientOverride;
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const cloudinaryUrl =
    typeof process.env.CLOUDINARY_URL === "string"
      ? process.env.CLOUDINARY_URL.trim()
      : "";

  if (cloudName && apiKey && apiSecret) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    return cloudinary;
  }

  if (cloudinaryUrl.startsWith("cloudinary://")) {
    cloudinary.config({ secure: true });
    return cloudinary;
  }

  const err = new Error(
    "Cloudinary storage is enabled but credentials are missing"
  );
  err.statusCode = 500;
  throw err;
};

const resolveSafeLocalPath = (baseDir, relativePath) => {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativePath);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(`${resolvedBase}${path.sep}`)
  ) {
    return null;
  }
  return resolvedTarget;
};

const buildPublicOrigin = (req) => {
  const configured = (process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
  if (configured) return configured;
  if (req && typeof req.get === "function") {
    return `${req.protocol}://${req.get("host")}`;
  }
  return `http://localhost:${process.env.PORT || 5000}`;
};

/**
 * Upload a validated local temp file to the configured storage provider.
 * Always deletes the temporary staging file in finally (on success or failure).
 *
 * Options:
 * - file: multer file object ({ path, originalname, mimetype, size })
 * - folder: logical folder name ("thumbnails", "lessons", "assignments", "submissions")
 * - visibility: "public" | "protected"
 * - req: Express request (used only for local public URL origin)
 */
const storeFile = async ({
  file,
  folder = "general",
  visibility = "public",
  req = null,
}) => {
  if (!file || !file.path) {
    const err = new Error("No file provided for upload");
    err.statusCode = 400;
    throw err;
  }

  const safeFolder = normalizeFolder(folder);
  const ext = path.extname(file.path).toLowerCase();
  const safeName = `${crypto.randomUUID()}${ext}`;
  const originalName = sanitizeOriginalFilename(file.originalname || safeName);
  const resourceType = getResourceTypeFromMime(file.mimetype);
  const provider = getStorageProvider();

  try {
    if (provider === "cloudinary") {
      const client = getCloudinaryClient();
      const rootFolder = normalizeFolder(
        process.env.CLOUDINARY_FOLDER || "learnmax"
      );
      const deliveryType =
        visibility === "protected" ? "authenticated" : "upload";
      const publicIdBase = crypto.randomUUID();
      const publicId = `${rootFolder}/${safeFolder}/${publicIdBase}`;

      const result = await client.uploader.upload(file.path, {
        public_id: publicId,
        resource_type: resourceType,
        type: deliveryType,
        overwrite: false,
        unique_filename: false,
        use_filename: false,
      });

      return {
        provider: "cloudinary",
        assetId: result.public_id,
        resourceType: result.resource_type || resourceType,
        deliveryType,
        format: result.format || ext.replace(".", ""),
        url: visibility === "public" ? result.secure_url || result.url || "" : "",
        mimeType: file.mimetype,
        bytes: result.bytes || file.size || 0,
        originalName,
      };
    }

    // Local provider
    if (visibility === "protected") {
      const relative = path.join(safeFolder, safeName);
      const targetDir = path.join(PROTECTED_STORAGE_DIR, safeFolder);
      ensureDir(targetDir);
      const destPath = resolveSafeLocalPath(PROTECTED_STORAGE_DIR, relative);
      if (!destPath) {
        throw new Error("Invalid protected storage destination");
      }
      fs.copyFileSync(file.path, destPath);

      return {
        provider: "local",
        assetId: relative.split(path.sep).join("/"),
        resourceType,
        deliveryType: "authenticated",
        format: ext.replace(".", ""),
        url: "",
        mimeType: file.mimetype,
        bytes: file.size || 0,
        originalName,
      };
    }

    // Public local upload under /uploads/<folder>/<uuid>.<ext>
    const relative = path.join(safeFolder, safeName);
    const targetDir = path.join(PUBLIC_UPLOADS_DIR, safeFolder);
    ensureDir(targetDir);
    const destPath = resolveSafeLocalPath(PUBLIC_UPLOADS_DIR, relative);
    if (!destPath) {
      throw new Error("Invalid public storage destination");
    }
    fs.copyFileSync(file.path, destPath);

    const urlPath = relative.split(path.sep).join("/");
    return {
      provider: "local",
      assetId: urlPath,
      resourceType,
      deliveryType: "upload",
      format: ext.replace(".", ""),
      url: `${buildPublicOrigin(req)}/uploads/${urlPath}`,
      mimeType: file.mimetype,
      bytes: file.size || 0,
      originalName,
    };
  } finally {
    safeUnlink(file.path);
  }
};

/**
 * Safely delete a previously stored asset (used for DB rollback cleanup or
 * post-update replacement cleanup). Never throws to avoid masking primary errors.
 */
const deleteAsset = async (asset) => {
  if (!asset || !asset.assetId) return false;

  try {
    if (asset.provider === "cloudinary") {
      const client = getCloudinaryClient();
      await client.uploader.destroy(asset.assetId, {
        resource_type: asset.resourceType || "image",
        type: asset.deliveryType || "upload",
        invalidate: true,
      });
      return true;
    }

    if (asset.provider === "local") {
      const baseDir =
        asset.deliveryType === "authenticated"
          ? PROTECTED_STORAGE_DIR
          : PUBLIC_UPLOADS_DIR;
      const targetPath = resolveSafeLocalPath(baseDir, asset.assetId);
      if (targetPath && fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
        return true;
      }
    }
  } catch {
    // Best-effort cleanup only
  }
  return false;
};

/**
 * Generate a short-lived signed download URL for protected Cloudinary assets.
 */
const getSignedCloudinaryUrl = (asset, { expiresInSeconds } = {}) => {
  if (!asset || asset.provider !== "cloudinary" || !asset.assetId) {
    return null;
  }

  const client = getCloudinaryClient();
  const ttl =
    Number(expiresInSeconds) ||
    Number(process.env.SIGNED_URL_TTL_SECONDS) ||
    300;
  const expiresAt = Math.floor(Date.now() / 1000) + ttl;
  const format = asset.format || undefined;

  if (typeof client.utils?.private_download_url === "function") {
    return client.utils.private_download_url(asset.assetId, format, {
      resource_type: asset.resourceType || "raw",
      type: asset.deliveryType || "authenticated",
      expires_at: expiresAt,
      attachment: true,
    });
  }

  return client.url(asset.assetId, {
    resource_type: asset.resourceType || "raw",
    type: asset.deliveryType || "authenticated",
    sign_url: true,
    secure: true,
  });
};

const getMediaSigningSecret = () =>
  process.env.MEDIA_SIGNING_SECRET || process.env.JWT_SECRET || "dev-media-key";

const createSignedLocalMediaUrl = (asset, req, { expiresInSeconds } = {}) => {
  if (!asset || asset.provider !== "local" || !asset.assetId) {
    return null;
  }
  const ttl =
    Number(expiresInSeconds) ||
    Number(process.env.SIGNED_URL_TTL_SECONDS) ||
    300;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload = `${asset.assetId}|${exp}`;
  const sig = crypto
    .createHmac("sha256", getMediaSigningSecret())
    .update(payload)
    .digest("hex");
  const origin = buildPublicOrigin(req);
  return `${origin}/api/content/media?asset=${encodeURIComponent(
    asset.assetId
  )}&exp=${exp}&sig=${sig}`;
};

const verifySignedLocalMediaToken = ({ assetId, exp, sig }) => {
  if (!assetId || !exp || !sig) return false;
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const payload = `${assetId}|${expNum}`;
  const expectedSig = crypto
    .createHmac("sha256", getMediaSigningSecret())
    .update(payload)
    .digest("hex");
  const a = Buffer.from(String(sig), "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const getAuthorizedMediaUrl = (asset, req, { expiresInSeconds } = {}) => {
  if (!asset || !asset.assetId) return "";
  if (asset.deliveryType === "upload" && asset.url) return asset.url;
  if (asset.provider === "cloudinary") {
    return getSignedCloudinaryUrl(asset, { expiresInSeconds }) || "";
  }
  if (asset.provider === "local") {
    return createSignedLocalMediaUrl(asset, req, { expiresInSeconds }) || "";
  }
  return "";
};

/**
 * Stream/redirect a stored protected asset to an authorized Express response.
 */
const sendProtectedAsset = (res, asset, { inline = false } = {}) => {
  if (!asset || !asset.assetId) {
    return res.status(404).json({ message: "Attachment not found" });
  }

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store, max-age=0");

  if (asset.provider === "cloudinary") {
    const signedUrl = getSignedCloudinaryUrl(asset);
    if (!signedUrl) {
      return res.status(500).json({ message: "Unable to authorize file access" });
    }
    return res.redirect(302, signedUrl);
  }

  if (asset.provider === "local") {
    const filePath = resolveSafeLocalPath(PROTECTED_STORAGE_DIR, asset.assetId);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ message: "Attachment file not found" });
    }

    const safeDownloadName = sanitizeOriginalFilename(
      asset.originalName || path.basename(filePath)
    );
    res.setHeader("Content-Type", asset.mimeType || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `${inline ? "inline" : "attachment"}; filename="${safeDownloadName}"`
    );
    return res.sendFile(filePath);
  }

  return res.status(404).json({ message: "Unsupported storage provider" });
};

module.exports = {
  PUBLIC_UPLOADS_DIR,
  PROTECTED_STORAGE_DIR,
  getStorageProvider,
  setCloudinaryClientForTests,
  storeFile,
  deleteAsset,
  getSignedCloudinaryUrl,
  createSignedLocalMediaUrl,
  verifySignedLocalMediaToken,
  getAuthorizedMediaUrl,
  sendProtectedAsset,
  resolveSafeLocalPath,
  safeUnlink,
};
