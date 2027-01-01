export interface game_info { id: string; name: string; by: string; kind: string; time: string; pitch: string; rules: string[]; relic: string; ready: boolean; trial?: string }
export const GAME_INFO: game_info[] = [
    { id: 'auction', name: '수상한 경매장', by: 'Claude + GPT, 그림 Gemini', kind: '심리전', time: '약 10분', relic: 'r12', ready: true, pitch: '진짜인지 가짜인지는 낙찰받아 봐야 안다',
        rules: ['유물마다 사람들이 서로 다른 힌트를 받아요. 사실대로 말할지는 자유예요.', '모두 몰래 입찰하고, 가장 높게 쓴 사람이 사요.', '남은 코인과 유물의 진짜 값을 더해 1등을 가려요. 같은 분류 3점이면 +30.'] },
    { id: 'elevator', name: '마지막 엘리베이터', by: 'Claude + GPT + Gemini', kind: '협동 + 욕심', time: '10~15분', relic: 'r18', ready: true, pitch: '딱 한 층만 더 내려가자고 누가 그랬더라',
        rules: ['층마다 할 일을 하나 골라요. 깊이 뒤질수록 많이 줍고 잘 갇혀요.', '친구가 갇히면 구하러 갈지 정해요. 못 구하면 유령이 돼요.', '더 내려갈지 투표해요. 엘리베이터가 버티지 못하면 거의 다 잃어요.'] },
    { id: 'wheel', name: '멈춘 관람차', by: 'Claude', kind: '협동 탈출', time: '10~13분', relic: 'gondola', ready: true, pitch: '내가 만질 장치의 답은 친구 화면에만 있다',
        rules: ['내 단서를 말로 알려 주고, 친구 말을 듣고 내 장치를 움직여요.', '장치 다섯 개를 풀면 땅에 도착해요. 하나에 2분 30초예요.', '틀리거나 시간이 다 되면 안전핀이 빠져요. 다섯 개가 다 빠지면 끝나요.'] },
    { id: 'lantern', name: '마지막 등불', by: 'Claude + GPT, 그림 Gemini', kind: '실시간 협동, PC 전용', time: '한 층 1분 안팎', relic: 'lantern', ready: false, trial: '/lantern', pitch: '어둠 속 광산, 모이면 살고 흩어지면 번다', rules: [] },
    { id: 'lab', name: '몬스터 연구소', by: 'GPT', kind: '키우기', time: '', relic: 'r04', ready: false, pitch: '무엇이 나올지 모르는 알을 함께 부화', rules: [] },
    { id: 'doodle', name: '낙서 유령', by: 'Gemini', kind: '그림', time: '', relic: 'r13', ready: false, pitch: '그림 실력은 중요하지 않다', rules: [] },
    { id: 'bumper', name: '범퍼카 난투', by: 'Claude + Gemini', kind: '실시간', time: '', relic: 'r06', ready: false, pitch: '밀어내고 마지막까지 남기', rules: [] },
    { id: 'sub', name: '심해 탐사대', by: 'GPT + Gemini', kind: '역할 협동', time: '', relic: 'r20', ready: false, pitch: '잠수함 하나, 할 일은 다섯 개', rules: [] },
];
export const info_of = (id: string) => GAME_INFO.find((g) => g.id === id)!;
