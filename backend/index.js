const loadEnv = require("./config/loadEnv");
loadEnv(__dirname);
const express = require("express");
const cors = require("cors");
const database = require("./config/database");

const publicRoutes = require("./routes/publicRoutes");
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const transaksiRoutes = require("./routes/transaksiRoutes");
const pembelianRoutes = require("./routes/pembelianRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const app = express();
const port = process.env.PORT || 3000;
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.send("<h1>API Customer Auth Running</h1>");
});

app.get("/api/health", async (req, res) => {
  try {
    await database.query("SELECT 1 AS ok");
    return res.status(200).json({ status: "ok", database: "connected" });
  } catch (error) {
    return res.status(500).json({
      status: "error",
      database: "disconnected",
      message: error.message,
    });
  }
});

// route public
app.use("/api/public", publicRoutes);

// route auth
app.use("/api/auth", authRoutes);

// route admin
app.use("/api/admin", adminRoutes);

// route pembelian
app.use("/api/pembelian", pembelianRoutes);

// route transaksi
app.use("/api/transaksi", transaksiRoutes);

// route notifikasi
app.use("/api/notifications", notificationRoutes);

if (!process.env.VERCEL && require.main === module) {
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

module.exports = app;
