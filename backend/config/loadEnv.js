const fs = require("fs");
const path = require("path");

const loadEnv = (baseDir) => {
  const envPath = path.join(baseDir, ".env");

  if (fs.existsSync(envPath)) {
    require("dotenv").config({ path: envPath });
  }
};

module.exports = loadEnv;
