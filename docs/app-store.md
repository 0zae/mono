# App Store 출시 메모 (무료 앱 · 아이폰 전용)

App Store Connect에 적을 내용과 아직 할 일을 모아 둔 메모. 2026-12-15 작성.

## 아직 남은 일 (코드 밖)
- [ ] Apple Developer Program 가입 (연 99달러). 개인 가입이면 판매자 이름이 실명으로 나온다.
- [ ] 가입 후 Xcode 팀을 유료 팀으로 바꾸기 (지금 `DEVELOPMENT_TEAM = MZK5642D74`는 무료 Personal Team).
- [ ] 번들 ID `com.youngzae.mono`, `com.youngzae.mono.widget`를 App Store Connect에 등록.
- [ ] 앱 이름 정하기: App Store 이름은 겹칠 수 없다. 'Mono'는 이미 있을 가능성이 크다 → 예: `Mono 가계부`, `Mono - 한 줄 가계부`. 특허청 KIPRIS에서 상표도 확인.
- [ ] 개인정보처리방침을 웹에 올리기: `public/privacy.html`을 main에 올리면 GitHub Pages로
      https://0zae.github.io/mono/privacy.html 에 뜬다 (올린 뒤 주소가 열리는지 확인).
- [ ] 스크린샷: 아이폰 6.9인치(1320×2868 등) 최소 1장, 최대 10장. 카드사·은행 로고가 보이지 않게.
- [ ] 아카이브·업로드: 유료 팀으로 바꾼 뒤 Xcode › Product › Archive → Distribute (또는 `xcodebuild archive` + `xcodebuild -exportArchive`). Release 구성은 `CAPACITOR_DEBUG`가 꺼져 있다.

## 기본 정보
| 항목 | 값 |
|---|---|
| 가격 | 무료 (앱 내 구입 없음 → 통신판매업 신고 대상 아님) |
| 기본 카테고리 | 금융 (Finance) · 보조: 생산성 |
| 지원 기기 | iPhone만 (`TARGETED_DEVICE_FAMILY = 1`) |
| 개인정보처리방침 URL | https://0zae.github.io/mono/privacy.html |
| 지원 URL | https://github.com/0zae/mono/issues |
| 저작권 | 2026 (판매자 이름) |
| 수출 규정(암호화) | HTTPS만 씀 → 면제. Info.plist `ITSAppUsesNonExemptEncryption = NO` 넣어 둠 |

## 연령 등급
설문은 모두 '없음'으로 → 4+. (Gemini API의 18세 이상 조건은 이용자가 직접 넣는 Google 키의 약관이라, 앱 안 동의 창과 방침에 적어 둠)

## 앱 개인정보 라벨 (App Privacy)
'데이터를 수집함'으로 답한다. 개발자 서버는 없지만, 이용자가 동의해 Gemini를 켜면 기기 밖(Google)으로 보내고 무료 키는 Google이 보관·활용할 수 있어서 보수적으로 적는다. `ios/App/App/PrivacyInfo.xcprivacy`와 맞춰 둠.

| 데이터 종류 | 쓰임 | 사용자와 연결 | 추적 |
|---|---|---|---|
| 금융 정보 › 기타 금융 정보 (결제 알림 글, 기록 문장의 금액·상호) | 앱 기능 | 아니요 | 아니요 |
| 사용자 콘텐츠 › 사진 또는 비디오 (영수증 사진) | 앱 기능 | 아니요 | 아니요 |
| 사용자 콘텐츠 › 기타 사용자 콘텐츠 (카테고리·결제수단 이름) | 앱 기능 | 아니요 | 아니요 |

광고·분석 도구·추적 없음. 계정 없음(계정 삭제 기능 의무 없음).

## 심사 메모 (App Review Information › Notes) — 영어로 붙여넣기
```
Mono is a one-line expense tracker. All records stay on the device; there is no account and no server.

Core features work without any setup: type a line such as "Starbucks 5,800" on the home screen and tap ✓.
History, calendar, analysis and backup are under "내역 보기" (View history) and the gear icon.

Optional features:
1) Gemini (Settings › Gemini): the user can enter their own Google Gemini API key to auto-categorize
   and to read receipt photos. Before anything is sent, the app shows a consent screen explaining what
   is sent (entry text, payment notification text, receipt photos) and that it goes to Google.
   Nothing is sent if the user does not agree.
2) Payment notifications (Settings › 결제 알림): the user adds a Shortcuts automation from an iCloud link.
   It forwards card/bank app notifications containing "승인"/"결제" (approved/payment) to the app via an
   App Intent ("Mono에 결제 보내기"). They appear as cards under the input field.
   Demo video: (link)

No login is required. Demo Gemini key for review: (optional, paste a key with a low quota)
```

## 이미 코드에서 한 것 (2026-12-15)
- Gemini 전송 동의 창 (`askGeminiConsent`, kv `gemini.agreed`): 동의 전에는 키가 있어도 아무것도 안 보냄. 가이드라인 5.1.2, 개인정보보호법 국외 이전 고지.
- 설정 › 정보 › 개인정보처리방침 (앱 안에서 `privacy.html`을 보여 줌, 인터넷 없어도 보임).
- 백그라운드 오디오(`UIBackgroundModes audio`)와 안내 영상 PiP 제거 (가이드라인 2.5.4).
- 개인정보 매니페스트: 앱(UserDefaults CA92.1, 파일 시각 C617.1, 수집 데이터 3종) + 위젯(없음).
- 아이폰 전용, iPad 화면 방향 제거.
