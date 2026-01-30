# Chrome-Chatter

현재 보고 있는 웹 페이지의 컨텍스트를 활용하여 대화형으로 요약하거나 정보를 처리할 수 있는 Chrome 브라우저 확장 프로그램입니다. GitHub Copilot SDK를 통해強力한 AI 기능을 브라우저에 직접 통합합니다.

---

## 🏗️ Architecture & Remarks

### 1. 설계 결정

Chrome Extension 보안 모델(MV3)은 로컬 프로세스 실행을 제한합니다. 반면, **GitHub Copilot SDK**는 시스템에 설치된 **Copilot CLI**와 통신해야 합니다. 이를 위해 **로컬 프록시 서버 방식**을 채택하였습니다.

### 2. 기술 스택 및 구현 로직

- **Chrome Extension (MV3)**:
  - `Side Panel API`: 브라우저 옆면에 고정된 모던 채팅 UI 제공.
  - `Content Script`: 페이지 본문 중 `main`, `article` 등 핵심 영역을 추출하고 광고/메뉴 등의 노이즈를 필터링하는 스마트 텍스트 추출 엔진 탑재.
- **Local Proxy Server (Node.js)**:
  - `@github/copilot-sdk`: 공식 SDK를 이용한 세션 및 모델 관리.
  - **Streaming Response**: 실시간으로 답변이 출력되도록 SSE(Server-Sent Events) 지원.

---

## 🚀 시작하기

### 1. 사전 요구사항

- **Node.js** 18+
- **GitHub Copilot CLI** 설치 및 인증

  ```bash
  # gh CLI 및 Copilot 확장 설치
  brew install gh
  gh extension install github/gh-copilot

  # 인증 (필수)
  copilot auth login
  ```

### 2. 로컬 프록시 서버 실행

서버가 켜져 있어야 확장이 AI와 대화할 수 있습니다.

```bash
cd server
npm install
npm start
```

서버는 기본적으로 `http://localhost:3000`에서 동작합니다.

### 3. Chrome 확장 프로그램 로드

1. Chrome에서 `chrome://extensions` 접속
2. **개발자 모드** 활성화 (우측 상단)
3. **압축해제된 확장 프로그램을 로드합니다** 클릭
4. `chrome-chatter` 폴더 선택

---

## 📖 사용 가이드

1. 브라우저 우측 상단의 확장 아이콘을 클릭하여 **Side Panel**을 엽니다.
2. 원하는 웹 페이지를 방문하면 자동으로 페이지 제목과 내용이 분석 대기 상태가 됩니다.
3. 질문을 입력하거나 하단의 **빠른 작업** 버튼을 클릭하세요:
   - 📝 **요약하기**: 전체 내용을 간결하게 요약
   - 🎯 **핵심 포인트**: 중요한 점만 리스트업
   - 🌐 **번역하기**: 주요 내용을 다른 언어로 변환

---

## 🔧 문제 해결

- **"Disconnected"**: `server`가 정상적으로 실행 중인지 확인하세요.
- **인증 오류**: 터미널에서 `copilot auth login` 명령어를 통해 다시 한번 인증을 확인하세요.
- **페이지 인식 불가**: 🔄 새로고침 버튼을 눌러 컨텍스트를 강제로 다시 가져올 수 있습니다.

## 🛠️ 프로젝트 구조

- `manifest.json`: 브라우저 확장 설정
- `background.js`: 서비스 워커 및 패널 관리
- `content.js`: 페이지 텍스트 추출 로직
- `sidepanel.*`: 프론트엔드 채팅 UI 및 통신 로직
- `server/`: Copilot SDK 연동 서버
