const { Command } = require('commander');
const chalk = require('chalk');
const fs = require('fs');
const db = require('../db');
const m = require('../db/models');

async function handleCli(args) {
  const program = new Command();
  program
    .name('tms')
    .description('Test Management System — TUI-based test case manager')
    .version('1.0.0')
    .allowUnknownOption(false);

  // ─── project ───────────────────────────────────────────────────────────────
  program
    .command('project [name]')
    .description('List, select, or create a project')
    .option('-c, --create', 'Create a new project')
    .option('-d, --desc <desc>', 'Description')
    .action(async (name, opts) => {
      if (!name && !opts.create) {
        const projects = await m.projects.list();
        if (!projects.length) { console.log(chalk.yellow('No projects yet. Create one: tms project -c <name>')); return; }
        const cur = await db.getState('current_project');
        console.log(chalk.cyan.bold('\n  Projects:'));
        projects.forEach(p => {
          const marker = p.name === cur ? chalk.green(' ▶ ') : '   ';
          console.log(`${marker}${chalk.bold(p.name)}  ${chalk.grey(p.description || '')}`);
        });
        console.log();
        return;
      }
      if (opts.create) {
        if (!name) { console.error(chalk.red('Provide a project name: tms project -c <name>')); return; }
        try {
          await m.projects.create(name, opts.desc || '');
          console.log(chalk.green(`✓ Project "${name}" created.`));
        } catch (e) { console.error(chalk.red(`Error: ${e.message}`)); }
      } else {
        const proj = await m.projects.get(name);
        if (!proj) { console.error(chalk.red(`Project "${name}" not found. List projects: tms project`)); return; }
        await db.setState('current_project', name);
        await db.setState('current_repo', '');
        console.log(chalk.green(`✓ Switched to project "${name}".`));
      }
    });

  // ─── repo ──────────────────────────────────────────────────────────────────
  program
    .command('repo [name]')
    .description('List, select, or create a repository')
    .option('-c, --create', 'Create a new repository')
    .option('-d, --desc <desc>', 'Description')
    .action(async (name, opts) => {
      const { proj } = await _requireProject();
      if (!proj) return;

      if (!name && !opts.create) {
        const repos = await m.repos.list(proj.id);
        if (!repos.length) { console.log(chalk.yellow('No repositories yet. Create one: tms repo -c <name>')); return; }
        const cur = await db.getState('current_repo');
        console.log(chalk.cyan.bold(`\n  Repositories in ${proj.name}:`));
        repos.forEach(r => {
          const marker = r.name === cur ? chalk.green(' ▶ ') : '   ';
          console.log(`${marker}${chalk.bold(r.name)}  ${chalk.grey(r.description || '')}`);
        });
        console.log();
        return;
      }
      if (opts.create) {
        if (!name) { console.error(chalk.red('Provide a repo name: tms repo -c <name>')); return; }
        try {
          await m.repos.create(proj.id, name, opts.desc || '');
          console.log(chalk.green(`✓ Repository "${name}" created in "${proj.name}".`));
        } catch (e) { console.error(chalk.red(`Error: ${e.message}`)); }
      } else {
        const repo = await m.repos.get(proj.id, name);
        if (!repo) { console.error(chalk.red(`Repository "${name}" not found. List repos: tms repo`)); return; }
        await db.setState('current_repo', name);
        console.log(chalk.green(`✓ Switched to repository "${name}".`));
      }
    });

  // ─── case ──────────────────────────────────────────────────────────────────
  program
    .command('case [title]')
    .description('List or create test cases')
    .option('-c, --create', 'Create a new test case')
    .option('-p, --priority <p>', 'Priority: high/medium/low', 'medium')
    .option('-t, --tags <tags>', 'Comma-separated tags')
    .option('-d, --desc <desc>', 'Description')
    .option('-s, --steps <steps>', 'Steps separated by semicolons')
    .option('-e, --expected <r>', 'Expected result')
    .action(async (title, opts) => {
      const { repo } = await _requireRepo();
      if (!repo) return;

      if (!opts.create) {
        const cases = await m.cases.list(repo.id);
        if (!cases.length) { console.log(chalk.yellow('No test cases yet. Create one: tms case -c <title>')); return; }
        console.log(chalk.cyan.bold(`\n  Test Cases in ${repo.name} (${cases.length}):`));
        cases.forEach(c => {
          const pc = { high: 'red', medium: 'yellow', low: 'green' }[c.priority] || 'white';
          const tags = c.tags ? chalk.grey(` [${c.tags}]`) : '';
          console.log(`   ${chalk.bold('#' + c.id)}  ${chalk[pc]('[' + (c.priority || 'medium').toUpperCase() + ']')}  ${c.title}${tags}`);
        });
        console.log();
        return;
      }
      if (!title) { console.error(chalk.red('Provide a title: tms case -c <title>')); return; }
      const validP = ['high', 'medium', 'low'];
      const priority = validP.includes(opts.priority) ? opts.priority : 'medium';
      try {
        const id = await m.cases.create(repo.id, title, {
          description: opts.desc || '',
          steps: opts.steps || '',
          expected: opts.expected || '',
          priority,
          tags: opts.tags || '',
        });
        console.log(chalk.green(`✓ Test case #${id} "${title}" created  [${priority.toUpperCase()}]`));
      } catch (e) { console.error(chalk.red(`Error: ${e.message}`)); }
    });

  // ─── plan ──────────────────────────────────────────────────────────────────
  program
    .command('plan [name]')
    .description('List or create test plans')
    .option('-c, --create', 'Create a new test plan')
    .option('-d, --desc <desc>', 'Description')
    .action(async (name, opts) => {
      const { repo } = await _requireRepo();
      if (!repo) return;

      if (!opts.create) {
        const plans = await m.plans.list(repo.id);
        if (!plans.length) { console.log(chalk.yellow('No test plans yet. Create one: tms plan -c <name>')); return; }
        console.log(chalk.cyan.bold(`\n  Test Plans in ${repo.name}:`));
        for (const p of plans) {
          const cases = await m.plans.getCases(p.id);
          console.log(`   ${chalk.bold(p.name)}  ${chalk.grey(`(${cases.length} case${cases.length !== 1 ? 's' : ''})`)}`);
        }
        console.log();
        return;
      }
      if (!name) { console.error(chalk.red('Provide a plan name: tms plan -c <name>')); return; }
      try {
        await m.plans.create(repo.id, name, opts.desc || '');
        console.log(chalk.green(`✓ Test plan "${name}" created.`));
        console.log(chalk.grey('  → Open TUI (tms) to assign test cases to this plan.'));
      } catch (e) { console.error(chalk.red(`Error: ${e.message}`)); }
    });

  // ─── cycle ─────────────────────────────────────────────────────────────────
  program
    .command('cycle [name]')
    .description('List or create test cycles')
    .option('-c, --create', 'Create a new cycle')
    .option('-p, --plan <plan>', 'Plan name to create cycle from')
    .action(async (name, opts) => {
      const { repo } = await _requireRepo();
      if (!repo) return;

      if (opts.create) {
        if (!opts.plan) { console.error(chalk.red('Specify plan with --plan <name>')); return; }
        const plan = await m.plans.get(repo.id, opts.plan);
        if (!plan) { console.error(chalk.red(`Plan "${opts.plan}" not found.`)); return; }
        const caseCount = (await m.plans.getCases(plan.id)).length;
        if (caseCount === 0) {
          console.error(chalk.yellow(`⚠ Plan "${opts.plan}" has no test cases. Add cases in TUI first.`));
          return;
        }
        const cycleName = name || `Cycle ${new Date().toISOString().replace('T', ' ').slice(0, 16)}`;
        try {
          await m.cycles.create(plan.id, cycleName);
          console.log(chalk.green(`✓ Cycle "${cycleName}" created from plan "${opts.plan}" (${caseCount} cases).`));
          console.log(chalk.grey('  → Open TUI (tms) to run the cycle and record results.'));
        } catch (e) { console.error(chalk.red(`Error: ${e.message}`)); }
        return;
      }

      const plans = await m.plans.list(repo.id);
      let found = false;
      for (const plan of plans) {
        const cycles = await m.cycles.list(plan.id);
        if (!cycles.length) continue;
        found = true;
        console.log(chalk.cyan.bold(`\n  Plan: ${plan.name}`));
        for (const c of cycles) {
          const summary = await m.results.summary(c.id);
          const sm = {};
          summary.forEach(s => sm[s.status] = s.count);
          const total = summary.reduce((a, s) => a + s.count, 0);
          const p = sm['passed'] || 0, f = sm['failed'] || 0, nt = sm['not_tested'] || 0;
          const pct = total > 0 ? Math.round((p / total) * 100) : 0;
          const sc = c.status === 'completed' ? chalk.green : chalk.yellow;
          console.log(`   ${chalk.bold(c.name)}  ${sc('[' + c.status.toUpperCase() + ']')}  ${chalk.green('✓' + p)} ${chalk.red('✗' + f)} ${chalk.grey('○' + nt)}  ${chalk.cyan(pct + '%')}`);
        }
      }
      if (!found) console.log(chalk.yellow('No cycles yet. Create one: tms cycle -c <name> --plan <plan>'));
      console.log();
    });

  // ─── list ──────────────────────────────────────────────────────────────────
  program
    .command('list')
    .description('List everything in current context')
    .action(async () => {
      const projName = await db.getState('current_project');
      const repoName = await db.getState('current_repo');
      const hr = chalk.grey('─'.repeat(52));

      console.log('\n' + chalk.cyan.bold('  TMS Overview') + '  ' + chalk.grey(new Date().toLocaleDateString()));
      console.log(hr);

      if (!projName) {
        const projects = await m.projects.list();
        console.log(chalk.yellow(`\n  All Projects (${projects.length}):`));
        projects.forEach(p => console.log(`   ${chalk.bold(p.name)}  ${chalk.grey(p.description || '')}`));
        console.log();
        return;
      }

      const proj = await m.projects.get(projName);
      console.log(`  ${chalk.grey('Project:')}    ${chalk.bold.cyan(projName)}`);

      if (!repoName) {
        const repos = await m.repos.list(proj.id);
        console.log(chalk.yellow(`\n  Repositories (${repos.length}):`));
        repos.forEach(r => console.log(`   ${chalk.bold(r.name)}  ${chalk.grey(r.description || '')}`));
        console.log();
        return;
      }

      console.log(`  ${chalk.grey('Repository:')} ${chalk.bold.cyan(repoName)}`);
      console.log(hr);

      const repo = await m.repos.get(proj.id, repoName);
      const cases = await m.cases.list(repo.id);
      const plans = await m.plans.list(repo.id);
      const PCOLOR = { high: 'red', medium: 'yellow', low: 'green' };
      const SCOLOR = { passed: 'green', failed: 'red', not_tested: 'grey', blocked: 'yellow' };
      const SICON  = { passed: '✓', failed: '✗', not_tested: '○', blocked: '⊘' };

      console.log(chalk.yellow(`\n  Test Cases (${cases.length}):`));
      if (cases.length) {
        cases.forEach(c => {
          const pc = PCOLOR[c.priority] || 'white';
          const tags = c.tags ? chalk.grey(` [${c.tags}]`) : '';
          console.log(`   ${chalk.bold('#' + c.id)}  ${chalk[pc]('[' + (c.priority || 'med').toUpperCase() + ']')}  ${c.title}${tags}`);
        });
      } else {
        console.log(chalk.grey('   (none)'));
      }

      console.log(chalk.yellow(`\n  Test Plans & Cycles (${plans.length} plans):`));
      if (!plans.length) { console.log(chalk.grey('   (none)')); }
      for (const plan of plans) {
        const pc = await m.plans.getCases(plan.id);
        console.log(`\n   ${chalk.bold.white('📄 ' + plan.name)}  ${chalk.grey(`${pc.length} case${pc.length !== 1 ? 's' : ''}`)}`);
        const cycles = await m.cycles.list(plan.id);
        if (!cycles.length) { console.log(chalk.grey('     (no cycles)')); continue; }
        for (const cyc of cycles) {
          const summary = await m.results.summary(cyc.id);
          const sm = {};
          summary.forEach(s => sm[s.status] = s.count);
          const total = summary.reduce((a, s) => a + s.count, 0);
          const p2 = sm['passed'] || 0, f = sm['failed'] || 0, b = sm['blocked'] || 0, nt = sm['not_tested'] || 0;
          const pct = total > 0 ? Math.round((p2 / total) * 100) : 0;
          const sc = cyc.status === 'completed' ? chalk.green : chalk.yellow;
          console.log(`     ${chalk.grey('└')} ${chalk.bold(cyc.name)}  ${sc('[' + cyc.status.toUpperCase() + ']')}  ${chalk.green('✓' + p2)} ${chalk.red('✗' + f)} ${chalk.yellow('⊘' + b)} ${chalk.grey('○' + nt)}  ${chalk.cyan.bold(pct + '%')}`);
          const results = await m.results.list(cyc.id);
          results.forEach(r => {
            const sc2 = SCOLOR[r.status] || 'white';
            const si = SICON[r.status] || '?';
            const comment = r.comment ? chalk.grey(` — ${r.comment}`) : '';
            const tester = r.tester ? chalk.blue(` @${r.tester}`) : '';
            console.log(`         ${chalk[sc2](si)}  #${r.case_id} ${r.title}${tester}${comment}`);
          });
        }
      }
      console.log();
    });

  // ─── status ────────────────────────────────────────────────────────────────
  program
    .command('status')
    .description('Show current project/repo context')
    .action(async () => {
      const projName = await db.getState('current_project');
      const repoName = await db.getState('current_repo');
      console.log();
      console.log(`  ${chalk.grey('Project:')}    ${projName ? chalk.bold.cyan(projName) : chalk.grey('(none — use: tms project <name>)')}`);
      console.log(`  ${chalk.grey('Repository:')} ${repoName ? chalk.bold.cyan(repoName) : chalk.grey('(none — use: tms repo <name>)')}`);
      console.log();
    });

  // ─── report ────────────────────────────────────────────────────────────────
  program
    .command('report')
    .description('Export a Markdown test report')
    .option('-o, --out <file>', 'Output file path', 'tms-report.md')
    .action(async (opts) => {
      const { proj, repo } = await _requireRepo();
      if (!repo) return;

      const lines = [];
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      lines.push(`# TMS Test Report`);
      lines.push(`**Project:** ${proj ? (await db.getState('current_project')) : ''}  **Repository:** ${repo.name}  **Generated:** ${now}\n`);

      const SICON = { passed: '✅', failed: '❌', not_tested: '⬜', blocked: '🚫' };
      const plans = await m.plans.list(repo.id);
      if (!plans.length) { console.log(chalk.yellow('No test plans found.')); return; }

      for (const plan of plans) {
        lines.push(`## Plan: ${plan.name}`);
        if (plan.description) lines.push(`> ${plan.description}\n`);
        const cycles = await m.cycles.list(plan.id);
        if (!cycles.length) { lines.push('_No cycles yet._\n'); continue; }

        for (const cyc of cycles) {
          lines.push(`### Cycle: ${cyc.name}  \`[${cyc.status.toUpperCase()}]\``);
          if (cyc.completed_at) lines.push(`_Completed: ${cyc.completed_at}_\n`);
          const summary = await m.results.summary(cyc.id);
          const sm = {};
          summary.forEach(s => sm[s.status] = s.count);
          const total = summary.reduce((a, s) => a + s.count, 0);
          const p = sm['passed'] || 0, f = sm['failed'] || 0, b = sm['blocked'] || 0, nt = sm['not_tested'] || 0;
          const pct = total > 0 ? Math.round((p / total) * 100) : 0;
          lines.push(`**Pass Rate: ${pct}%** | ✅ ${p} passed | ❌ ${f} failed | 🚫 ${b} blocked | ⬜ ${nt} not tested\n`);

          const results = await m.results.list(cyc.id);
          lines.push('| # | Title | Priority | Status | Tester | Comment |');
          lines.push('|---|-------|----------|--------|--------|---------|');
          results.forEach(r => {
            const icon = SICON[r.status] || '?';
            lines.push(`| ${r.case_id} | ${r.title} | ${r.priority || ''} | ${icon} ${r.status} | ${r.tester || ''} | ${r.comment || ''} |`);
          });
          lines.push('');
        }
      }

      fs.writeFileSync(opts.out, lines.join('\n'));
      console.log(chalk.green(`✓ Report saved to ${chalk.bold(opts.out)}`));
    });

  await program.parseAsync(args);
}

async function _requireProject() {
  const projName = await db.getState('current_project');
  if (!projName) { console.error(chalk.red('No project selected. Run: tms project <name>')); return {}; }
  const proj = await m.projects.get(projName);
  if (!proj) { console.error(chalk.red(`Project "${projName}" not found.`)); return {}; }
  return { proj };
}

async function _requireRepo() {
  const { proj } = await _requireProject();
  if (!proj) return {};
  const repoName = await db.getState('current_repo');
  if (!repoName) { console.error(chalk.red('No repository selected. Run: tms repo <name>')); return {}; }
  const repo = await m.repos.get(proj.id, repoName);
  if (!repo) { console.error(chalk.red(`Repository "${repoName}" not found.`)); return {}; }
  return { proj, repo };
}

module.exports = { handleCli };
