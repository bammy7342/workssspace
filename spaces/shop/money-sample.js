// '예시 보기'로 여는 정산. 전부 지어낸 내용 (실제 가게 자료를 코드에 넣지 않음)
// 보기 쉽게 '자리수 나누기': 줄마다 다른 자리에 1, 2, 3 … 을 넣어서 합계만 봐도 어느 줄이 더해졌는지 보임
//   매출: 카드 10,000,000 · 현금 2,000,000 · 간편결제 300,000 · 배달의민족 40,000 · 쿠팡이츠 5,000 · 계좌이체 600
//         → 기타결제 45,600, 순 매상 12,345,600
//   할인: 서비스 100,000 · 포장할인 20,000 · 직원할인 300 · 직원식사 40 · 제품폐기 5 · 쿠폰&리뷰 2건(= 6,000 자동)
//   지출: 업체 차례로 10,000,000 · 2,000,000 · 300,000 … 8 → 합계 12,345,678
//   시제: 50,000원 1장, 10,000원 2장 … 100원 6개
// 1일만 채움 (그래서 월 정산 합계도 같은 숫자). 저장하지 않음
import { config } from './config.js';
import { fixMonth, newDay } from './money-data.js';

const C = config.money;
export const SAMPLE = 'sample';

const PAYS = { card: 10000000, cash: 2000000, easy: 300000, baemin: 40000, coupang: 5000, bank: 600 };
const DISCS = { service: 100000, pack: 20000, staff: 300, meal: 40, waste: 5 };

export function sampleMonth() {
  const staff = [
    { id: 's1', name: '김하나', kind: 'staff', pay: 2000000 },
    { id: 's2', name: '이두리', kind: 'staff', pay: 2100000 },
    { id: 'a1', name: '최새봄', kind: 'ar', pay: 10000 },
    { id: 'a2', name: '정여름', kind: 'ar', pay: 11000 },
  ];
  const vendors = C.vendors.map((name, i) => ({ id: 'v' + i, name }));
  const day = newDay();
  day.who = '김하나';
  day.work = {
    s1: { t: ['09:00', '18:00', '12:00', '13:00', '', ''] },      // 근무 9시간, 휴게 1시간
    s2: { t: ['10:00', '20:00', '14:00', '16:00', '', ''] },      // 근무 10시간, 휴게 2시간
    a1: { t: ['17:00', '20:00', '', '', '', ''] },                // 3시간
    a2: { t: ['18:00', '22:00', '', '', '', ''], note: '예시 특이사항' },      // 4시간
  };
  for (const [id, w] of Object.entries(PAYS)) day.pay[id] = { n: 1, w };
  for (const [id, w] of Object.entries(DISCS)) day.disc[id] = { n: 1, w };
  day.disc.coupon = { n: 2 };
  vendors.forEach((v, i) => { day.spend[v.id] = { w: (i + 1) * 10 ** (7 - i) }; });
  C.cash.forEach((u, i) => { day.cash[u] = i + 1; });
  C.reviews.forEach((r, i) => { day.rev[r.id] = i + 1; });
  day.note = '예시 메모: 칸마다 다른 자리에 숫자를 넣어서 합계를 따라가기 쉽게 했어요';
  return Object.assign(fixMonth({ id: '2026-01', who: '김하나', staff, vendors, mon: { s1: { bonus: 100000 } }, days: { 1: day } }), { sample: true });
}
