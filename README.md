# AMTC (Acha Mountain Tennis Club)

정기 모임 참석·대진표, 멤버 대회, 코트 예약 표를 한 곳에서 보는 정적 웹앱입니다. 빌드 과정이 없고 GitHub Pages 로 서빙합니다.

- 사이트: https://koozinsong.github.io/amtc/
- 클럽 소개: https://koozinsong.github.io/amtc/club/
- 관리자: https://koozinsong.github.io/amtc/admin.html

## 화면

- **정기 모임**: 참석 체크, 대진 생성·다시 섞기·조 조정, 완료 표시와 점수.
- **대회**: 멤버가 직접 만드는 개인전·팀전 대회 (대진표 비밀번호 필요), 결과 보관.
- **코트 예약**: 날짜·시간대·코트별 예약자 표, 엑셀 저장.
- **선수**: 멤버 명단. 관리자가 추가·수정하고 **게시하기**로 저장합니다.
- **클럽 소개**: `club/index.html`.

## 처음 한 번 하는 설정

순서대로 진행합니다. 비밀번호와 토큰은 코드·문서 어디에도 적지 않습니다.

### 1. 비밀번호 두 개 정하기

```bash
node tools/set_passwords.js
```

- **관리자 비밀번호**: 명단 관리, 정기 모임 만들기, 저장 서버 설정에 씁니다. 12자 이상으로, 다른 곳에서 쓰지 않는 것으로 정합니다. 검증값과 암호화된 토큰이 공개 저장소에 올라가므로 짧은 비밀번호는 추측으로 풀릴 수 있습니다.
- **대진표 비밀번호**: 멤버에게 알려 주는 비밀번호. 대진 생성·조 조정·대회 만들기·코트 예약 수정에 씁니다.
- 입력한 비밀번호는 저장되지 않고, 검증값(해시)만 `app.js`, `admin.html`, `tools/gas-proxy/Code.gs` 에 들어갑니다.
- 하나만 바꿀 때는 `node tools/set_passwords.js admin` 또는 `node tools/set_passwords.js wk`.
- **관리자 비밀번호를 나중에 바꾸면** 그동안 넣은 NTRP 와 저장된 토큰은 새 비밀번호로 읽을 수 없습니다 (둘 다 관리자 비밀번호로 암호화됩니다). 바꾸기 전에 NTRP 를 따로 적어 두고, 바꾼 뒤 선수 탭에서 전원의 NTRP 를 다시 넣고 → **게시하기** (토큰을 다시 묻습니다) → **NTRP 레벨 갱신** 순서로 진행합니다.
- 대진표 비밀번호는 바꿔도 데이터에 영향이 없습니다. `Code.gs` 를 새 버전으로 다시 배포하고 멤버에게 새 비밀번호를 알려 주면 됩니다.
- 같은 계정의 다른 클럽 앱과 비밀번호를 다르게 정합니다 (아래 "알아 둘 한계" 참고).
- 이 단계를 하기 전에는 어떤 비밀번호로도 로그인할 수 없습니다.

바꾼 뒤 커밋하고 push 합니다.

### 2. GitHub Pages 켜기

1. `main` 에 push 하면 Actions(`.github/workflows/pages.yml`)가 `gh-pages` 브랜치를 만듭니다. Actions 탭에서 초록색 체크가 뜬 뒤 2번으로 갑니다.
2. 저장소 Settings → Pages → Source: **Deploy from a branch**, Branch: **gh-pages / (root)**.
3. 1~2분 뒤 https://koozinsong.github.io/amtc/ 가 열리는지 확인합니다. Actions 가 권한 문제로 실패했다면 Settings → Actions → General → Workflow permissions 를 **Read and write** 로 바꾸고 다시 실행합니다.

### 3. 관리자 토큰

1. https://github.com/settings/personal-access-tokens/new
2. Repository access: *Only select repositories* → `koozinsong/amtc`
3. Permissions → Repository permissions → **Contents: Read and write**
4. 관리자 페이지에서 처음 저장할 때 토큰을 묻습니다. 붙여 넣으면 관리자 비밀번호로 암호화해 이 브라우저에 보관하고, 게시할 때 공개 파일 `data/tournament.json` 에도 암호화된 채로 함께 올립니다 (다른 기기에서 관리자 비밀번호만으로 저장할 수 있게 하기 위한 것입니다). 토큰은 이 저장소 하나, Contents 권한 하나로만 만듭니다.

### 4. 명단 넣기

관리자 페이지 → **선수** 탭에서 이름·성별·NTRP 를 넣고 **게시하기**. 이어서 정기 모임 탭 '정기 모임 생성' 카드의 **NTRP 레벨 갱신**을 누르면 대진 생성에 실력이 반영됩니다. 게시 결과에 `gh-pages ✗` 가 보이면 2번의 Actions 가 아직 끝나지 않은 것이니, 끝난 뒤 한 번 더 게시합니다.

