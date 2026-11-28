const prisma = require('../config/prisma')
const { enviarEmailResposta } = require('../config/email')

function obterId(valor) {
  const id = Number(valor)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function formatarPergunta(pergunta) {
  return {
    id: pergunta.id,
    produtoId: pergunta.produtoId,
    pergunta: pergunta.pergunta,
    resposta: pergunta.resposta,
    criadaEm: pergunta.criadaEm,
    respondidaEm: pergunta.respondidaEm,
    produto: { id: pergunta.produto.id, nome: pergunta.produto.nome },
    usuario: { nome: pergunta.usuario.nome, email: pergunta.usuario.email },
    statusNotificacao: pergunta.statusNotificacao,
    erroNotificacao: pergunta.erroNotificacao
  }
}

async function enviarNotificacao(pergunta) {
  try {
    await enviarEmailResposta({
      email: pergunta.usuario.email,
      nome: pergunta.usuario.nome,
      produto: pergunta.produto,
      pergunta: pergunta.pergunta,
      resposta: pergunta.resposta
    })
  } catch (error) {
    console.error('Falha ao enviar notificação da resposta.')
    await prisma.perguntaProduto.update({
      where: { id: pergunta.id },
      data: {
        statusNotificacao: 'falha',
        erroNotificacao: 'Não foi possível enviar o e-mail. Verifique a configuração SMTP.'
      }
    })
    return false
  }

  await prisma.perguntaProduto.update({
    where: { id: pergunta.id },
    data: { statusNotificacao: 'enviada', erroNotificacao: null }
  })
  return true
}

class PerguntaProdutoController {
  async listarPorProduto(req, res) {
    const produtoId = obterId(req.params.produtoId)
    if (!produtoId) {
      return res.status(400).json({ error: 'Produto inválido.' })
    }

    try {
      const perguntas = await prisma.perguntaProduto.findMany({
        where: { produtoId },
        select: {
          id: true,
          produtoId: true,
          pergunta: true,
          resposta: true,
          criadaEm: true,
          respondidaEm: true,
          usuario: { select: { nome: true } }
        },
        orderBy: { criadaEm: 'desc' }
      })
      return res.status(200).json(perguntas)
    } catch (error) {
      console.error('Erro ao consultar perguntas do produto:', error.code || 'database error')
      return res.status(500).json({ error: 'Erro ao carregar perguntas do produto.' })
    }
  }

  async criar(req, res) {
    const produtoId = obterId(req.params.produtoId)
    const pergunta = typeof req.body?.pergunta === 'string'
      ? req.body.pergunta.trim().replace(/\s+/g, ' ')
      : ''

    if (!produtoId) {
      return res.status(400).json({ error: 'Produto inválido.' })
    }

    if (pergunta.length < 5 || pergunta.length > 1000) {
      return res.status(400).json({ error: 'A pergunta deve ter entre 5 e 1000 caracteres.' })
    }

    try {
      const produto = await prisma.produto.findUnique({
        where: { id: produtoId },
        select: { id: true }
      })
      if (!produto) {
        return res.status(404).json({ error: 'Produto não encontrado.' })
      }

      const criada = await prisma.perguntaProduto.create({
        data: { produtoId, usuarioId: req.userId, pergunta },
        select: {
          id: true,
          produtoId: true,
          pergunta: true,
          resposta: true,
          criadaEm: true,
          respondidaEm: true,
          usuario: { select: { nome: true } }
        }
      })
      return res.status(201).json(criada)
    } catch (error) {
      console.error('Erro ao criar pergunta do produto:', error.code || 'database error')
      return res.status(500).json({ error: 'Erro ao enviar pergunta.' })
    }
  }

  async listarParaAdmin(req, res) {
    const status = req.query.status || 'pendentes'
    if (!['pendentes', 'respondidas'].includes(status)) {
      return res.status(400).json({ error: 'Filtro de perguntas inválido.' })
    }

    try {
      const perguntas = await prisma.perguntaProduto.findMany({
        where: status === 'respondidas'
          ? { resposta: { not: null } }
          : { resposta: null },
        include: {
          produto: { select: { id: true, nome: true } },
          usuario: { select: { id: true, nome: true, email: true } }
        },
        orderBy: status === 'respondidas'
          ? { respondidaEm: 'desc' }
          : { criadaEm: 'asc' },
        take: 100
      })
      return res.status(200).json(perguntas.map(formatarPergunta))
    } catch (error) {
      console.error('Erro ao consultar fila de perguntas:', error.code || 'database error')
      return res.status(500).json({ error: 'Erro ao carregar perguntas.' })
    }
  }

  async responder(req, res) {
    const perguntaId = obterId(req.params.id)
    const administradorId = obterId(req.userId)
    const resposta = typeof req.body?.resposta === 'string'
      ? req.body.resposta.trim()
      : ''

    if (!perguntaId) {
      return res.status(400).json({ error: 'Pergunta inválida.' })
    }
    if (!administradorId) {
      return res.status(403).json({ error: 'Administrador inválido.' })
    }
    if (resposta.length < 2 || resposta.length > 2000) {
      return res.status(400).json({ error: 'A resposta deve ter entre 2 e 2000 caracteres.' })
    }

    try {
      const resultado = await prisma.perguntaProduto.updateMany({
        where: { id: perguntaId, resposta: null },
        data: {
          resposta,
          respondidaEm: new Date(),
          respondidaPorId: administradorId,
          statusNotificacao: 'pendente',
          erroNotificacao: null
        }
      })
      if (resultado.count === 0) {
        const existente = await prisma.perguntaProduto.findUnique({
          where: { id: perguntaId },
          select: { id: true }
        })
        if (!existente) {
          return res.status(404).json({ error: 'Pergunta não encontrada.' })
        }
        return res.status(409).json({ error: 'Esta pergunta já foi respondida.' })
      }

      const atualizada = await prisma.perguntaProduto.findUnique({
        where: { id: perguntaId },
        include: {
          produto: { select: { id: true, nome: true } },
          usuario: { select: { id: true, nome: true, email: true } }
        }
      })
      const notificacaoEnviada = await enviarNotificacao(atualizada)

      return res.status(200).json({
        pergunta: formatarPergunta(atualizada),
        notificacaoEnviada
      })
    } catch (error) {
      console.error('Erro ao responder pergunta:', error.code || 'database error')
      return res.status(500).json({ error: 'Erro ao responder pergunta.' })
    }
  }

  async reenviarNotificacao(req, res) {
    const perguntaId = obterId(req.params.id)
    if (!perguntaId) {
      return res.status(400).json({ error: 'Pergunta inválida.' })
    }

    try {
      const pergunta = await prisma.perguntaProduto.findUnique({
        where: { id: perguntaId },
        include: {
          produto: { select: { id: true, nome: true } },
          usuario: { select: { nome: true, email: true } }
        }
      })
      if (!pergunta) {
        return res.status(404).json({ error: 'Pergunta não encontrada.' })
      }
      if (!pergunta.resposta) {
        return res.status(400).json({ error: 'A pergunta ainda não foi respondida.' })
      }

      const notificacaoEnviada = await enviarNotificacao(pergunta)
      return res.status(200).json({ notificacaoEnviada })
    } catch (error) {
      console.error('Erro ao reenviar notificação:', error.code || 'database error')
      return res.status(500).json({ error: 'Erro ao reenviar notificação.' })
    }
  }
}

module.exports = new PerguntaProdutoController()
