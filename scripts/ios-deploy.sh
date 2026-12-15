#!/usr/bin/env bash
# Mono 아이폰 앱 반영: 패키지 설치 → 웹 파일 동기화 → 빌드 → 아이폰 설치 → 실행
# 쓰는 법:  npm run ios:deploy            (연결된 아이폰 자동 선택, 케이블·와이파이 둘 다)
#           npm run ios:deploy -- "이름"   (아이폰 이름·identifier·UDID로 고르기 — 이름이 같은 폰이 여럿이면 identifier로)
set -euo pipefail
cd "$(dirname "$0")/.."

BUNDLE_ID="com.youngzae.mono"
WANT="${1:-}"
# iCloud Drive 안에서 빌드하면 확장 속성 때문에 서명이 실패한다 → 빌드는 iCloud 밖에서
DERIVED="$HOME/Library/Caches/mono-ios-build"
APP="$DERIVED/Build/Products/Debug-iphoneos/App.app"

echo "▸ 패키지 설치"
npm install --no-audit --no-fund

echo "▸ public/ → iOS 프로젝트 동기화"
npx cap sync ios

echo "▸ 아이폰 찾기"
JSON="$(mktemp)"
xcrun devicectl list devices --json-output "$JSON" >/dev/null
read -r ID UDID NAME < <(node -e '
  const want = process.argv[2] || "";
  const ds = (JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).result?.devices || []).filter(d =>
    d.hardwareProperties?.platform === "iOS" && d.connectionProperties?.pairingState === "paired" &&
    (!want || [d.deviceProperties?.name, d.identifier, d.hardwareProperties?.udid].includes(want)));
  // 지금 닿는 기기 먼저: 연결 중(tunnel) > 케이블·와이파이로 보이는 기기(transportType 있음) > 꺼져 있거나 멀리 있는 기기
  // (폰을 바꾸면 예전 폰도 같은 이름으로 남아 있어서, 이름만으로 고르면 예전 폰을 고를 수 있다)
  const rank = d => (d.connectionProperties?.tunnelState === "connected" ? 2 : 0) + (d.connectionProperties?.transportType ? 1 : 0);
  ds.sort((a,b) => rank(b) - rank(a));
  const d = ds[0]; if (!d) process.exit(1);
  console.log(d.identifier, d.hardwareProperties.udid, d.deviceProperties.name);
' "$JSON" "$WANT") || { echo "✗ 연결된 아이폰을 못 찾았어요. 아이폰 잠금을 풀고 같은 와이파이(또는 케이블)인지 확인해 주세요."; exit 1; }
rm -f "$JSON"
echo "  $NAME"

echo "▸ 빌드"
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug \
  -destination "id=$UDID" -derivedDataPath "$DERIVED" -allowProvisioningUpdates -quiet build

echo "▸ 설치"
xcrun devicectl device install app --device "$ID" "$APP"

echo "▸ 실행"
xcrun devicectl device process launch --device "$ID" --terminate-existing "$BUNDLE_ID" || \
  echo "  (실행은 못 했어요. 아이폰에서 직접 열어 주세요. '신뢰하지 않는 개발자'가 뜨면 설정 → 일반 → VPN 및 기기 관리에서 신뢰)"

echo "✓ 반영 끝 ($(date '+%m-%d %H:%M')) · 무료 계정이라 7일 뒤 다시 반영 필요"
