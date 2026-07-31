import { PrismaClient } from '@prisma/client'
import { hash } from 'bcryptjs'

const db = new PrismaClient()

const FORNECEDORES = [
  'Tigre SA', 'Amanco Plásticos', 'Romagnole Produtos', 'Alfa Plásticos',
  'Vipal Plásticos', 'Plasticos Suzano', 'Braskem SA', 'Klockner Pentaplast',
  'Termotécnica SA', 'Ipiranga Plásticos', 'Dacarto Plásticos', 'Plasteco',
  'Cristal Plásticos', 'Nova Plásticos', 'Polipet Embalagens'
]

const DESCRICOES_EMB = [
  'Sacola PP 40x60 branca', 'Filme PEAD esticável 500mm', 'Caixa plástica 50L',
  'Tampa rosqueável 63mm', 'Bobina PEBD 600mm', 'Saco plástico 70x100',
  'Embalagem termoformada', 'Stretch film 17mic 450mm', 'Contentor plástico 30L',
  'Palete plástico 1200x1000', 'Fita adesiva 50mm', 'Lona plástica 6m',
  'Recipiente PP 5L tampa', 'Sacaria rafia 50kg', 'Copo descartável 200ml'
]

const DESCRICOES_MPG = [
  'Resina PP homopolímero', 'PEAD virgem granulado', 'PVC emulsionado',
  'PET injetável cristal', 'Masterbatch branco PP', 'Carga mineral PP',
  'Polietileno linear LLDPE', 'Estireno GPPS cristal', 'ABS de engenharia',
  'Polipropileno copolímero', 'Nylon 6 granulado', 'Polietileno HDPE',
  'Policarbonato compacto', 'Acetato de vinila EVA', 'SAN transparente'
]

function randomDate(start: Date, end: Date): Date {
  const d = new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()))
  d.setHours(0, 0, 0, 0)
  return d
}

async function main() {
  console.log('Criando tabelas...')
  await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL UNIQUE,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'user',
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ultimoAcesso" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
  )`)

  console.log('Seeding database...')
  const existingUsers = await db.user.count()
  if (existingUsers > 0) {
    console.log('Usuários já existem, pulando seed...')
    return
  }

  const hashedPw = await hash('Admin@123', 12)
  await db.user.createMany({
    data: [
      { username: 'admin', password: hashedPw, role: 'admin', nome: 'Administrador', email: 'admin@polyexcel.com.br', ativo: true },
      { username: 'victor.paixao', password: hashedPw, role: 'gerente', nome: 'Victor Paixão', email: 'victor.paixao@polyexcel.com.br', ativo: true },
    ],
    skipDuplicates: true,
  })
  console.log('Created 2 users')

  const hoje = new Date()
  const inicio = new Date(hoje)
  inicio.setDate(inicio.getDate() - 112)

  const orders: any[] = []
  let pedidoNum = 1001
  for (let w = 0; w < 16; w++) {
    const weekStart = new Date(inicio)
    weekStart.setDate(weekStart.getDate() + w * 7)
    const ordersThisWeek = 25 + Math.floor(Math.random() * 10)
    for (let i = 0; i < ordersThisWeek; i++) {
      const isEmb = Math.random() < 0.6
      orders.push({
        pedido: `PED-${pedidoNum++}`,
        fornecedor: FORNECEDORES[Math.floor(Math.random() * FORNECEDORES.length)],
        item: isEmb ? 'EMB' : 'MPG',
        descricao: (isEmb ? DESCRICOES_EMB : DESCRICOES_MPG)[Math.floor(Math.random() * 15)],
        dataEntrega: randomDate(weekStart, new Date(weekStart.getTime() + 6 * 86400000)),
        quantidade: Math.floor(Math.random() * 5000) + 100,
        unidade: isEmb ? 'un' : 'kg',
        valorUnit: parseFloat((Math.random() * 50 + 1).toFixed(2)),
        moeda: 'BRL',
        status: Math.random() < 0.4 ? 'Entregue' : (Math.random() < 0.8 ? 'Pendente' : 'Sem Data')
      })
    }
  }

  for (let i = 0; i < orders.length; i += 50) {
    await db.order.createMany({ data: orders.slice(i, i + 50) })
  }
  console.log(`Created ${orders.length} orders`)

  const logs = [
    { level: 'INFO', message: 'Sistema de Automação de Pedidos - Iniciando' },
    { level: 'INFO', message: 'Servidor iniciado com sucesso' },
    { level: 'INFO', message: 'Dados de exemplo gerados com sucesso' },
    { level: 'INFO', message: 'Login realizado: admin (admin) - IP: 192.168.1.100' },
    { level: 'WARNING', message: 'Pasta de saída não encontrada, criando...' },
    { level: 'INFO', message: 'Arquivo de pedidos carregado: PEDIDOS DE COMPRAS GERAL.xlsx' },
    { level: 'INFO', message: 'Processamento concluído! 32 pedidos encontrados. 5 ignorados.' },
    { level: 'ERROR', message: 'Falha ao enviar email: Connection timed out' },
    { level: 'INFO', message: 'Relatório PDF gerado: relatorio_20260731.pdf' },
    { level: 'INFO', message: 'Logout: admin' },
  ]
  for (const l of logs) {
    const ts = new Date(); ts.setMinutes(ts.getMinutes() - Math.floor(Math.random() * 60))
    await db.appLog.create({ data: { timestamp: ts, level: l.level, message: l.message } })
  }
  console.log(`Created ${logs.length} logs`)
  console.log('Seed completo!')
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1) })
