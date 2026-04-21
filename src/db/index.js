const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_DIR = path.join(process.env.HOME || process.env.USERPROFILE, '.tms');
const DB_PATH = path.join(DB_DIR, 'tms.db');

let _db = null;

async function getDb() {
  if (_db) return _db;
  const SQL = await initSqlJs();
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  if (fs.existsSync(DB_PATH)) {
    const data = fs.readFileSync(DB_PATH);
    _db = new SQL.Database(data);
  } else {
    _db = new SQL.Database();
  }
  initSchema(_db);
  save();
  return _db;
}

function save() {
  if (!_db) return;
  const data = _db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function initSchema(db) {
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS repositories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id),
      UNIQUE(project_id, name)
    );
    CREATE TABLE IF NOT EXISTS test_cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repo_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      steps TEXT,
      expected TEXT,
      priority TEXT DEFAULT 'medium',
      tags TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (repo_id) REFERENCES repositories(id)
    );
    CREATE TABLE IF NOT EXISTS test_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repo_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (repo_id) REFERENCES repositories(id),
      UNIQUE(repo_id, name)
    );
    CREATE TABLE IF NOT EXISTS test_plan_cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      case_id INTEGER NOT NULL,
      FOREIGN KEY (plan_id) REFERENCES test_plans(id),
      FOREIGN KEY (case_id) REFERENCES test_cases(id),
      UNIQUE(plan_id, case_id)
    );
    CREATE TABLE IF NOT EXISTS test_cycles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT,
      FOREIGN KEY (plan_id) REFERENCES test_plans(id)
    );
    CREATE TABLE IF NOT EXISTS test_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cycle_id INTEGER NOT NULL,
      case_id INTEGER NOT NULL,
      status TEXT DEFAULT 'not_tested',
      comment TEXT,
      tester TEXT,
      tested_at TEXT,
      FOREIGN KEY (cycle_id) REFERENCES test_cycles(id),
      FOREIGN KEY (case_id) REFERENCES test_cases(id),
      UNIQUE(cycle_id, case_id)
    );
    CREATE TABLE IF NOT EXISTS state (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);
}

// State helpers
async function getState(key) {
  const db = await getDb();
  const res = db.exec(`SELECT value FROM state WHERE key = '${key}'`);
  return res[0]?.values[0]?.[0] || null;
}

async function setState(key, value) {
  const db = await getDb();
  db.run(`INSERT OR REPLACE INTO state (key, value) VALUES (?, ?)`, [key, value]);
  save();
}

// Generic query helpers
async function all(sql, params = []) {
  const db = await getDb();
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

async function get(sql, params = []) {
  const rows = await all(sql, params);
  return rows[0] || null;
}

async function run(sql, params = []) {
  const db = await getDb();
  db.run(sql, params);
  const res = db.exec('SELECT last_insert_rowid()');
  const id = res[0]?.values[0]?.[0];
  save();
  return id;
}

module.exports = { getDb, save, getState, setState, all, get, run };
