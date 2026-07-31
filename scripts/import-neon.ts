import { PrismaClient } from '@prisma/client'
import * as XLSX from 'xlsx'

const db = new PrismaClient({
  datasourceUrl: 'postgresql://neondb_owner:npg_RNcSHnF7L9QU@ep-patient-rice-acf7cugy-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=require'
})

async function main() {
  const wb = XLSX.readFile('/home/z/my-project/download/automacao_pedidos/dados/PEDIDOS DE COMPRAS GERAL.xlsx')
  const ws = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: null })

  console.log('Lendo ' + rows.length + ' linhas da planilha...')

  const orders: any[] = []
  let ignored = 0

  for (const row of rows) {
    const pedido = row['N do Pedido'] || row['N do pedido']
    if (!pedido) { ignored++; continue }

    const fornecedor = String(row['Fornecedor'] || 'N/A')
    const item = String(row['Item'] || 'EMB').toUpperCase()
    const descricao = String(row['Dscription'] || '')

    let dataEntrega: Date | null = null
    if (row['Dt Entrega']) {
      const val = String(row['Dt Entrega'])
      const parts = val.split('/')
      if (parts.length === 3) {
        dataEntrega = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]))
      }
    }

    const quantidade = parseFloat(String(row['Quantidade'] || '0'))
    const unidade = String(row['Unidade'] || 'UN')
    const valorUnit = parseFloat(String(row['Valor Unit.'] || '0'))
    const moeda = String(row['Moeda'] || 'BRL')

    orders.push({
      pedido: String(pedido),
      fornecedor,
      item: item === 'MPG' ? 'MPG' : 'EMB',
      descricao,
      dataEntrega,
      quantidade,
      unidade,
      valorUnit,
      moeda,
      status: 'Pendente'
    })
  }

  console.log('Pedidos validos: ' + orders.length + ', Ignorados: ' + ignored)

  const deleted = await db.order.deleteMany({})
  console.log('Deletados ' + deleted.count + ' pedidos antigos')

  for (let i = 0; i < orders.length; i += 100) {
    await db.order.createMany({ data: orders.slice(i, i + 100) })
  }
  console.log('Importados ' + orders.length + ' pedidos reais!')

  const emb = orders.filter(o => o.item === 'EMB').length
  const mpg = orders.filter(o => o.item === 'MPG').length
  const fornecedores = new Set(orders.map(o => o.fornecedor)).size
  console.log('EMB: ' + emb + ' | MPG: ' + mpg + ' | Fornecedores: ' + fornecedores)
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1) })
