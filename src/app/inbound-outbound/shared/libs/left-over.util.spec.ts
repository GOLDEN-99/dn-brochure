import { TVisit, TVisitStatus } from '../types/receiving.type';
import { buildLeftRows, groupLeftRows, LEFT_KIND } from './left-over.util';

const visit = (id: number, status: TVisitStatus) => ({ id, status }) as TVisit

describe('buildLeftRows', () => {
  const brief = (rows: ReturnType<typeof buildLeftRows>) => rows.map(r => `${r.kind}:${r.visit.id}`)

  it('lists unloading, then waiting, then booked, keeping the API order inside each', () => {
    const rows = buildLeftRows({
      leftOpen: [visit(1, 'UNLOADING'), visit(2, 'UNLOADING')],
      leftPending: [visit(3, 'BOOKED'), visit(4, 'WAITING'), visit(5, 'BOOKED'), visit(6, 'WAITING')],
    })

    expect(brief(rows)).toEqual(['unloading:1', 'unloading:2', 'waiting:4', 'waiting:6', 'booked:3', 'booked:5'])
  })

  it('treats a list an older API omits as empty', () => {
    expect(brief(buildLeftRows({ leftOpen: [visit(1, 'UNLOADING')] }))).toEqual(['unloading:1'])
    expect(buildLeftRows({})).toEqual([])
  })

  it('groups only the kinds that have rows', () => {
    const groups = groupLeftRows(buildLeftRows({ leftPending: [visit(3, 'BOOKED')] }))

    expect(groups.map(g => [g.kind, g.rows.length])).toEqual([['booked', 1]])
  })
})

describe('LEFT_KIND', () => {
  it('words each close reason with the staff code and the status it expects', () => {
    expect([LEFT_KIND.waiting.status, LEFT_KIND.waiting.reason('4065')])
      .toEqual(['WAITING', 'ค้างจากวันก่อน: เช็คอินแล้วไม่ได้เรียกเข้าประตู (4065)'])
    expect([LEFT_KIND.booked.status, LEFT_KIND.booked.reason('4065')])
      .toEqual(['BOOKED', 'ค้างจากวันก่อน: รถไม่มาตามที่จอง (4065)'])
  })
})