### 5. 멤버 저장 서버 (Apps Script 프록시, 약 10분)

멤버 폰에는 토큰이 없으므로, 참석·대진·점수는 프록시가 대신 저장합니다.

1. **프록시용 토큰**을 3번과 같은 방법으로 하나 더 만듭니다 (`koozinsong/amtc`, Contents: Read and write). 관리자 토큰과 별개이고 앱에는 넣지 않습니다. 만료되면 멤버 저장이 모두 막히므로 만료일을 적어 두고, 새 토큰을 만들면 3 의 `GH_TOKEN` 값만 바꿉니다.
2. 개인 Gmail 계정으로 https://script.google.com → **새 프로젝트** (다른 프로젝트의 사본 만들기는 쓰지 않습니다) → 편집기의 내용을 지우고 `tools/gas-proxy/Code.gs` 전체를 붙여 넣기 → 저장.
3. ⚙ **프로젝트 설정** → **스크립트 속성** → 속성 추가: 이름 `GH_TOKEN`, 값 = 1 의 토큰.
4. **배포 → 새 배포** → 유형 **웹 앱** → 실행 사용자 **나**, 액세스 권한 **모든 사용자** → 배포. 'Google 에서 확인하지 않은 앱' 화면이 나오면 **고급 → (프로젝트 이름)(으)로 이동**을 눌러 허용한 뒤 **웹 앱 URL** 을 복사합니다.
5. 관리자 페이지 → 정기 모임 → **저장 서버 주소**에 URL 을 넣고 **저장** → **연결 확인**이 "연결됨"이면 주소와 코드 버전은 맞는 것입니다 (토큰과 비밀번호는 이 확인에 포함되지 않습니다). 이어서 정기 모임을 하나 만든 뒤, 관리자 로그인을 하지 않은 폰에서 참석을 눌러 저장되는지, 대진표 비밀번호로 대진 생성이 되는지 확인합니다. 참석 저장이 실패하면 3 의 `GH_TOKEN` 을, 대진 생성만 비밀번호 오류가 나면 비밀번호 설정 뒤의 `Code.gs` 를 붙여 넣고 다시 배포했는지 확인합니다.
6. `Code.gs` 가 바뀌면 (대진표 비밀번호를 바꾼 경우 포함) 배포 → **배포 관리** → ✏ → *새 버전* → 배포.

## 데이터

| 파일 | 내용 |
| --- | --- |
| `data/tournament.json` | 선수 명단 (NTRP 는 관리자 비밀번호로 암호화) |
| `data/weekly/index.json` | 모임·대회 목록, 레벨, 저장 서버 주소 |
| `data/weekly/sessions/<날짜>.json` | 모임별 참석·대진·점수 (대회는 `<날짜>t.json`) |
| `data/courts.json` | 코트 예약 표 |

`data/weekly/index.json` 의 `levels` 는 대진 균형에 쓰는 숫자로, 공개 파일에 들어갑니다.

## 개발

```bash
python3 -m http.server 8091
```

`http://localhost:8091` 에서는 GitHub 대신 브라우저 안 모의 저장소를 씁니다.

```bash
node tools/gas-proxy/test_tour.js
```

```bash
node tools/gas-proxy/test_local.js
```

앱(`app.js`)과 프록시(`Code.gs`)의 저장 규칙은 같아야 하며, 두 테스트가 일치를 검사합니다.

## 배포

`main` 에 push 하면 Actions 가 사이트를 `gh-pages` 로 게시합니다. `data/**` 와 README 만 바뀐 push 는 재배포하지 않습니다 (앱과 프록시가 두 브랜치에 직접 씁니다).

앱과 프록시가 `main` 의 `data/` 에 직접 커밋하므로, 로컬에서 push 하기 전에는 항상 `git pull --rebase` 를 먼저 합니다. 강제 push 는 멤버가 저장한 참석·대진을 지우므로 쓰지 않습니다.

## 알아 둘 한계: 같은 주소 아래의 다른 앱

이 앱은 `koozinsong.github.io` 아래에서 서빙되어, 같은 계정의 다른 Pages 앱과 브라우저 저장 공간을 공유합니다. 저장 키는 `amtc.` 로 구분해 서로 섞이지 않지만, 완전히 분리된 것은 아닙니다. 그래서 관리자·대진표 비밀번호는 다른 클럽 앱과 다르게 정하고, 완전한 분리가 필요하면 별도 계정의 Pages 나 자체 도메인으로 옮깁니다.
