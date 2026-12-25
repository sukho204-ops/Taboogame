# 🔥 Firebase Realtime Database 설정 & 모바일 배포 가이드 (무료 · 5분 컷)

각자 스마트폰으로 실시간 멀티플레이(설명자 / 감시자 / 맞추는 팀원 역할 분리)를 하려면 **Firebase 무료 플랜(Spark)**을 연결하면 됩니다. 카드 등록 없이 무료로 사용할 수 있습니다.

---

## 1단계: Firebase 프로젝트 만들기
1. [Firebase Console](https://console.firebase.google.com/)에 구글 계정으로 로그인합니다.
2. **프로젝트 추가**를 클릭하고 이름(예: `taboo-party`)을 입력한 뒤 생성합니다. (Google 애널리틱스는 꺼도 됩니다.)

## 2단계: Realtime Database 켜기
1. 왼쪽 메뉴에서 **빌드(Build) → Realtime Database**를 클릭합니다.
2. **데이터베이스 만들기**를 클릭합니다.
3. 위치는 가까운 곳(예: `싱가포르(asia-southeast1)`)을 선택합니다.
4. 보안 규칙은 **테스트 모드에서 시작**을 선택하고 **사용 설정**을 누릅니다.
   - *(참고: 테스트 모드는 30일 후 만료됩니다. 계속 쓰려면 **규칙(Rules)** 탭에서 아래 규칙으로 게시해 두세요.)*

```json
{
  "rules": {
    "rooms": {
      "$roomCode": {
        ".read": true,
        ".write": true
      }
    }
  }
}
```

## 3단계: 웹 앱 설정값 복사하기
1. 왼쪽 상단 톱니바퀴(⚙️) → **프로젝트 설정**을 클릭합니다.
2. 아래로 내려 **내 앱**에서 **웹(`</>`)** 아이콘을 클릭하고 앱 닉네임(예: `taboo-web`)을 입력 후 등록합니다.
3. 화면에 나오는 `firebaseConfig` 객체 값을 복사해서 이 프로젝트의 `firebase-config.js` 파일에 붙여넣습니다.
   - **`databaseURL`이 반드시 포함되어야 합니다!** (예: `https://taboo-party-default-rtdb.asia-southeast1.firebasedatabase.app`)
   - 만약 `firebaseConfig`에 `databaseURL`이 빠져 있다면, **Realtime Database → 데이터** 탭 맨 위에 표시된 URL을 복사해 넣어주세요.

> 💡 **팁:** `firebase-config.js`를 수정하지 않아도, 웹앱 안의 **멀티플레이 → ⚙️ Firebase 연결 설정** 버튼에서 JSON을 붙여넣어 바로 테스트할 수도 있습니다. 다만 친구들도 별도 입력 없이 바로 들어오게 하려면 `firebase-config.js`에 넣어두고 배포하는 것이 가장 편합니다!

## 4단계: 모바일로 친구들과 접속하기 (무료 배포)
1. [Netlify Drop](https://app.netlify.com/drop)에 접속합니다.
2. `taboo-game` 폴더를 통째로 브라우저에 드래그 앤 드롭합니다.
3. 생성된 `https://xxxx.netlify.app` 링크를 친구들에게 공유하거나, 방을 만든 뒤 **🔗 초대 링크 복사** 버튼을 눌러 카톡으로 보내면 친구들은 링크를 누르고 닉네임만 입력해 바로 참여할 수 있습니다!
