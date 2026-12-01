#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

owner=gitacc908
repo="$owner/Clipseed"
login=$(gh api user --jq .login)
if [[ "$login" != "$owner" ]]; then
  echo "Sign in to GitHub CLI as $owner and run this command again." >&2
  exit 1
fi
gh auth setup-git
git init -q -b main
if [[ "$(git symbolic-ref --short HEAD)" != main ]]; then
  echo "Switch to the main branch before publishing." >&2
  exit 1
fi

if git remote | grep -Fxq origin; then
  case "$(git remote get-url --push --all origin)" in
    "https://github.com/$repo"|"https://github.com/$repo.git"|"git@github.com:$repo.git") ;;
    *) echo "The existing origin points to another destination." >&2; exit 1 ;;
  esac
fi

git add -- .
if [[ -n "$(git ls-files -- renders .jobs .motion-lab/moments .motion-lab/references)" ]]; then
  echo "Stored render or job files are tracked. Review the index before publishing." >&2
  exit 1
fi
if ! git diff --cached --quiet; then
  git -c user.name="$owner" -c user.email="68184152+$owner@users.noreply.github.com" commit -qm "Import Clipseed"
fi

if ! gh repo view "$repo" --json visibility >/dev/null 2>&1; then
  gh repo create "$repo" --private
fi
[[ "$(gh repo view "$repo" --json visibility --jq .visibility)" == PRIVATE ]] || {
  echo "The destination must be private." >&2
  exit 1
}
if ! git remote | grep -Fxq origin; then
  git remote add origin "https://github.com/$repo.git"
fi
git push -u origin main
[[ "$(git rev-parse HEAD)" == "$(git ls-remote origin refs/heads/main | cut -f1)" ]]
echo "Published and verified https://github.com/$repo"
