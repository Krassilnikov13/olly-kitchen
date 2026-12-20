#!/bin/sh
# Собирает apps-script/Code.gs = core.js + apps-script/server.gs (один файл, чтобы вставить в Apps Script)
cd "$(dirname "$0")/.."
{
  echo "// СОБРАНО АВТОМАТИЧЕСКИ из core.js и apps-script/server.gs (tools/build-gs.sh). Правь исходники, не этот файл."
  echo
  cat apps-script/server.gs
  echo
  cat core.js
  echo
  cat lab.js
  echo
  cat apps-script/lab.gs
} > apps-script/Code.gs
echo "apps-script/Code.gs: $(wc -l < apps-script/Code.gs) строк"
