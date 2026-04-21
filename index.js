#!/usr/bin/env node

'use strict';

process.on('uncaughtException', (err) => {
  // Restore terminal on crash
  process.stdout.write('\x1b[?1049l\x1b[?25h');
  console.error('\nError:', err.message);
  process.exit(1);
});

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    // Launch full TUI
    const TmsApp = require('./src/ui/app');
    const app = new TmsApp();
    await app.init();
    await app.showProjects();
  } else {
    // CLI mode
    const { handleCli } = require('./src/commands/cli');
    try {
      await handleCli(process.argv);
    } catch (e) {
      if (e.code !== 'commander.unknownCommand') {
        console.error('Error:', e.message);
      }
    }
  }
}

main();
