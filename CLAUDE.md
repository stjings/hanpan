# 한판 작업 지침

- TypeScript + Preact + Cloudflare Durable Objects. PHP 지침 중 이름 규칙(snake_case), 4칸 들여쓰기, "왜"를 쓰는 주석은 그대로 따른다. JSX 컴포넌트만 대문자로 시작한다
- 숨은 정보는 반드시 각 게임의 `view()`에서 걸러낸다. 화면에서만 가리지 않는다
- 게임 규칙에서 `Date.now()`와 `Math.random()`을 직접 쓰지 않고 `game_ctx`를 쓴다
- 방 서버에서 `setTimeout`을 쓰지 않는다. 잠들면 사라지므로 alarm 을 쓴다. 예외는 실시간으로 도는 `lantern_room`의 `setInterval` 하나뿐이고, 접속자가 없으면 꼭 끈다
- 규칙을 바꾸면 `npm test`, `npm run sim`, `tests/e2e.ts` 를 모두 돌린다. 마지막 등불은 `tests/lantern_e2e.ts` 도 돌린다
- 이 레포에서는 push 와 `npm run deploy` 가 허용되어 있다
- 게임을 만들거나 크게 고치면 `content/log/`에 일지를 남긴다. 숫자는 실제로 잰 것만 쓴다
