# 한판

링크 하나로 2~6명이 바로 모여 노는 웹게임 모음이자, 게임 개발을 처음 배우는 과정을 남기는 기록장입니다.

- **수상한 경매장**: 서로 다른 소문을 들고 벌이는 비공개 입찰 심리전
- **마지막 엘리베이터**: 한 층만 더 내려가자고 조르는 협동 탐험
- **멈춘 관람차**: 내 장치의 답이 친구 화면에만 있는 협동 탈출
- **마지막 등불** (시험판, `/lantern`): 불빛을 들고 어두운 광산을 파 내려가는 1~4인 실시간 협동. 기획은 `docs/lantern.md`

Claude, GPT, Gemini를 혼자 또는 함께 써서 게임을 하나씩 만들고 비교합니다. 과정은 사이트의 제작 일지와 지식 노트(`content/`)에, AI에게 준 요청서는 `ai/`에 있습니다.

## 실행

```bash
npm install
npm run dev     # 로컬 서버
npm test        # 규칙 시험
npm run sim     # 봇끼리 돌려 밸런스 재기
npx wrangler dev --port 8801 --var TIME_SCALE:0.02   # 50배속 서버를 띄운 뒤
node tests/e2e.ts http://localhost:8801              # 여러 명 동시 접속 시험
node tests/lantern_e2e.ts http://localhost:8802      # 마지막 등불 시험. 이쪽은 정상 속도 서버에서 돌린다
```

한 브라우저에서 여러 명인 척 시험하려면 방 주소 뒤에 `?p=1`, `?p=2`를 붙입니다.

## 구조

| 위치 | 내용 |
|---|---|
| `src/shared/` | 게임 규칙. 화면과 서버를 모르는 순수 함수 |
| `src/server/` | 방 하나를 맡는 작은 서버 (Cloudflare Durable Object) |
| `src/client/` | 화면 (Preact) |
| `content/` | 제작 일지와 지식 노트 |
| `tests/` | 규칙, 밸런스, 동시 접속 시험 |

글꼴은 [Galmuri](https://github.com/quiple/galmuri)(SIL OFL 1.1)를 씁니다.
