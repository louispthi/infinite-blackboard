#!/bin/sh
# Verify the pinned upstream archive before executing anything from it.
set -eu
case "$(uname -s)-$(uname -m)" in
 Linux-x86_64) target=linux_x64; sha=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
 Darwin-arm64) target=darwin_arm64; sha=b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
 Darwin-x86_64) target=darwin_x64; sha=dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709 ;;
 *) echo "Install Gitleaks manually for this platform." >&2; exit 1 ;;
esac
dest=${1:-"$HOME/.local/bin"}
mkdir -p "$dest"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl --fail --silent --show-error --location --retry 3 --proto '=https' \
  "https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_${target}.tar.gz" -o "$work/pkg"
echo "$sha  $work/pkg" | shasum -a 256 -c -
tar -xzf "$work/pkg" -C "$work" gitleaks
install -m 755 "$work/gitleaks" "$dest/gitleaks"
