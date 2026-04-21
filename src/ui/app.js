const blessed = require('blessed');
const widgets = require('./widgets');
const m = require('../db/models');
const db = require('../db');

const PRIORITY_COLOR = { high: 'red', medium: 'yellow', low: 'green' };
const STATUS_COLOR = { passed: 'green', failed: 'red', not_tested: 'grey', blocked: 'yellow' };
const STATUS_ICON = { passed: '✓', failed: '✗', not_tested: '○', blocked: '⊘' };

// ─── TMS App ──────────────────────────────────────────────────────────────────
class TmsApp {
  constructor() {
    this.screen = widgets.createScreen('TMS - Test Management System');
    this.header = null;
    this.statusBar = null;
    this.currentProject = null;
    this.currentRepo = null;
  }

  async init() {
    const projName = await db.getState('current_project');
    const repoName = await db.getState('current_repo');
    if (projName) this.currentProject = await m.projects.get(projName);
    if (repoName && this.currentProject) this.currentRepo = await m.repos.get(this.currentProject.id, repoName);

    this.header = widgets.createHeader(this.screen, this._headerText());
    this.statusBar = widgets.createStatusBar(this.screen, ' {bold}[q]{/bold} Back  {bold}[?]{/bold} Help  {bold}[Ctrl+C]{/bold} Exit');

    this.screen.key('?', () => this.showHelp());
    this.screen.render();
  }

  _headerText() {
    const p = this.currentProject ? `{bold}${this.currentProject.name}{/bold}` : '{grey-fg}(no project){/grey-fg}';
    const r = this.currentRepo ? ` › {bold}${this.currentRepo.name}{/bold}` : '';
    return `  {cyan-fg}TMS{/cyan-fg}  Project: ${p}${r}`;
  }

  _refreshHeader() {
    this.header.setContent(this._headerText());
    this.screen.render();
  }

  // ─── Projects ──────────────────────────────────────────────────────────────
  async showProjects() {
    const projects = await m.projects.list();
    const items = projects.map(p =>
      `  {bold}${p.name}{/bold}  {grey-fg}${p.description || ''}{/grey-fg}  {blue-fg}[${p.created_at?.split('T')[0] || ''}]{/blue-fg}`
    );
    if (!items.length) items.push('  {grey-fg}No projects yet. Use [n] to create one.{/grey-fg}');

    const list = widgets.createList(this.screen, {
      top: 1,
      label: '◉ Projects',
      items,
      height: '100%-2',
    });

    const status = () => widgets.createStatusBar(this.screen,
      ' {bold}[Enter]{/bold} Select  {bold}[n]{/bold} New  {bold}[d]{/bold} Delete  {bold}[Ctrl+C]{/bold} Exit');
    this.statusBar.setContent(' {bold}[Enter]{/bold} Select  {bold}[n]{/bold} New  {bold}[d]{/bold} Delete  {bold}[Ctrl+C]{/bold} Exit');

    list.focus();
    this.screen.render();

    list.key('n', () => {
      list.destroy();
      this.createProject(() => this.showProjects());
    });

    list.key('d', async () => {
      const i = list.selected;
      if (!projects[i]) return;
      widgets.confirm(this.screen, `Delete project "${projects[i].name}"?`, async (yes) => {
        if (yes) {
          await db.run('DELETE FROM projects WHERE id = ?', [projects[i].id]);
          list.destroy(); this.showProjects();
        }
      });
    });

    list.key('enter', async () => {
      const i = list.selected;
      if (!projects[i]) return;
      this.currentProject = projects[i];
      this.currentRepo = null;
      await db.setState('current_project', projects[i].name);
      await db.setState('current_repo', '');
      list.destroy();
      this._refreshHeader();
      this.showRepos();
    });
  }

