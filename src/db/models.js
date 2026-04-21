const db = require('./index');

// ─── Projects ────────────────────────────────────────────────────────────────
const projects = {
  create: (name, description = '') =>
    db.run('INSERT INTO projects (name, description) VALUES (?, ?)', [name, description]),
  list: () => db.all('SELECT * FROM projects ORDER BY name'),
  get: (name) => db.get('SELECT * FROM projects WHERE name = ?', [name]),
  getById: (id) => db.get('SELECT * FROM projects WHERE id = ?', [id]),
};

// ─── Repositories ─────────────────────────────────────────────────────────────
const repos = {
  create: (projectId, name, description = '') =>
    db.run('INSERT INTO repositories (project_id, name, description) VALUES (?, ?, ?)', [projectId, name, description]),
  list: (projectId) => db.all('SELECT * FROM repositories WHERE project_id = ? ORDER BY name', [projectId]),
  get: (projectId, name) => db.get('SELECT * FROM repositories WHERE project_id = ? AND name = ?', [projectId, name]),
  getById: (id) => db.get('SELECT * FROM repositories WHERE id = ?', [id]),
};

// ─── Test Cases ──────────────────────────────────────────────────────────────
const cases = {
  create: (repoId, title, opts = {}) =>
    db.run(
      'INSERT INTO test_cases (repo_id, title, description, steps, expected, priority, tags) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [repoId, title, opts.description || '', opts.steps || '', opts.expected || '', opts.priority || 'medium', opts.tags || '']
    ),
  list: (repoId) => db.all('SELECT * FROM test_cases WHERE repo_id = ? ORDER BY id', [repoId]),
  get: (id) => db.get('SELECT * FROM test_cases WHERE id = ?', [id]),
  update: (id, opts) => {
    const fields = Object.keys(opts).map(k => `${k} = ?`).join(', ');
    return db.run(`UPDATE test_cases SET ${fields} WHERE id = ?`, [...Object.values(opts), id]);
  },
  delete: (id) => db.run('DELETE FROM test_cases WHERE id = ?', [id]),
};

// ─── Test Plans ───────────────────────────────────────────────────────────────
const plans = {
  create: (repoId, name, description = '') =>
    db.run('INSERT INTO test_plans (repo_id, name, description) VALUES (?, ?, ?)', [repoId, name, description]),
  list: (repoId) => db.all('SELECT * FROM test_plans WHERE repo_id = ? ORDER BY name', [repoId]),
  get: (repoId, name) => db.get('SELECT * FROM test_plans WHERE repo_id = ? AND name = ?', [repoId, name]),
  getById: (id) => db.get('SELECT * FROM test_plans WHERE id = ?', [id]),
  addCase: (planId, caseId) =>
    db.run('INSERT OR IGNORE INTO test_plan_cases (plan_id, case_id) VALUES (?, ?)', [planId, caseId]),
  removeCase: (planId, caseId) =>
    db.run('DELETE FROM test_plan_cases WHERE plan_id = ? AND case_id = ?', [planId, caseId]),
  getCases: (planId) =>
    db.all(
      `SELECT tc.* FROM test_cases tc
       JOIN test_plan_cases tpc ON tpc.case_id = tc.id
       WHERE tpc.plan_id = ? ORDER BY tc.id`,
      [planId]
    ),
};

// ─── Test Cycles ──────────────────────────────────────────────────────────────
const cycles = {
  create: async (planId, name) => {
    const cycleId = await db.run('INSERT INTO test_cycles (plan_id, name) VALUES (?, ?)', [planId, name]);
    // Pre-populate results
    const planCases = await plans.getCases(planId);
    for (const c of planCases) {
      await db.run('INSERT INTO test_results (cycle_id, case_id) VALUES (?, ?)', [cycleId, c.id]);
    }
    return cycleId;
  },
  list: (planId) => db.all('SELECT * FROM test_cycles WHERE plan_id = ? ORDER BY created_at DESC', [planId]),
  getById: (id) => db.get('SELECT * FROM test_cycles WHERE id = ?', [id]),
  complete: (id) =>
    db.run(`UPDATE test_cycles SET status = 'completed', completed_at = datetime('now') WHERE id = ?`, [id]),
};

// ─── Test Results ─────────────────────────────────────────────────────────────
const results = {
  list: (cycleId) =>
    db.all(
      `SELECT tr.*, tc.title, tc.description, tc.priority
       FROM test_results tr
       JOIN test_cases tc ON tc.id = tr.case_id
       WHERE tr.cycle_id = ? ORDER BY tc.id`,
      [cycleId]
    ),
  update: (cycleId, caseId, status, comment = '', tester = '') =>
    db.run(
      `UPDATE test_results SET status = ?, comment = ?, tester = ?, tested_at = datetime('now')
       WHERE cycle_id = ? AND case_id = ?`,
      [status, comment, tester, cycleId, caseId]
    ),
  summary: (cycleId) =>
    db.all(
      `SELECT status, COUNT(*) as count FROM test_results WHERE cycle_id = ? GROUP BY status`,
      [cycleId]
    ),
};

module.exports = { projects, repos, cases, plans, cycles, results };
