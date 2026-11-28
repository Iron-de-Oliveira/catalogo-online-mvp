const nodemailer = require('nodemailer')

function criarTransportador() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env
  const port = Number(SMTP_PORT)

  if (
    !SMTP_HOST ||
    !SMTP_USER ||
    !SMTP_PASSWORD ||
    !SMTP_FROM ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error('Configuração SMTP incompleta.')
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    requireTLS: port !== 465,
    tls: { rejectUnauthorized: true }
  })
}

function escaparHtml(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

async function enviarEmailResposta({ email, nome, produto, pergunta, resposta }) {
  const transportador = criarTransportador()
  const baseUrl = (process.env.FRONTEND_URL || '').replace(/\/+$/, '')
  const linkProduto = baseUrl ? `${baseUrl}/produto/${produto.id}` : null
  const respostaSegura = escaparHtml(resposta).replace(/\n/g, '<br>')

  await transportador.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: `Sua pergunta sobre ${produto.nome} foi respondida`,
    text: [
      `Olá, ${nome}!`,
      '',
      `Sua pergunta sobre ${produto.nome} foi respondida.`,
      '',
      `Pergunta: ${pergunta}`,
      `Resposta: ${resposta}`,
      linkProduto ? `Veja o produto: ${linkProduto}` : ''
    ].filter(Boolean).join('\n'),
    html: `
      <p>Olá, ${escaparHtml(nome)}!</p>
      <p>Sua pergunta sobre <strong>${escaparHtml(produto.nome)}</strong> foi respondida.</p>
      <p><strong>Sua pergunta:</strong><br>${escaparHtml(pergunta)}</p>
      <p><strong>Resposta:</strong><br>${respostaSegura}</p>
      ${linkProduto ? `<p><a href="${escaparHtml(linkProduto)}">Ver produto</a></p>` : ''}
    `
  })
}

module.exports = { enviarEmailResposta }