  async createProject(back) {
    widgets.multiPrompt(this.screen, 'New Project', [
      { label: 'Name' },
      { label: 'Description (optional)' },
    ], async (vals) => {
      if (!vals || !vals[0]) return back();
      try {
        await m.projects.create(vals[0], vals[1]);
        widgets.message(this.screen, `Project "${vals[0]}" created!`, 'success', back);
      } catch (e) {
        widgets.message(this.screen, `Error: ${e.message}`, 'error', back);
      }
    });
  }

  // ─── Repositories ──────────────────────────────────────────────────────────
  async showRepos() {
    if (!this.currentProject) return this.showProjects();
    const repos = await m.repos.list(this.currentProject.id);
    const items = repos.map(r =>
      `  {bold}${r.name}{/bold}  {grey-fg}${r.description || ''}{/grey-fg}`
    );
    if (!items.length) items.push('  {grey-fg}No repositories yet. Use [n] to create one.{/grey-fg}');

    const list = widgets.createList(this.screen, {
      top: 1,
      label: `◉ Repositories in ${this.currentProject.name}`,
      items,
      height: '100%-2',
    });

    this.statusBar.setContent(' {bold}[Enter]{/bold} Select  {bold}[n]{/bold} New  {bold}[q]{/bold} Back  {bold}[d]{/bold} Delete');
    list.focus();
    this.screen.render();

    list.key('q', () => { list.destroy(); this.currentProject = null; this._refreshHeader(); this.showProjects(); });

    list.key('n', () => {
      list.destroy();
      this.createRepo(() => this.showRepos());
    });

    list.key('d', async () => {
      const i = list.selected;
      if (!repos[i]) return;
      widgets.confirm(this.screen, `Delete repo "${repos[i].name}"?`, async (yes) => {
        if (yes) {
          await db.run('DELETE FROM repositories WHERE id = ?', [repos[i].id]);
          list.destroy(); this.showRepos();
        }
      });
    });

    list.key('enter', async () => {
      const i = list.selected;
      if (!repos[i]) return;
      this.currentRepo = repos[i];
      await db.setState('current_repo', repos[i].name);
      list.destroy();
      this._refreshHeader();
      this.showRepoMenu();
    });
  }

  async createRepo(back) {
    widgets.multiPrompt(this.screen, 'New Repository', [
      { label: 'Name' },
      { label: 'Description (optional)' },
    ], async (vals) => {
      if (!vals || !vals[0]) return back();
      try {
        await m.repos.create(this.currentProject.id, vals[0], vals[1]);
        widgets.message(this.screen, `Repository "${vals[0]}" created!`, 'success', back);
      } catch (e) {
        widgets.message(this.screen, `Error: ${e.message}`, 'error', back);
      }
    });
  }

  // ─── Repository Menu ───────────────────────────────────────────────────────
  async showRepoMenu() {
    const items = [
      '  {bold}[1]{/bold}  📋 Test Cases',
      '  {bold}[2]{/bold}  📄 Test Plans',
      '  {bold}[3]{/bold}  🔄 Test Cycles',
      '  {bold}[4]{/bold}  📊 Results & Reports',
    ];

    const list = widgets.createList(this.screen, {
      top: 1,
      label: `◉ ${this.currentProject.name} / ${this.currentRepo.name}`,
      items,
      height: '100%-2',
    });

    this.statusBar.setContent(' {bold}[Enter/1-4]{/bold} Select  {bold}[q]{/bold} Back');
    list.focus();
    this.screen.render();

    const go = (idx) => {
      list.destroy();
      if (idx === 0) this.showCases();
      else if (idx === 1) this.showPlans();
      else if (idx === 2) this.showCycleMenu();
      else if (idx === 3) this.showReports();
    };

    list.key('1', () => go(0));
    list.key('2', () => go(1));
    list.key('3', () => go(2));
    list.key('4', () => go(3));
    list.key('enter', () => go(list.selected));
    list.key('q', () => { list.destroy(); this.currentRepo = null; this._refreshHeader(); this.showRepos(); });
  }

