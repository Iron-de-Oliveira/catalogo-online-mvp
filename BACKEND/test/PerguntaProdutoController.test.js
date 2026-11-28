const assert = require('node:assert/strict')
const test = require('node:test')
const prisma = require('../src/config/prisma')
const controller = require('../src/controllers/PerguntaProdutoController')

function criarResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    }
  }
}

function substituirMetodo(t, delegate, nome, metodo) {
  const original = delegate[nome]
  delegate[nome] = metodo
  t.after(() => {
    delegate[nome] = original
  })
}

test('rejects short questions without writing to the database', async () => {
  const response = criarResponse()
  await controller.criar(
    { params: { produtoId: '4' }, body: { pergunta: 'Oi' }, userId: 'cliente-1' },
    response
  )

  assert.equal(response.statusCode, 400)
  assert.match(response.body.error, /5 e 1000/)
})

test('creates a question linked to the authenticated customer', async (t) => {
  let dadosCriacao
  substituirMetodo(t, prisma.produto, 'findUnique', async () => ({ id: 4 }))
  substituirMetodo(t, prisma.perguntaProduto, 'create', async ({ data }) => {
    dadosCriacao = data
    return {
      id: 12,
      ...data,
      resposta: null,
      criadaEm: new Date('2026-01-01T00:00:00.000Z'),
      respondidaEm: null,
      usuario: { nome: 'Cliente de teste' }
    }
  })

  const response = criarResponse()
  await controller.criar(
    {
      params: { produtoId: '4' },
      body: { pergunta: 'Qual é o material deste móvel?' },
      userId: 'cliente-1'
    },
    response
  )

  assert.equal(response.statusCode, 201)
  assert.deepEqual(dadosCriacao, {
    produtoId: 4,
    usuarioId: 'cliente-1',
    pergunta: 'Qual é o material deste móvel?'
  })
  assert.equal(response.body.usuario.nome, 'Cliente de teste')
})

test('does not overwrite a question that already has an answer', async (t) => {
  substituirMetodo(t, prisma.perguntaProduto, 'updateMany', async () => ({ count: 0 }))
  substituirMetodo(t, prisma.perguntaProduto, 'findUnique', async () => ({ id: 12 }))

  const response = criarResponse()
  await controller.responder(
    { params: { id: '12' }, body: { resposta: 'Uma nova resposta.' }, userId: 7 },
    response
  )

  assert.equal(response.statusCode, 409)
  assert.match(response.body.error, /já foi respondida/)
})

test('rejects unknown administrator question filters', async () => {
  const response = criarResponse()
  await controller.listarParaAdmin({ query: { status: 'todas' } }, response)

  assert.equal(response.statusCode, 400)
  assert.match(response.body.error, /Filtro de perguntas inválido/)
})

test('returns product and customer details required by the administrator queue', async (t) => {
  substituirMetodo(t, prisma.perguntaProduto, 'findMany', async () => [{
    id: 12,
    produtoId: 4,
    pergunta: 'Qual é o material deste móvel?',
    resposta: null,
    criadaEm: new Date('2026-01-01T00:00:00.000Z'),
    respondidaEm: null,
    statusNotificacao: 'pendente',
    erroNotificacao: null,
    produto: { id: 4, nome: 'Mesa de teste' },
    usuario: { id: 'cliente-1', nome: 'Cliente de teste', email: 'cliente@example.com' }
  }])

  const response = criarResponse()
  await controller.listarParaAdmin({ query: { status: 'pendentes' } }, response)

  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.body[0].produto, { id: 4, nome: 'Mesa de teste' })
  assert.deepEqual(response.body[0].usuario, {
    nome: 'Cliente de teste',
    email: 'cliente@example.com'
  })
})

test('keeps the answer when SMTP is not configured and records failed notification', async (t) => {
  const env = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM']
  const previous = Object.fromEntries(env.map((key) => [key, process.env[key]]))
  env.forEach((key) => { delete process.env[key] })
  t.after(() => {
    env.forEach((key) => {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    })
  })

  let notificationUpdate
  const answer = {
    id: 12,
    produtoId: 4,
    pergunta: 'Qual é o material deste móvel?',
    resposta: 'Madeira maciça.',
    criadaEm: new Date('2026-01-01T00:00:00.000Z'),
    respondidaEm: new Date('2026-01-02T00:00:00.000Z'),
    statusNotificacao: 'pendente',
    erroNotificacao: null,
    produto: { id: 4, nome: 'Mesa de teste' },
    usuario: { id: 'cliente-1', nome: 'Cliente', email: 'cliente@example.com' }
  }

  substituirMetodo(t, prisma.perguntaProduto, 'updateMany', async () => ({ count: 1 }))
  substituirMetodo(t, prisma.perguntaProduto, 'findUnique', async () => answer)
  substituirMetodo(t, prisma.perguntaProduto, 'update', async ({ data }) => {
    notificationUpdate = data
    return { ...answer, ...data }
  })

  const response = criarResponse()
  await controller.responder(
    { params: { id: '12' }, body: { resposta: 'Madeira maciça.' }, userId: 7 },
    response
  )

  assert.equal(response.statusCode, 200)
  assert.equal(response.body.notificacaoEnviada, false)
  assert.equal(response.body.pergunta.resposta, 'Madeira maciça.')
  assert.equal(notificationUpdate.statusNotificacao, 'falha')
})
