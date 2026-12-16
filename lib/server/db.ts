import { MongoClient, type Db } from "mongodb";

declare global {
  var _flexifestMongo: Promise<MongoClient> | undefined;
}

export function mongoUri() {
  return process.env.MONGODB_URI?.trim() || "";
}

export function isDbConfigured() {
  return Boolean(mongoUri());
}

let indexesPromise: Promise<void> | null = null;

async function ensureIndexes(db: Db) {
  if (!indexesPromise) {
    indexesPromise = (async () => {
      await Promise.all([
        db.collection("users").createIndex({ email: 1 }, { unique: true }),
        db.collection("users").createIndex({ googleId: 1 }, { unique: true, sparse: true }),
        db.collection("checkins").createIndex({ eventId: 1, studentId: 1 }, { unique: true }),
        db.collection("tickets").createIndex({ token: 1 }, { unique: true }),
        db.collection("tickets").createIndex(
          { eventId: 1, studentId: 1 },
          { unique: true, partialFilterExpression: { source: "event" } },
        ),
        db.collection("orders").createIndex({ token: 1 }, { unique: true }),
        db.collection("orders").createIndex({ offerId: 1, studentId: 1 }, { unique: true }),
        db.collection("orders").createIndex({ eventId: 1 }),
        db.collection("offers").createIndex({ eventId: 1 }),
        db.collection("offers").createIndex({ status: 1, expiresAt: 1 }),
        db.collection("checkins").createIndex({ eventId: 1 }),
        db.collection("tickets").createIndex({ eventId: 1 }),
        db.collection("events").createIndex({ createdBy: 1, date: 1 }),
        db.collection("events").createIndex({ campus: 1, status: 1 }),
        db.collection("restaurants").createIndex({ ownerUserId: 1 }),
        db.collection("payments").createIndex({ eventId: 1 }),
        db.collection("payments").createIndex({ reference: 1 }, { unique: true }),
        db.collection("payment_intents").createIndex({ userId: 1 }),
        db.collection("swiggy_connections").createIndex({ userId: 1 }, { unique: true }),
        db.collection("swiggy_orders").createIndex({ userId: 1, placedAt: -1 }),
      ]);
    })().catch((err) => {
      indexesPromise = null;
      throw err;
    });
  }
  await indexesPromise;
}

export async function getDb(): Promise<Db> {
  const uri = mongoUri();
  if (!uri) throw new Error("MONGODB_URI is not configured. Add it to .env.local.");
  if (!global._flexifestMongo) {
    const client = new MongoClient(uri, { appName: "swiggy-flexifest" });
    global._flexifestMongo = client.connect();
  }
  const client = await global._flexifestMongo;
  const db = client.db(process.env.MONGODB_DB?.trim() || "flexifest");
  await ensureIndexes(db);
  return db;
}