  // ─── Test Cases ────────────────────────────────────────────────────────────
  async showCases() {
    const testCases = await m.cases.list(this.currentRepo.id);
    const items = testCases.map(c => {
      const pColor = PRIORITY_COLOR[c.priority] || 'white';
      return `  {bold}#${c.id}{/bold}  {${pColor}-fg}[${c.priority?.toUpperCase()}]{/${pColor}-fg}  ${c.title}  {grey-fg}${c.tags || ''}{/grey-fg}`;
    });
    if (!items.length) items.push('  {grey-fg}No test cases yet. Use [n] to create one.{/grey-fg}');

    const list = widgets.createList(this.screen, {
      top: 1,
      label: `◉ Test Cases — ${this.currentRepo.name} (${testCases.length})`,
      items,
      height: '100%-2',
    });

    this.statusBar.setContent(' {bold}[Enter]{/bold} View  {bold}[n]{/bold} New  {bold}[e]{/bold} Edit  {bold}[d]{/bold} Delete  {bold}[q]{/bold} Back');
    list.focus();
    this.screen.render();

    list.key('q', () => { list.destroy(); this.showRepoMenu(); });

    list.key('n', () => {
      list.destroy();
      this.createCase(() => this.showCases());
    });

    list.key('e', () => {
      const i = list.selected;
      if (!testCases[i]) return;
      list.destroy();
      this.editCase(testCases[i], () => this.showCases());
    });

    list.key('d', async () => {
      const i = list.selected;
      if (!testCases[i]) return;
      widgets.confirm(this.screen, `Delete case "${testCases[i].title}"?`, async (yes) => {
        if (yes) { await m.cases.delete(testCases[i].id); list.destroy(); this.showCases(); }
      });
    });

    list.key('enter', () => {
      const i = list.selected;
      if (!testCases[i]) return;
      this.viewCase(testCases[i], () => { this.showCases(); });
    });
  }

  async createCase(back) {
    widgets.multiPrompt(this.screen, 'New Test Case', [
      { label: 'Title' },
      { label: 'Description' },
      { label: 'Steps (separate by ; )', default: '' },
      { label: 'Expected Result' },
      { label: 'Priority (high/medium/low)', default: 'medium' },
      { label: 'Tags (comma separated)' },
    ], async (vals) => {
      if (!vals || !vals[0]) return back();
      try {
        await m.cases.create(this.currentRepo.id, vals[0], {
          description: vals[1], steps: vals[2], expected: vals[3],
          priority: vals[4] || 'medium', tags: vals[5],
        });
        widgets.message(this.screen, `Test case "${vals[0]}" created!`, 'success', back);
      } catch (e) {
        widgets.message(this.screen, `Error: ${e.message}`, 'error', back);
      }
    });
  }

  async editCase(tc, back) {
    widgets.multiPrompt(this.screen, `Edit Case #${tc.id}`, [
      { label: 'Title', default: tc.title },
      { label: 'Description', default: tc.description },
      { label: 'Steps', default: tc.steps },
      { label: 'Expected Result', default: tc.expected },
      { label: 'Priority', default: tc.priority },
      { label: 'Tags', default: tc.tags },
    ], async (vals) => {
      if (!vals) return back();
      await m.cases.update(tc.id, {
        title: vals[0] || tc.title, description: vals[1], steps: vals[2],
        expected: vals[3], priority: vals[4] || 'medium', tags: vals[5],
      });
      widgets.message(this.screen, 'Test case updated!', 'success', back);
    });
  }

  viewCase(tc, cb) {
    const steps = tc.steps ? tc.steps.split(';').map((s, i) => `  ${i + 1}. ${s.trim()}`).join('\n') : '  (none)';
    const content = [
      `{bold}{cyan-fg}#${tc.id} — ${tc.title}{/cyan-fg}{/bold}`,
      '',
      `{yellow-fg}Priority:{/yellow-fg}  ${tc.priority?.toUpperCase()}`,
      `{yellow-fg}Tags:{/yellow-fg}     ${tc.tags || '(none)'}`,
      `{yellow-fg}Created:{/yellow-fg}  ${tc.created_at}`,
      '',
      `{yellow-fg}Description:{/yellow-fg}`,
      `  ${tc.description || '(none)'}`,
      '',
      `{yellow-fg}Steps:{/yellow-fg}`,
      steps,
      '',
      `{yellow-fg}Expected Result:{/yellow-fg}`,
      `  ${tc.expected || '(none)'}`,
      '',
      '{grey-fg}[q/Esc] Back{/grey-fg}',
    ].join('\n');
    widgets.detailView(this.screen, `Case #${tc.id}`, content, cb);
  }

