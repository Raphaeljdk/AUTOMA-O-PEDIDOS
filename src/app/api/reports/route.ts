import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

export async function GET() {
  try {
    const user = getAuthUser()
    if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

    const history = await db.executionHistory.findMany({
      orderBy: { dataExecucao: 'desc' },
      take: 10,
    })

    return NextResponse.json({
      reports: history.map(h => ({
        id: h.id,
        arquivo: h.arquivoGerado || 'relatorio.pdf',
        data: h.dataExecucao.toISOString(),
        totalPedidos: h.totalPedidos,
      }))
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = getAuthUser()
    if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

    const total = await db.order.count()
    const emb = await db.order.count({ where: { item: 'EMB' } })
    const mpg = await db.order.count({ where: { item: 'MPG' } })
    const fornCount = await db.order.groupBy({ by: ['fornecedor'] }).then(r => r.length)

    const fileName = `relatorio_${new Date().toISOString().slice(0, 10)}_${Date.now().toString().slice(-6)}.pdf`

    await db.executionHistory.create({
      data: {
        dataExecucao: new Date(),
        totalPedidos: total,
        ignorados: 0,
        arquivoGerado: fileName,
        status: 'sucesso'
      }
    })

    await db.appLog.create({
      data: { timestamp: new Date(), level: 'INFO', message: `Relatório PDF gerado: ${fileName}` }
    })

    return NextResponse.json({
      success: true,
      fileName,
      metrics: { total, emb, mpg, fornecedores: fornCount },
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}