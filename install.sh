#!/bin/bash
set -e

echo ""
echo "  ╔════════════════════════════════════╗"
echo "  ║  TMS — Test Management System      ║"
echo "  ║  Installation Script               ║"
echo "  ╚════════════════════════════════════╝"
echo ""

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "  → Installing npm dependencies..."
cd "$SCRIPT_DIR"
npm install --silent

echo "  → Making entry point executable..."
chmod +x "$SCRIPT_DIR/index.js"

echo "  → Linking 'tms' command globally..."
npm link --silent 2>/dev/null || {
  echo ""
  echo "  ⚠ 'npm link' requires permissions. Trying with sudo..."
  sudo npm link --silent
}

echo ""
echo "  ✓ Installation complete!"
echo ""
echo "  Run 'tms' to start the TUI, or 'tms --help' for CLI usage."
echo ""
