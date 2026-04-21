# TMS — Terminal Test Management System

A fully interactive TUI-based test case management system for the terminal. Built with Node.js, SQLite (via `sql.js`), and `blessed` for the terminal UI.

---

## Features

- 📁 **Projects** → **Repositories** → **Test Cases** hierarchy
- 📄 **Test Plans** — group test cases into executable plans
- 🔄 **Test Cycles** — run plans, track pass/fail/blocked per case
- 📊 **Reports** — pass rate, progress bars, per-tester tracking
- 💾 **SQLite** persistence — stored in `~/.tms/tms.db`
- 🖥 **Full TUI** — keyboard-driven, no mouse required
- ⚡ **CLI mode** — scriptable from shell

---

## Installation

```bash
git clone <repo>
cd tms
chmod +x install.sh && ./install.sh
```

Or manually:
```bash
npm install
npm link        # makes 'tms' available globally
```

---

## Quick Start

```bash
# 1. Create and select a project
tms project -c "MyApp"
tms project "MyApp"

# 2. Create and select a repository
tms repo -c "login-tests"
tms repo "login-tests"

# 3. Add test cases
tms case -c "Login with valid credentials" --priority high --tags "auth,smoke"
tms case -c "Login with invalid password"  --priority high
tms case -c "Logout flow"                  --priority medium

# 4. Create a test plan (then assign cases in TUI)
tms plan -c "Sprint 1"

# 5. Open TUI to assign cases and run cycles
tms

# 6. Or create a cycle directly from CLI
tms cycle -c "April Run" --plan "Sprint 1"

# 7. Check everything
tms list

# 8. Export a Markdown report
tms report -o sprint1-report.md
```

---

## CLI Reference

| Command | Description |
|---------|-------------|
| `tms` | Launch the full TUI |
| `tms status` | Show current project/repo context |
| `tms project` | List all projects |
| `tms project -c <name>` | Create a project |
| `tms project <name>` | Switch to a project |
| `tms repo` | List repositories in current project |
| `tms repo -c <name>` | Create a repository |
| `tms repo <name>` | Switch to a repository |
| `tms case` | List test cases in current repo |
| `tms case -c <title>` | Create a test case |
| `tms case -c <title> --priority high --tags "a,b"` | Create with options |
| `tms plan` | List test plans |
| `tms plan -c <name>` | Create a test plan |
| `tms cycle` | List all cycles |
| `tms cycle -c <name> --plan <plan>` | Create a cycle from a plan |
| `tms list` | Full overview of current context |
| `tms report` | Export a Markdown report |
| `tms report -o report.md` | Export to specific file |

---

## TUI Navigation

| Key | Action |
|-----|--------|
| `↑` / `↓` or `j` / `k` | Navigate lists |
| `Enter` | Select / Confirm |
| `n` | Create new item |
| `e` | Edit selected item |
| `d` | Delete selected item |
| `q` | Go back |
| `Esc` | Cancel / Close dialog |
| `?` | Show help |
| `Ctrl+C` | Exit |

### In Cycle Runner

| Key | Action |
|-----|--------|
| `p` | Quick-mark as **Passed** |
| `f` | Quick-mark as **Failed** |
| `x` | Quick-mark as **Blocked** |
| `Enter` | Full update (status + comment + tester) |
| `c` | Complete the cycle |

---

## Workflow

```
Project
  └── Repository
        ├── Test Cases       ← define what to test
        ├── Test Plans       ← group cases into a plan
        └── Test Cycles      ← run a plan, record pass/fail
              └── Results    ← per-case status, tester, comment
```

1. **Create** a project and repository
2. **Write** test cases (title, steps, expected result, priority)
3. **Build** a test plan and assign cases to it in the TUI
4. **Create** a test cycle from the plan
5. **Run** the cycle in TUI — mark each case pass/fail/blocked
6. **View** results inline or export a Markdown report

---

## Data Storage

- Database: `~/.tms/tms.db` (SQLite via `sql.js`, pure JS — no native build)
- State (current project/repo): stored in the same DB

---

## Dependencies

| Package | Purpose |
|---------|---------|
| `blessed` | Terminal UI widgets |
| `sql.js` | SQLite (pure JavaScript, no native build required) |
| `commander` | CLI argument parsing |
| `chalk` | Terminal colors |
