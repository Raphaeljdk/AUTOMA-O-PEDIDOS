import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/auth'

export async function POST(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    if (user.role !== 'admin' && user.role !== 'gerente') {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
    }
    const nextMon = new Date()
    const daysUntilMon = (7 - nextMon.getDay() + 1) % 7 || 7
    nextMon.setDate(nextMon.getDate() + daysUntilMon)
    nextMon.setHours(0, 0, 0, 0)
    const nextFri = new Date(nextMon)
    nextFri.setDate(nextFri.getDate() + 4)
    nextFri.setHours(23, 59, 59, 999)
    const totalPedidos = await db.order.count({
      where: { dataEntrega: { gte: nextMon, lte: nextFri } }
    })
    const totalGeral = await db.order.count()
    const ignorados = totalGeral - totalPedidos
    const fileName = `pedidos_filtrados_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}_${Date.now().toString().slice(-6)}.xlsx`
    await db.executionHistory.create({
      data: { dataExecucao: new Date(), totalPedidos, ignorados, arquivoGerado: fileName, status: 'sucesso' }
    })
    await db.appLog.create({
      data: { timestamp: new Date(), level: 'INFO', message: `Automação executada por ${user.nome}: ${totalPedidos} pedidos` }
    })
    return NextResponse.json({ success: true, total: totalPedidos, ignorados, mensagem: `Concluído! ${totalPedidos} pedidos. ${ignorados} ignorados.`, arquivoGerado: fileName })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    const history = await db.executionHistory.findMany({ orderBy: { dataExecucao: 'desc' }, take: 20 })
    return NextResponse.json({ history: history.map(h => ({ ...h, dataExecucao: h.dataExecucao.toISOString() })) })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
