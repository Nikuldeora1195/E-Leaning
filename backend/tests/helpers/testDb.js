const crypto = require("crypto");
const mongoose = require("mongoose");

const User = require("../../models/User");
const Enrollment = require("../../models/Enrollment");
const Quiz = require("../../models/Quiz");
const Review = require("../../models/Review");
const Certificate = require("../../models/Certificate");
const Submission = require("../../models/Submission");

const assertSafeTestMongoUri = (uri) => {
  const parsed = new URL(uri);
  const host = parsed.hostname;
  const dbName = parsed.pathname.replace(/^\//, "");
  const isLocal = host === "127.0.0.1" || host === "localhost";
  const isTestDb = /test/i.test(dbName);

  if (!isLocal || !isTestDb) {
    throw new Error(
      `Refusing to run tests against non-isolated database URI (host=${host}, db=${dbName})`
    );
  }
};

/**
 * Always returns a unique isolated database URI per test suite,
 * even when CI defines a shared TEST_MONGO_URI environment variable.
 */
const resolveSuiteMongoUri = (suiteName) => {
  const safeSuite = String(suiteName || "suite")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_");
  const suffix = `${safeSuite}_${process.pid}_${Date.now()}_${crypto
    .randomBytes(3)
    .toString("hex")}`;

  const rawBase =
    process.env.TEST_MONGO_URI || "mongodb://127.0.0.1:27017/learnmax_test";
  assertSafeTestMongoUri(rawBase);

  const parsed = new URL(rawBase);
  const baseDbName = parsed.pathname.replace(/^\//, "") || "learnmax_test";
  const nextDbName = /test/i.test(baseDbName)
    ? `${baseDbName}_${suffix}`
    : `${baseDbName}_test_${suffix}`;

  parsed.pathname = `/${nextDbName}`;
  const isolatedUri = parsed.toString();
  assertSafeTestMongoUri(isolatedUri);
  return isolatedUri;
};

const connectSuiteDb = async (uri) => {
  assertSafeTestMongoUri(uri);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
    family: 4,
    autoIndex: true,
  });

  // Ensure unique constraints exist deterministically before tests run.
  await Promise.all([
    User.syncIndexes(),
    Enrollment.syncIndexes(),
    Quiz.syncIndexes(),
    Review.syncIndexes(),
    Certificate.syncIndexes(),
    Submission.syncIndexes(),
  ]);
};

const clearSuiteCollections = async () => {
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
};

const dropAndDisconnectSuiteDb = async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
};

module.exports = {
  assertSafeTestMongoUri,
  resolveSuiteMongoUri,
  connectSuiteDb,
  clearSuiteCollections,
  dropAndDisconnectSuiteDb,
};
