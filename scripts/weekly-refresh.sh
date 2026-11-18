#!/bin/bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
export GIT_TERMINAL_PROMPT=0
cd "$(dirname "$0")/.."

lock="${TMPDIR:-/tmp}/mypage-weekly-$(id -u).lock"
mkdir "$lock" || exit 1
restore=0
trap 'if [[ "$restore" = 1 ]]; then cp -R "$lock/generated/." src/content/generated/; fi; rm -rf "$lock"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

[[ "$(git branch --show-current)" = main ]]
git diff --quiet
git diff --cached --quiet
git pull --ff-only origin main
cp -R src/content/generated "$lock/generated"
restore=1
export MYPAGE_STRICT_REFRESH=1
npm run prepare:data
if git diff --quiet -- src/content/generated/ja/{articles,media,profile,projects}.json src/content/generated/en/{articles,media,profile,projects}.json; then
  echo "No content changes."
else
  npm run build
  git commit -m "Refresh MyPage content" -- src/content/generated
  restore=0
fi
git push origin main
