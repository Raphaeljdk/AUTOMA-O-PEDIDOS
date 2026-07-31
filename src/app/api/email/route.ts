import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/auth'

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

    // Calcular próxima segunda a sexta
    const nextMon = new Date()
    if (nextMon.getDay() === 1) {
      nextMon.setDate(nextMon.getDate() + 7)
    } else {
      const daysUntilMon = (8 - nextMon.getDay()) % 7
      nextMon.setDate(nextMon.getDate() + daysUntilMon)
    }
    nextMon.setHours(0, 0, 0, 0)
    const nextFri = new Date(nextMon)
    nextFri.setDate(nextFri.getDate() + 4)
    nextFri.setHours(23, 59, 59, 999)

    const orders = await db.order.findMany({
      where: {
        dataEntrega: { gte: nextMon, lte: nextFri },
      },
      orderBy: [{ fornecedor: 'asc' }, { dataEntrega: 'asc' }],
    })

    // Agrupar por fornecedor
    const byFornecedor: Record<string, typeof orders> = {}
    for (const o of orders) {
      const key = o.fornecedor || 'N/A'
      if (!byFornecedor[key]) byFornecedor[key] = []
      byFornecedor[key].push(o)
    }

    const fornecedores = Object.keys(byFornecedor).sort()

    const periodoStr = `${nextMon.toLocaleDateString('pt-BR')} a ${nextFri.toLocaleDateString('pt-BR')}`

    // Montar texto do email
    let emailBody = `Boa tarde !!\n\nSegue pedidos para entrega da proxima semana!!\n\n`
    emailBody += `RELATORIO DE PEDIDOS ( EMB E MPG ) DA SEMANA SEGUINTE\n`
    emailBody += `Periodo: ${periodoStr}\n`
    emailBody += `Total de pedidos: ${orders.length}\n`
    emailBody += `-`.repeat(60) + `\n\n`

    for (const forn of fornecedores) {
      const pedidos = byFornecedor[forn]
      emailBody += `FORNECEDOR: ${forn} (${pedidos.length} pedidos)\n`
      emailBody += `-`.repeat(40) + `\n`
      for (const p of pedidos) {
        const dt = p.dataEntrega ? new Date(p.dataEntrega).toLocaleDateString('pt-BR') : 'Sem data'
        emailBody += `  Pedido: ${p.pedido} | Item: ${p.item} | Entrega: ${dt}`
        if (p.quantidade) emailBody += ` | Qtd: ${p.quantidade} ${p.unidade || ''}`
        if (p.valorUnit) emailBody += ` | Valor: R$ ${Number(p.valorUnit).toFixed(2)}`
        emailBody += `\n`
        emailBody += `  Descricao: ${p.descricao}\n\n`
      }
      emailBody += `\n`
    }

    emailBody += `-`.repeat(60) + `\n`
    emailBody += `Total geral: ${orders.length} pedidos | EMB: ${orders.filter(o => o.item === 'EMB').length} | MPG: ${orders.filter(o => o.item === 'MPG').length}\n`
    emailBody += `\nAtt,\n${user.nome}\nPolyexcel Comercio de Plasticos Ltda`

    return NextResponse.json({
      orders: orders.map(o => ({
        ...o,
        dataEntrega: o.dataEntrega ? o.dataEntrega.toISOString() : null,
      })),
      byFornecedor: Object.fromEntries(
        fornecedores.map(f => [
          f,
          byFornecedor[f].map(o => ({
            ...o,
            dataEntrega: o.dataEntrega ? o.dataEntrega.toISOString() : null,
          })),
        ])
      ),
      fornecedores,
      periodoStr,
      totalPedidos: orders.length,
      emb: orders.filter(o => o.item === 'EMB').length,
      mpg: orders.filter(o => o.item === 'MPG').length,
      emailSubject: `RELATORIO DE PEDIDOS ( EMB E MPG ) DA SEMANA SEGUINTE`,
      emailBody,
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Erro ao carregar pedidos' }, { status: 500 })
  }
}
