const { Pool, types } = require("pg");
const path = require("path");
const loadEnv = require("./loadEnv");

loadEnv(path.join(__dirname, ".."));

// Match mysql2 numeric return types for BIGINT/COUNT (OID 20) and NUMERIC/DECIMAL (OID 1700).
types.setTypeParser(20, (value) => (value === null ? null : parseInt(value, 10)));
types.setTypeParser(1700, (value) => (value === null ? null : parseFloat(value)));

const isLocalHost = (value) => {
  if (!value) return false;
  return /^(localhost|127\.0\.0\.1|::1)$/i.test(String(value).trim());
};

const buildPoolConfig = () => {
  const connectionString = process.env.DATABASE_URL;
  const max = process.env.VERCEL ? 5 : 10;

  if (connectionString) {
    let isLocal = false;
    try {
      const parsed = new URL(connectionString);
      isLocal = isLocalHost(parsed.hostname);
    } catch {
      isLocal = false;
    }

    const disableSsl =
      isLocal || String(process.env.DB_SSL || "").toLowerCase() === "false";

    return {
      connectionString,
      ssl: disableSsl ? false : { rejectUnauthorized: false },
      max,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
    };
  }

  const host = process.env.DB_HOSTNAME || "localhost";
  const useSsl =
    String(process.env.DB_SSL || "").toLowerCase() === "true" ||
    (!isLocalHost(host) && String(process.env.DB_SSL || "").toLowerCase() !== "false");

  return {
    host,
    user: process.env.DB_USERNAME || "postgres",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "postgres",
    port: Number(process.env.DB_PORT) || 5432,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 15000,
  };
};

const pool = new Pool(buildPoolConfig());

const convertQuery = (sql, params = []) => {
  const source = String(sql || "");
  const values = [];
  let paramIndex = 0;
  let result = "";
  let i = 0;
  let inSingleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      result += ch;
      if (ch === "\n") {
        inLineComment = false;
      }
      i += 1;
      continue;
    }

    if (inBlockComment) {
      result += ch;
      if (ch === "*" && next === "/") {
        result += next;
        inBlockComment = false;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (inSingleQuote) {
      result += ch;
      if (ch === "'" && next === "'") {
        result += next;
        i += 2;
        continue;
      }
      if (ch === "'") {
        inSingleQuote = false;
      }
      i += 1;
      continue;
    }

    if (ch === "-" && next === "-") {
      result += "--";
      inLineComment = true;
      i += 2;
      continue;
    }

    if (ch === "/" && next === "*") {
      result += "/*";
      inBlockComment = true;
      i += 2;
      continue;
    }

    if (ch === "'") {
      result += ch;
      inSingleQuote = true;
      i += 1;
      continue;
    }

    if (ch === "?") {
      const param = params[paramIndex];
      paramIndex += 1;

      if (Array.isArray(param)) {
        if (param.length === 0) {
          result += "NULL";
        } else {
          const placeholders = param.map((item) => {
            values.push(item === undefined ? null : item);
            return `$${values.length}`;
          });
          result += placeholders.join(", ");
        }
      } else {
        values.push(param === undefined ? null : param);
        result += `$${values.length}`;
      }

      i += 1;
      continue;
    }

    result += ch;
    i += 1;
  }

  return { text: result, values };
};

const wrapResult = (result, sql) => {
  if (/^\s*\(*\s*(SELECT|WITH|SHOW|EXPLAIN)\b/i.test(sql)) {
    return [result.rows, result.fields];
  }

  const insertId =
    result.rows && result.rows.length > 0
      ? Object.values(result.rows[0])[0]
      : null;

  return [
    {
      insertId,
      affectedRows: result.rowCount ?? 0,
      rowCount: result.rowCount ?? 0,
      rows: result.rows,
    },
    result.fields,
  ];
};

const runQuery = async (executor, sql, params = []) => {
  const { text, values } = convertQuery(sql, params);
  // Never pass a prepared statement `name`: Supavisor transaction pooler (port 6543) does not support them.
  const result = await executor.query(text, values);
  return wrapResult(result, sql);
};

const query = (sql, params = []) => runQuery(pool, sql, params);

const getConnection = async () => {
  const client = await pool.connect();
  const clientQuery = (sql, params = []) => runQuery(client, sql, params);

  return {
    query: clientQuery,
    execute: clientQuery,
    beginTransaction: () => client.query("BEGIN"),
    commit: () => client.query("COMMIT"),
    rollback: () => client.query("ROLLBACK"),
    release: () => client.release(),
  };
};

module.exports = {
  query,
  execute: query,
  getConnection,
  pool,
};
