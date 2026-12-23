#!/bin/bash
# Install the package just built, start it and wait until it has written its
# database, which needs the main process, the backend and the window to work.
set -eu
case "$(uname -s)" in
  Linux)
    sudo apt-get install -y ./dist/jmterm-*-linux-amd64.deb
    data="$HOME/.config/jmterm/electerm"
    run() { xvfb-run -a /opt/jmterm/jmterm; } ;;
  Darwin)
    hdiutil attach -nobrowse -mountpoint /tmp/jmterm-dmg dist/jmterm-*.dmg
    ditto /tmp/jmterm-dmg/jmterm.app /Applications/jmterm.app
    hdiutil detach /tmp/jmterm-dmg
    codesign --verify --deep --strict /Applications/jmterm.app
    data="$HOME/Library/Application Support/jmterm/electerm"
    run() { /Applications/jmterm.app/Contents/MacOS/jmterm; } ;;
  *)
    powershell -NoProfile -Command "Start-Process (Get-Item dist/jmterm-*-installer.exe).FullName '/S' -Wait"
    data="$(cygpath "$APPDATA")/electerm"
    run() { "$(cygpath "$LOCALAPPDATA")/Programs/jmterm/jmterm.exe"; } ;;
esac
test ! -e "$data"
run > smoke.log 2>&1 &
pid=$!
for _ in $(seq 60); do
  sleep 1
  if [ -n "$(find "$data" -name '*.db' -size +0 2>/dev/null)" ]; then
    sleep 5
    if kill -0 $pid 2>/dev/null; then
      find "$data" -type f
      echo 'jmterm started'
      kill $pid 2>/dev/null || true
      exit 0
    fi
    break
  fi
done
cat smoke.log
echo 'jmterm did not start'
exit 1
