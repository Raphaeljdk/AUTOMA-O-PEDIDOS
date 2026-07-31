import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/auth'
import * as XLSX from 'xlsx'

export async function POST(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    if (user.role !== 'admin' && user.role !== 'gerente') {
      return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
    }

    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const workbook = XLSX.read(buffer, { type: 'buffer' })
    const sheetName = workbook.SheetNames[0]
    const sheet = workbook.Sheets[sheetName]
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: null })

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Planilha vazia' }, { status: 400 })
    }

    // Mapear colunas - suporta variações de nome
    const getCol = (row: Record<string, any>, keys: string[]) => {
      for (const k of keys) {
        const found = Object.keys(row).find(rk => rk.toLowerCase().trim().includes(k.toLowerCase()))
        if (found && row[found] != null) return String(row[found]).trim()
      }
      return null
    }

    const getNum = (row: Record<string, any>, keys: string[]): number | null => {
      for (const k of keys) {
        const found = Object.keys(row).find(rk => rk.toLowerCase().trim().includes(k.toLowerCase()))
        if (found && row[found] != null) {
          const n = parseFloat(String(row[found]).replace(',', '.'))
          return isNaN(n) ? null : n
        }
      }
      return null
    }

    const parseDate = (val: string | null): Date | null => {
      if (!val) return null
      // formato DD/MM/YYYY
      const parts = String(val).split('/')
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]))
        return isNaN(d.getTime()) ? null : d
      }
      // formato ISO ou timestamp Excel
      const d = new Date(val)
      return isNaN(d.getTime()) ? null : d
    }

    const orders: any[] = []
    let imported = 0
    let ignored = 0

    for (const row of rows) {
      const pedido = getCol(row, ['pedido', 'n do pedido', 'nº do pedido', 'nº'])
      if (!pedido) { ignored++; continue }

      const fornecedor = getCol(row, ['fornecedor']) || 'N/A'
      const item = getCol(row, ['item']) || 'EMB'
      const descricao = getCol(row, ['dscription', 'descrição', 'description', 'desc']) || ''
      const dataEntrega = parseDate(getCol(row, ['dt entrega', 'data entrega', 'entrega', 'data']))
      const quantidade = getNum(row, ['quantidade', 'qtd'])
      const unidade = getCol(row, ['unidade', 'un']) || 'UN'
      const valorUnit = getNum(row, ['valor unit', 'valor', 'valor unit.', 'preço', 'preco'])
      const moeda = getCol(row, ['moeda']) || 'BRL'

      // Verificar se status existe na planilha
      const status = getCol(row, ['status']) || 'Pendente'

      orders.push({
        pedido,
        fornecedor,
        item: item.toUpperCase() === 'MPG' ? 'MPG' : 'EMB',
        descricao,
        dataEntrega,
        quantidade,
        unidade,
        valorUnit,
        moeda,
        status: ['Entregue', 'Entregue', 'entregue', 'CANCELADO', 'Cancelado'].includes(status) ? 'Entregue' : 'Pendente'
      })
      imported++
    }

    // Limpar pedidos antigos e importar novos
    await db.order.deleteMany({})

    // Inserir em lotes de 100
    for (let i = 0; i < orders.length; i += 100) {
      await db.order.createMany({ data: orders.slice(i, i + 100) })
    }

    // Registrar log
    await db.appLog.create({
      data: {
        timestamp: new Date(),
        level: 'INFO',
        message: `Planilha importada por ${user.nome}: ${imported} pedidos importados, ${ignored} ignorados. Arquivo: ${file.name}`
      }
    })

    // Registrar na histórico de execução
    await db.executionHistory.create({
      data: {
        dataExecucao: new Date(),
        totalPedidos: imported,
        ignorados: ignored,
        arquivoGerado: file.name,
        status: 'sucesso'
      }
    })

    // Estatísticas
    const emb = orders.filter(o => o.item === 'EMB').length
    const mpg = orders.filter(o => o.item === 'MPG').length
    const fornecedores = new Set(orders.map(o => o.fornecedor)).size

    return NextResponse.json({
      success: true,
      message: `Importação concluída!`,
      importados: imported,
      ignorados: ignored,
      emb,
      mpg,
      fornecedores
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