  // ─── Test Plans ────────────────────────────────────────────────────────────
  async showPlans() {
    const testPlans = await m.plans.list(this.currentRepo.id);
    const items = testPlans.map(p => `  {bold}${p.name}{/bold}  {grey-fg}${p.description || ''}{/grey-fg}`);
    if (!items.length) items.push('  {grey-fg}No test plans yet. Use [n] to create one.{/grey-fg}');

    const list = widgets.createList(this.screen, {
      top: 1,
      label: `◉ Test Plans — ${this.currentRepo.name}`,
      items,
      height: '100%-2',
    });

    this.statusBar.setContent(' {bold}[Enter]{/bold} Manage Cases  {bold}[n]{/bold} New  {bold}[q]{/bold} Back');
    list.focus();
    this.screen.render();

    list.key('q', () => { list.destroy(); this.showRepoMenu(); });
    list.key('n', () => { list.destroy(); this.createPlan(() => this.showPlans()); });
    list.key('enter', () => {
      const i = list.selected;
      if (!testPlans[i]) return;
      list.destroy();
      this.managePlanCases(testPlans[i], () => this.showPlans());
    });
  }

  async createPlan(back) {
    widgets.multiPrompt(this.screen, 'New Test Plan', [
      { label: 'Name' },
      { label: 'Description (optional)' },
    ], async (vals) => {
      if (!vals || !vals[0]) return back();
      try {
        await m.plans.create(this.currentRepo.id, vals[0], vals[1]);
        widgets.message(this.screen, `Test plan "${vals[0]}" created!`, 'success', back);
      } catch (e) {
        widgets.message(this.screen, `Error: ${e.message}`, 'error', back);
      }
    });
  }

  async managePlanCases(plan, back) {
    const allCases = await m.cases.list(this.currentRepo.id);
    const planCases = await m.plans.getCases(plan.id);
    const planCaseIds = new Set(planCases.map(c => c.id));

    const render = async () => {
      const current = await m.plans.getCases(plan.id);
      const currentIds = new Set(current.map(c => c.id));
      const items = allCases.map(c => {
        const included = currentIds.has(c.id);
        const mark = included ? '{green-fg}[✓]{/green-fg}' : '{grey-fg}[ ]{/grey-fg}';
        return `  ${mark}  {bold}#${c.id}{/bold}  ${c.title}`;
      });
      if (!items.length) items.push('  {grey-fg}No test cases in this repository.{/grey-fg}');
      return { items, currentIds };
    };

    let { items, currentIds } = await render();

    const list = widgets.createList(this.screen, {
      top: 1,
      label: `◉ Plan: ${plan.name} — Toggle Cases`,
      items,
      height: '100%-2',
    });

    this.statusBar.setContent(' {bold}[Space/Enter]{/bold} Toggle  {bold}[q]{/bold} Back');
    list.focus();
    this.screen.render();

    const toggle = async () => {
      const i = list.selected;
      const c = allCases[i];
      if (!c) return;
      if (currentIds.has(c.id)) await m.plans.removeCase(plan.id, c.id);
      else await m.plans.addCase(plan.id, c.id);
      const updated = await render();
      currentIds = updated.currentIds;
      list.setItems(updated.items);
      list.select(i);
      this.screen.render();
    };

    list.key('space', toggle);
    list.key('enter', toggle);
    list.key('q', () => { list.destroy(); back(); });
  }

