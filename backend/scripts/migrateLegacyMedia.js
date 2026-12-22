/**
 * Non-destructive legacy local media migration utility.
 *
 * Usage:
 *   Dry run (default): node scripts/migrateLegacyMedia.js
 *   Apply to Cloudinary: STORAGE_PROVIDER=cloudinary node scripts/migrateLegacyMedia.js --apply
 *
 * Never deletes local files automatically. Original files stay intact during verification.
 */
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const Course = require("../models/Course");
const Lesson = require("../models/Lesson");
const Section = require("../models/Section");
const {
  PUBLIC_UPLOADS_DIR,
  storeFile,
  resolveSafeLocalPath,
} = require("../services/storage.service");

dotenv.config({ quiet: true });

const MIME_BY_EXT = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".gif", "image/gif"],
  [".webp", "image/webp"],
  [".mp4", "video/mp4"],
  [".webm", "video/webm"],
  [".mov", "video/quicktime"],
]);

const extractUploadRelativePath = (url = "") => {
  if (typeof url !== "string" || !url.includes("/uploads/")) return null;
  const idx = url.indexOf("/uploads/");
  const raw = url.slice(idx + "/uploads/".length).split("?")[0].split("#")[0];
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const listDiskUploads = (dir, base = dir) => {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listDiskUploads(full, base));
    } else if (entry.isFile()) {
      results.push(path.relative(base, full).split(path.sep).join("/"));
    }
  }
  return results;
};

const run = async () => {
  const apply = process.argv.includes("--apply");

  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required");
  }

  if (apply && process.env.STORAGE_PROVIDER !== "cloudinary") {
    throw new Error(
      "Applying migration requires STORAGE_PROVIDER=cloudinary with valid Cloudinary credentials."
    );
  }

  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });

  const diskFiles = new Set(listDiskUploads(PUBLIC_UPLOADS_DIR));
  const referencedFiles = new Set();
  const report = {
    mode: apply ? "apply" : "dry-run",
    matchedRecords: [],
    migratedRecords: [],
    missingFiles: [],
    skippedUnsupported: [],
    orphanedDiskFiles: [],
  };

  // Scan Course local thumbnails (rare legacy case)
  const courses = await Course.find({ "thumbnail.provider": "local" })
    .select("_id title thumbnail")
    .lean();
  for (const course of courses) {
    const rel = course.thumbnail?.assetId;
    if (!rel) continue;
    referencedFiles.add(rel);
    const localPath = resolveSafeLocalPath(PUBLIC_UPLOADS_DIR, rel);
    if (!localPath || !fs.existsSync(localPath)) {
      report.missingFiles.push({ model: "Course", id: course._id, path: rel });
      continue;
    }
    report.matchedRecords.push({
      model: "Course",
      id: course._id,
      field: "thumbnail",
      path: rel,
    });
    if (apply) {
      const tmpCopy = `${localPath}.migrate-tmp`;
      fs.copyFileSync(localPath, tmpCopy);
      const uploaded = await storeFile({
        file: {
          path: tmpCopy,
          originalname: course.thumbnail.originalName || path.basename(localPath),
          mimetype:
            course.thumbnail.mimeType ||
            MIME_BY_EXT.get(path.extname(localPath).toLowerCase()) ||
            "application/octet-stream",
          size: fs.statSync(localPath).size,
        },
        folder: "thumbnails",
        visibility: "public",
      });
      await Course.updateOne({ _id: course._id }, { $set: { thumbnail: uploaded } });
      report.migratedRecords.push({ model: "Course", id: course._id, assetId: uploaded.assetId });
    }
  }

  // Scan Lessons with legacy /uploads/ imageUrl or videoUrl
  const lessons = await Lesson.find({
    $or: [
      { imageUrl: { $regex: "/uploads/" } },
      { videoUrl: { $regex: "/uploads/" } },
    ],
  }).lean();

  const sectionIds = [...new Set(lessons.map((l) => l.section?.toString()).filter(Boolean))];
  const sections = sectionIds.length
    ? await Section.find({ _id: { $in: sectionIds } })
        .populate("course", "createdBy")
        .lean()
    : [];
  const sectionOwnerMap = new Map(
    sections.map((s) => [s._id.toString(), s.course?.createdBy?.toString() || "legacy"])
  );

  for (const lesson of lessons) {
    const ownerFolder = sectionOwnerMap.get(lesson.section?.toString()) || "legacy";

    for (const [urlField, assetField] of [
      ["imageUrl", "imageAsset"],
      ["videoUrl", "videoAsset"],
    ]) {
      const url = lesson[urlField];
      const rel = extractUploadRelativePath(url);
      if (!rel || lesson[assetField]?.assetId) continue;

      referencedFiles.add(rel);
      const localPath = resolveSafeLocalPath(PUBLIC_UPLOADS_DIR, rel);
      if (!localPath || !fs.existsSync(localPath)) {
        report.missingFiles.push({
          model: "Lesson",
          id: lesson._id,
          field: urlField,
          path: rel,
        });
        continue;
      }

      const ext = path.extname(localPath).toLowerCase();
      const mimeType = MIME_BY_EXT.get(ext);
      if (!mimeType) {
        report.skippedUnsupported.push({
          model: "Lesson",
          id: lesson._id,
          field: urlField,
          path: rel,
        });
        continue;
      }

      report.matchedRecords.push({
        model: "Lesson",
        id: lesson._id,
        field: urlField,
        path: rel,
      });

      if (apply) {
        const tmpCopy = `${localPath}.migrate-tmp`;
        fs.copyFileSync(localPath, tmpCopy);
        const uploaded = await storeFile({
          file: {
            path: tmpCopy,
            originalname: path.basename(localPath),
            mimetype: mimeType,
            size: fs.statSync(localPath).size,
          },
          folder: `lessons/${ownerFolder}`,
          visibility: "protected",
        });
        await Lesson.updateOne(
          { _id: lesson._id },
          { $set: { [assetField]: uploaded, [urlField]: "" } }
        );
        report.migratedRecords.push({
          model: "Lesson",
          id: lesson._id,
          field: assetField,
          assetId: uploaded.assetId,
        });
      }
    }
  }

  for (const file of diskFiles) {
    if (!referencedFiles.has(file)) {
      report.orphanedDiskFiles.push(file);
    }
  }

  console.log(JSON.stringify(report, null, 2));
};

run()
  .catch((error) => {
    console.error("Legacy media migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
