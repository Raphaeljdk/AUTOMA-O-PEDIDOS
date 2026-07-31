import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/auth'

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const periodo = searchParams.get('periodo') || '90d'
    const itemFilter = searchParams.get('item') || 'all'
    const fornecedor = searchParams.get('fornecedor') || 'all'
    const statusFilter = searchParams.get('status') || 'all'
    const search = searchParams.get('search') || ''

    const where: any = {}

    if (periodo && periodo !== 'all') {
      const days = parseInt(periodo.replace('d', ''))
      const cutoff = new Date()
      cutoff.setDate(cutoff.getDate() - days)
      where.dataEntrega = { gte: cutoff }
    }

    if (itemFilter && itemFilter !== 'all') where.item = itemFilter
    if (fornecedor && fornecedor !== 'all') where.fornecedor = fornecedor
    if (statusFilter && statusFilter !== 'all') where.status = statusFilter
    if (search) {
      where.OR = [
        { pedido: { contains: search } },
        { fornecedor: { contains: search } },
        { descricao: { contains: search } },
      ]
    }

    const [orders, totalCount, embCount, mpgCount, pendCount, fornecedores] = await Promise.all([
      db.order.findMany({ where, orderBy: { dataEntrega: 'desc' }, take: 100 }),
      db.order.count({ where }),
      db.order.count({ where: { ...where, item: 'EMB' } }),
      db.order.count({ where: { ...where, item: 'MPG' } }),
      db.order.count({ where: { ...where, status: 'Pendente' } }),
      db.order.findMany({ distinct: ['fornecedor'], select: { fornecedor: true }, orderBy: { fornecedor: 'asc' } }),
    ])

    const allOrders = await db.order.findMany({
      where: { dataEntrega: { not: null } },
      select: { dataEntrega: true }
    })
    const weekMap = new Map<string, number>()
    for (const o of allOrders) {
      if (!o.dataEntrega) continue
      const d = new Date(o.dataEntrega)
      const weekStart = new Date(d)
      weekStart.setDate(d.getDate() - d.getDay() + 1)
      const key = weekStart.toISOString().slice(0, 10)
      weekMap.set(key, (weekMap.get(key) || 0) + 1)
    }
    const evolucao = Array.from(weekMap.entries())
      .map(([semana, qtd]) => ({ semana, qtd }))
      .sort((a, b) => a.semana.localeCompare(b.semana))

    const distrib = [
      { tipo: 'EMB', qtd: await db.order.count({ where: { item: 'EMB' } }) },
      { tipo: 'MPG', qtd: await db.order.count({ where: { item: 'MPG' } }) },
    ]

    const fornRaw = await db.order.groupBy({
      by: ['fornecedor'],
      _count: { fornecedor: true },
      orderBy: { _count: { fornecedor: 'desc' } },
      take: 10
    })
    const topForn = fornRaw.map(f => ({ fornecedor: f.fornecedor, qtd: f._count.fornecedor }))

    return NextResponse.json({
      orders: orders.map(o => ({
        ...o,
        dataEntrega: o.dataEntrega ? o.dataEntrega.toISOString() : null,
      })),
      metrics: { total: totalCount, emb: embCount, mpg: mpgCount, pendentes: pendCount },
      evolucao,
      distribuicao: distrib,
      topFornecedores: topForn,
      fornecedores: fornecedores.map(f => f.fornecedor),
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Erro ao carregar dados' }, { status: 500 })
  }
}