  // ─── Test Cycles ───────────────────────────────────────────────────────────
  async showCycleMenu() {
    const testPlans = await m.plans.list(this.currentRepo.id);
    if (!testPlans.length) {
      return widgets.message(this.screen, 'No test plans found. Create a plan first.', 'warn', () => this.showRepoMenu());
    }

    const items = testPlans.map(p => `  {bold}${p.name}{/bold}  {grey-fg}${p.description || ''}{/grey-fg}`);
    const list = widgets.createList(this.screen, {
      top: 1,
      label: '◉ Select Plan to View Cycles',
      items,
      height: '100%-2',
    });

    this.statusBar.setContent(' {bold}[Enter]{/bold} View Cycles  {bold}[q]{/bold} Back');
    list.focus();
    this.screen.render();

    list.key('q', () => { list.destroy(); this.showRepoMenu(); });
    list.key('enter', () => {
      const i = list.selected;
      if (!testPlans[i]) return;
      list.destroy();
      this.showCycles(testPlans[i]);
    });
  }

  async showCycles(plan) {
    const testCycles = await m.cycles.list(plan.id);
    const items = testCycles.map(c => {
      const statusColor = c.status === 'completed' ? 'green' : 'yellow';
      return `  {bold}${c.name}{/bold}  {${statusColor}-fg}[${c.status?.toUpperCase()}]{/${statusColor}-fg}  {grey-fg}${c.created_at?.split('T')[0]}{/grey-fg}`;
    });
    if (!items.length) items.push('  {grey-fg}No cycles yet. Use [n] to create one.{/grey-fg}');

    const list = widgets.createList(this.screen, {
      top: 1,
      label: `◉ Cycles — ${plan.name}`,
      items,
      height: '100%-2',
    });

    this.statusBar.setContent(' {bold}[Enter]{/bold} Run Cycle  {bold}[n]{/bold} New  {bold}[q]{/bold} Back');
    list.focus();
    this.screen.render();

    list.key('q', () => { list.destroy(); this.showCycleMenu(); });
    list.key('n', () => { list.destroy(); this.createCycle(plan, () => this.showCycles(plan)); });
    list.key('enter', () => {
      const i = list.selected;
      if (!testCycles[i]) return;
      list.destroy();
      this.runCycle(testCycles[i], () => this.showCycles(plan));
    });
  }

  async createCycle(plan, back) {
    const caseCount = (await m.plans.getCases(plan.id)).length;
    if (caseCount === 0) {
      return widgets.message(this.screen, 'This plan has no test cases assigned. Add cases to the plan first.', 'warn', back);
    }
    widgets.prompt(this.screen, 'New Cycle Name', async (name) => {
      if (!name) return back();
      try {
        const id = await m.cycles.create(plan.id, name);
        widgets.message(this.screen, `Cycle "${name}" created with ${caseCount} test cases!`, 'success', back);
      } catch (e) {
        widgets.message(this.screen, `Error: ${e.message}`, 'error', back);
      }
    });
  }

