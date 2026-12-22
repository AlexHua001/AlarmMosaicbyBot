#!/bin/sh
# Rebuild js/bundle.js (used when the page is opened via file://, where Chrome blocks ES modules).
cd "$(dirname "$0")/.."
{
  echo '/* Generated bundle for opening via file:// (Chrome blocks ES modules from file://). */'
  echo '/* Source: js/data/datasource.js + js/app.js. Rebuild: sh tools/build_bundle.sh */'
  echo '(function(){'
  echo 'const __ds = (function(){'
  sed 's/^export //' js/data/datasource.js
  echo 'return { ExcelAlarmSource, OpcUaPushAlarmSource, isLiveVisible, isHistoryActivation, isEligibleOperatorAction };'
  echo '})();'
  sed -e 's#^import {[^}]*} from .*#const { ExcelAlarmSource, OpcUaPushAlarmSource, isLiveVisible, isHistoryActivation, isEligibleOperatorAction } = __ds;#' js/app.js
  echo '})();'
} > js/bundle.js
node --check js/bundle.js 2>/dev/null || true