  async runCycle(cycle, back) {
    const results = await m.results.list(cycle.id);
    if (!results.length) {
      return widgets.message(this.screen, 'No test cases in this cycle.', 'warn', back);
    }

    const renderItems = (res) => res.map(r => {
      const sc = STATUS_COLOR[r.status] || 'white';
      const si = STATUS_ICON[r.status] || '?';
      const tester = r.tester ? ` {grey-fg}@${r.tester}{/grey-fg}` : '';
      return `  {${sc}-fg}${si}{/${sc}-fg}  {bold}#${r.case_id}{/bold}  ${r.title}${tester}`;
    });

    const list = widgets.createList(this.screen, {
      top: 1,
      label: `◉ Cycle: ${cycle.name}  [${cycle.status?.toUpperCase()}]`,
      items: renderItems(results),
      height: '100%-2',
    });

    this.statusBar.setContent(' {bold}[Enter]{/bold} Update  {bold}[p]{/bold} Pass  {bold}[f]{/bold} Fail  {bold}[x]{/bold} Blocked  {bold}[c]{/bold} Complete  {bold}[q]{/bold} Back');
    list.focus();
    this.screen.render();

    const updateResult = async (status) => {
      const i = list.selected;
      const r = results[i];
      if (!r) return;
      if (status === 'update') {
        this._promptResult(r, async (s, comment, tester) => {
          await m.results.update(cycle.id, r.case_id, s, comment, tester);
          const updated = await m.results.list(cycle.id);
          Object.assign(results, updated);
          results.length = updated.length;
          updated.forEach((u, idx) => results[idx] = u);
          list.setItems(renderItems(updated));
          list.select(i);
          this.screen.render();
        });
      } else {
        await m.results.update(cycle.id, r.case_id, status, r.comment, r.tester);
        const updated = await m.results.list(cycle.id);
        updated.forEach((u, idx) => results[idx] = u);
        list.setItems(renderItems(updated));
        list.select(i);
        this.screen.render();
      }
    };

    list.key('enter', () => updateResult('update'));
    list.key('p', () => updateResult('passed'));
    list.key('f', () => updateResult('failed'));
    list.key('x', () => updateResult('blocked'));
    list.key('c', async () => {
      widgets.confirm(this.screen, 'Mark this cycle as completed?', async (yes) => {
        if (yes) {
          await m.cycles.complete(cycle.id);
          list.destroy();
          widgets.message(this.screen, 'Cycle completed!', 'success', back);
        }
      });
    });
    list.key('q', () => { list.destroy(); back(); });
  }

  _promptResult(r, cb) {
    widgets.multiPrompt(this.screen, `Update Result — #${r.case_id}: ${r.title}`, [
      { label: 'Status (passed/failed/blocked/not_tested)', default: r.status },
      { label: 'Comment', default: r.comment || '' },
      { label: 'Tester name', default: r.tester || '' },
    ], (vals) => {
      if (!vals) return;
      const valid = ['passed', 'failed', 'blocked', 'not_tested'];
      const s = valid.includes(vals[0]) ? vals[0] : r.status;
      cb(s, vals[1], vals[2]);
    });
  }

  // ─── Reports ───────────────────────────────────────────────────────────────
  async showReports() {
    const testPlans = await m.plans.list(this.currentRepo.id);
    if (!testPlans.length) {
      return widgets.message(this.screen, 'No test plans found.', 'warn', () => this.showRepoMenu());
    }

    const items = testPlans.map(p => `  {bold}${p.name}{/bold}`);
    const list = widgets.createList(this.screen, {
      top: 1,
      label: '◉ Select Plan for Report',
      items,
      height: '100%-2',
    });

    this.statusBar.setContent(' {bold}[Enter]{/bold} View Report  {bold}[q]{/bold} Back');
    list.focus();
    this.screen.render();

    list.key('q', () => { list.destroy(); this.showRepoMenu(); });
    list.key('enter', async () => {
      const i = list.selected;
      if (!testPlans[i]) return;
      list.destroy();
      await this.showPlanReport(testPlans[i]);
    });
  }

  async showPlanReport(plan) {
    const cycles = await m.cycles.list(plan.id);
    if (!cycles.length) {
      return widgets.message(this.screen, 'No cycles in this plan.', 'warn', () => this.showReports());
    }

    const lines = [`{bold}{cyan-fg}Plan: ${plan.name}{/cyan-fg}{/bold}`, ''];

    for (const cycle of cycles) {
      const summary = await m.results.summary(cycle.id);
      const sumMap = {};
      summary.forEach(s => sumMap[s.status] = s.count);
      const total = summary.reduce((acc, s) => acc + s.count, 0);
      const passed = sumMap['passed'] || 0;
      const failed = sumMap['failed'] || 0;
      const notTested = sumMap['not_tested'] || 0;
      const blocked = sumMap['blocked'] || 0;
      const pct = total > 0 ? Math.round((passed / total) * 100) : 0;

      lines.push(`{yellow-fg}Cycle: ${cycle.name}{/yellow-fg}  [{${cycle.status === 'completed' ? 'green' : 'yellow'}-fg}${cycle.status?.toUpperCase()}{/${cycle.status === 'completed' ? 'green' : 'yellow'}-fg}]`);
      lines.push(`  Total: ${total}  {green-fg}Passed: ${passed}{/green-fg}  {red-fg}Failed: ${failed}{/red-fg}  {yellow-fg}Blocked: ${blocked}{/yellow-fg}  {grey-fg}Not Tested: ${notTested}{/grey-fg}`);
      lines.push(`  Pass Rate: {bold}${pct}%{/bold}`);

      // Progress bar
      const barLen = 40;
      const passBar = Math.round((passed / Math.max(total, 1)) * barLen);
      const failBar = Math.round((failed / Math.max(total, 1)) * barLen);
      const blockBar = Math.round((blocked / Math.max(total, 1)) * barLen);
      const ntBar = barLen - passBar - failBar - blockBar;
      lines.push(`  [{green-fg}${'█'.repeat(passBar)}{/green-fg}{red-fg}${'█'.repeat(failBar)}{/red-fg}{yellow-fg}${'█'.repeat(blockBar)}{/yellow-fg}{grey-fg}${'░'.repeat(Math.max(ntBar, 0))}{/grey-fg}]`);

      // Detailed results
      const results = await m.results.list(cycle.id);
      lines.push('');
      results.forEach(r => {
        const sc = STATUS_COLOR[r.status] || 'white';
        const si = STATUS_ICON[r.status] || '?';
        const comment = r.comment ? `  {grey-fg}→ ${r.comment}{/grey-fg}` : '';
        const tester = r.tester ? ` {blue-fg}@${r.tester}{/blue-fg}` : '';
        lines.push(`    {${sc}-fg}${si}{/${sc}-fg}  #${r.case_id} ${r.title}${tester}${comment}`);
      });
      lines.push('');
    }

    lines.push('{grey-fg}[q/Esc] Back{/grey-fg}');
    widgets.detailView(this.screen, `Report: ${plan.name}`, lines.join('\n'), () => this.showReports());
  }

  // ─── Help ──────────────────────────────────────────────────────────────────
  showHelp() {
    const content = [
      '{bold}{cyan-fg}TMS — Test Management System Help{/cyan-fg}{/bold}',
      '',
      '{yellow-fg}Navigation:{/yellow-fg}',
      '  {bold}↑/↓{/bold} or {bold}j/k{/bold}   Move up/down',
      '  {bold}Enter{/bold}         Select / Confirm',
      '  {bold}q{/bold}             Go back',
      '  {bold}Esc{/bold}           Cancel / Close',
      '  {bold}Ctrl+C{/bold}        Exit TMS',
      '',
      '{yellow-fg}CLI Commands:{/yellow-fg}',
      '  {bold}tms{/bold}                          Launch TUI',
      '  {bold}tms project -c <name>{/bold}        Create project',
      '  {bold}tms project <name>{/bold}           Select project',
      '  {bold}tms repo -c <name>{/bold}           Create repository',
      '  {bold}tms repo <name>{/bold}              Select repository',
      '  {bold}tms case -c <title>{/bold}          Create test case',
      '  {bold}tms plan -c <name>{/bold}           Create test plan',
      '  {bold}tms cycle -c <name>{/bold}          Create test cycle from plan',
      '  {bold}tms list{/bold}                     List all items',
      '  {bold}tms status{/bold}                   Show current context',
      '',
      '{yellow-fg}In Cycle Runner:{/yellow-fg}',
      '  {bold}p{/bold}  Pass    {bold}f{/bold}  Fail    {bold}x{/bold}  Blocked',
      '  {bold}Enter{/bold} — Full update with comment & tester',
      '  {bold}c{/bold}  Complete the cycle',
      '',
      '{grey-fg}[q/Esc] Close{/grey-fg}',
    ].join('\n');
    widgets.detailView(this.screen, 'Help', content);
  }
}

module.exports = TmsApp;
